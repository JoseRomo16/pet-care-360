// Revisa la respuesta de POST /internal/recordatorios. Uso: node revisar-recordatorios.mjs <código HTTP> <archivo>
// El repositorio es público y sus registros también: NUNCA se imprime la respuesta, solo números y códigos conocidos.
import { readFileSync } from 'node:fs';

const [codigo, archivo] = process.argv.slice(2);
const error = (texto) => { console.log(`::error::${texto}`); process.exitCode = 1; };
const aviso = (texto) => console.log(`::warning::${texto}`);
const numero = (v) => (Number.isFinite(v) ? v : 0);

function leer() {
  try { return JSON.parse(readFileSync(archivo, 'utf8')); } catch { return null; }
}

function revisar(r) {
  const correos = ['cita24h', 'cita2h', 'salud'].map((k) => r[k] ?? {});
  const enviados = correos.reduce((a, x) => a + numero(x.enviados), 0);
  const fallidos = correos.reduce((a, x) => a + numero(x.fallidos), 0);
  const d = r.devoluciones ?? {};
  console.log(`Correos enviados: ${enviados} · fallidos: ${fallidos}`);
  console.log(`Devoluciones revisadas: ${numero(d.revisadas)} · cerradas: ${numero(d.cerradas)} · vencidas: ${numero(d.vencidas)}`);

  if (r.devoluciones == null) error('Falló la conciliación de devoluciones. Revisa los registros de la API.');
  if (r.ayuda == null) error('Falló el mantenimiento de «Necesito ayuda». Revisa los registros de la API.');
  if (r.reservasLiberadas == null) error('Falló la liberación de reservas sin pagar. Revisa los registros de la API.');
  // Un único correo fallido sin nada más que enviar suele ser una dirección mala: advierte, no deja el workflow en rojo cada 30 minutos.
  if (fallidos >= 2 && enviados === 0) error(`Fallaron todos los correos de esta pasada (${fallidos}). Revisa el proveedor de correo.`);
  else if (fallidos > 0) aviso(`No se pudieron enviar ${fallidos} correo(s); se reintentan en la siguiente pasada.`);
  if (numero(d.sin_respuesta) > 0) aviso(`Wompi no respondió por ${d.sin_respuesta} devolución(es); se vuelven a revisar.`);
  if (numero(d.errores) > 0) aviso(`No se pudieron revisar ${d.errores} devolución(es). Revisa los registros de la API.`);
}

const respuesta = leer();
if (codigo !== '200') {
  const c = respuesta?.error?.code;
  error(`La API respondió HTTP ${/^\d{3}$/.test(codigo ?? '') ? codigo : '?'}${/^[A-Z_]{3,60}$/.test(c ?? '') ? ` (${c})` : ''}`);
} else if (!respuesta || typeof respuesta !== 'object') {
  error('La API respondió 200 pero la respuesta no se pudo leer.');
} else {
  revisar(respuesta);
}
