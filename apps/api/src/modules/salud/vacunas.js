import { ahoraNegocio } from '../../utils/tiempo.js';

const ES_VACUNA = /vacun/i;
const DIAS_POR_VENCER = 30;
const ORDEN_ESTADO = { Vencida: 0, 'Por vencer': 1, 'Al día': 2, 'Sin refuerzo': 3, 'Sin fecha': 4 };

/** 'YYYY-MM-DD' + n días (aritmética de calendario, sin zona horaria). */
function sumarDias(fecha, n) {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Estado del refuerzo de una vacuna respecto a hoy (zona del negocio). */
export function estadoVacuna(proxima, hoy = ahoraNegocio().fecha) {
  if (!proxima) return 'Sin refuerzo';
  if (proxima < hoy) return 'Vencida';
  if (proxima <= sumarDias(hoy, DIAS_POR_VENCER)) return 'Por vencer';
  return 'Al día';
}

/** Sin saber cuándo se aplicó, nunca se afirma que está «Al día»: solo se avisa si el refuerzo ya venció o está por vencer. */
export function estadoSinFecha(proxima, hoy = ahoraNegocio().fecha) {
  const estado = estadoVacuna(proxima, hoy);
  return estado === 'Vencida' || estado === 'Por vencer' ? estado : 'Sin fecha';
}

/**
 * Clave para reconocer la misma vacuna escrita de otra forma: sin tildes, mayúsculas ni el prefijo «Vacuna (contra la)».
 * «Vacuna antirrábica» y «ANTIRRABICA» son la misma; no se adivinan sinónimos («rabia» no se une con «antirrábica»).
 */
export function claveVacuna(nombre) {
  const limpio = String(nombre ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  return limpio.replace(/^vacunas? /, '').replace(/^(contra|para) (la |el |los |las )?/, '') || limpio;
}

/** Vacunas aplicadas en PetCare: el tipo de tratamiento o el servicio mencionan «vacun». */
export function vacunasAplicadas(tratamientos) {
  return tratamientos
    .filter((t) => ES_VACUNA.test(t.tipo_tratamiento) || ES_VACUNA.test(t.servicio))
    .map((t) => ({
      id_tratamiento: t.id_tratamiento,
      id_vacuna: null,
      nombre: ES_VACUNA.test(t.tipo_tratamiento) ? t.tipo_tratamiento : (t.medicamentos || t.tipo_tratamiento),
      aplicada: t.fecha,
      aplicada_precision: 'exacta',
      proxima: t.proximo_control,
      origen: 'petcare',
      profesional: t.profesional ?? null,
      veterinaria: null,
      verificada_por: null,
      verificada_en: null,
    }));
}

const comoVacuna = (v) => ({
  id_tratamiento: null,
  id_vacuna: v.id_vacuna,
  nombre: v.nombre,
  aplicada: v.fecha,
  aplicada_precision: v.fecha_precision,
  proxima: v.proximo_refuerzo,
  origen: v.origen,
  profesional: v.registrada_por ?? null,
  veterinaria: v.veterinaria,
  verificada_por: v.verificada_por ?? null,
  verificada_en: v.verificada_en,
});

const porUrgencia = (a, b) => (ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado])
  || String(a.proxima ?? '').localeCompare(String(b.proxima ?? ''));

/**
 * Une las vacunas aplicadas en PetCare (`tratamientos`, del más reciente al más antiguo) con las informadas (`registros` de
 * vacuna_registro sin retirar). De cada vacuna cuenta SOLO la aplicación más reciente. Con la misma fecha —o si lo informado
 * solo dice el mes y PetCare la aplicó ese mes— manda la de PetCare; luego, la verificada.
 *  · `vacunas`: las que tienen fecha; conserva la forma y los estados de siempre.
 *  · `sinFecha`: las que nadie recuerda cuándo se aplicaron y no tienen otra aplicación con fecha. Nunca «Al día».
 */
export function unirVacunas(tratamientos, registros, hoy = ahoraNegocio().fecha) {
  const informadas = [...registros]
    .sort((a, b) => (a.verificada_en ? 0 : 1) - (b.verificada_en ? 0 : 1) || b.id_vacuna - a.id_vacuna)
    .map(comoVacuna);
  const conFecha = [...vacunasAplicadas(tratamientos), ...informadas.filter((v) => v.aplicada)]
    .sort((a, b) => b.aplicada.localeCompare(a.aplicada)); // estable: a igual fecha conserva el orden de arriba
  const vistas = new Set();
  const unicas = (lista) => lista.filter((v) => {
    const clave = claveVacuna(v.nombre);
    if (vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
  return {
    vacunas: unicas(conFecha).map((v) => ({ ...v, estado: estadoVacuna(v.proxima, hoy) })).sort(porUrgencia),
    sinFecha: unicas(informadas.filter((v) => !v.aplicada)).map((v) => ({ ...v, estado: estadoSinFecha(v.proxima, hoy) })).sort(porUrgencia),
  };
}
