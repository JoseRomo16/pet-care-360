import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../../../config/env.js';
import { AppError } from '../../../utils/AppError.js';

// Documentación: https://docs.wompi.co/en/docs/colombia/
const CHECKOUT_URL = 'https://checkout.wompi.co/p/';

const sha256 = (txt) => createHash('sha256').update(txt, 'utf8').digest('hex');

/** Comparación de hashes hexadecimales en tiempo constante. */
export function igualesSeguro(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a.toLowerCase(), 'utf8');
  const bb = Buffer.from(b.toLowerCase(), 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Firma de integridad: SHA256(<Referencia><Monto><Moneda>[<Expiración>]<SecretoIntegridad>). */
export function firmaIntegridad({ referencia, montoCentavos, moneda = 'COP', expiracion, secreto }) {
  return sha256(`${referencia}${montoCentavos}${moneda}${expiracion ?? ''}${secreto}`);
}

const lee = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** Checksum del evento: SHA256(valores de signature.properties en orden + timestamp + secreto de eventos). */
export function checksumEvento(evento, secreto) {
  const props = evento?.signature?.properties;
  if (!Array.isArray(props) || props.length === 0) return null;
  let base = '';
  for (const p of props) {
    const v = lee(evento.data, String(p));
    if (v === undefined || v === null) return null;
    base += String(v);
  }
  return sha256(`${base}${evento.timestamp}${secreto}`);
}

const ESTADOS = { APPROVED: 'Aprobado', DECLINED: 'Rechazado', VOIDED: 'Rechazado', ERROR: 'Rechazado', PENDING: 'Pendiente' };
const MEDIOS = { CARD: 'Tarjeta', PSE: 'PSE' };

function normalizar(tx, checksum) {
  return {
    checksum,
    referencia: tx.reference,
    id_transaccion: tx.id,
    estado_pasarela: tx.status,
    estado: ESTADOS[tx.status] ?? 'Pendiente',
    monto_centavos: Number(tx.amount_in_cents),
    moneda: tx.currency,
    medio_pago: MEDIOS[tx.payment_method_type] ?? 'Otro',
  };
}

export const wompi = {
  nombre: 'wompi',

  /** Parámetros para abrir el Web Checkout de Wompi (GET con campos). La firma se calcula aquí, nunca en el navegador. */
  crearCheckout({ referencia, montoCentavos, expiraEn, retornoUrl, correo }) {
    const w = env.pagos.wompi;
    const expiracion = expiraEn.toISOString();
    const params = {
      'public-key': w.publicKey,
      currency: 'COP',
      'amount-in-cents': String(montoCentavos),
      reference: referencia,
      'signature:integrity': firmaIntegridad({ referencia, montoCentavos, expiracion, secreto: w.integritySecret }),
      'expiration-time': expiracion,
      'redirect-url': retornoUrl,
    };
    if (correo) params['customer-data:email'] = correo;
    return { proveedor: 'wompi', url: CHECKOUT_URL, metodo: 'GET', params };
  },

  /** Valida y normaliza un evento de webhook. Lanza 401 si la firma no es válida. */
  leerEvento(body, headers = {}) {
    const esperado = checksumEvento(body, env.pagos.wompi.eventsSecret);
    const recibido = body?.signature?.checksum;
    const cabecera = headers['x-event-checksum'];
    if (!esperado || !igualesSeguro(esperado, recibido) || (cabecera && !igualesSeguro(esperado, cabecera))) {
      throw new AppError('FIRMA_INVALIDA', 401, 'Firma del evento inválida');
    }
    if (body.event !== 'transaction.updated' || !body.data?.transaction) return { ignorar: true, checksum: esperado };
    return normalizar(body.data.transaction, esperado);
  },

  /** Consulta la transacción directamente a Wompi (con la llave privada): no confía en el navegador. */
  async consultarTransaccion(idTransaccion) {
    const w = env.pagos.wompi;
    const base = w.publicKey.startsWith('pub_test_') ? 'https://sandbox.wompi.co/v1' : 'https://production.wompi.co/v1';
    const res = await fetch(`${base}/transactions/${encodeURIComponent(idTransaccion)}`, {
      headers: { Authorization: `Bearer ${w.privateKey}` },
      signal: AbortSignal.timeout(8000),
    });
    // 404 no es lo mismo que «no respondió»: Wompi contesta que esa transacción no existe (p. ej. una de sandbox consultada en
    // producción). Cualquier otro fallo (429, 5xx…) devuelve null: no se sabe nada.
    if (res.status === 404) return { no_encontrada: true };
    if (!res.ok) return null;
    const tx = (await res.json())?.data;
    return tx ? normalizar(tx, null) : null;
  },

  /**
   * Pide anular (void) una transacción aprobada: POST /v1/transactions/{id}/void con la llave privada.
   * OJO: la respuesta NO es la última palabra. En pruebas, Wompi respondió esta llamada con la transacción todavía en
   * APPROVED y un segundo después la dejó en VOIDED. Por eso `ok: false` no significa «falló»: quien llama debe volver a
   * preguntar con `consultarTransaccion` antes de decidir. Devuelve { ok, estado, id }.
   * Lanza si la llamada no llegó a buen término. `err.definitivo` es true solo cuando Wompi respondió y rechazó la
   * petición (4xx, salvo 408/425/429); sin él (red caída, tiempo agotado, 5xx) no se sabe si la anulación se hizo.
   */
  async anularTransaccion(idTransaccion) {
    const w = env.pagos.wompi;
    const base = w.publicKey.startsWith('pub_test_') ? 'https://sandbox.wompi.co/v1' : 'https://production.wompi.co/v1';
    const res = await fetch(`${base}/transactions/${encodeURIComponent(idTransaccion)}/void`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${w.privateKey}` },
      signal: AbortSignal.timeout(10000),
    });
    const cuerpo = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(`Wompi respondió ${res.status}: ${JSON.stringify(cuerpo?.error ?? cuerpo).slice(0, 200)}`);
      err.status = res.status;
      err.definitivo = res.status >= 400 && res.status < 500 && ![408, 425, 429].includes(res.status);
      throw err;
    }
    const tx = cuerpo?.data?.transaction ?? cuerpo?.data ?? {};
    return { ok: tx.status === 'VOIDED', estado: tx.status ?? null, id: tx.id ?? null };
  },
};
