// Utilidades de fecha/hora en la zona horaria del negocio. El servidor (p. ej. Vercel)
// corre en UTC, así que "hoy" y "ahora" se calculan explícitamente en America/Bogota.
const ZONA = 'America/Bogota';

/** Fecha (YYYY-MM-DD) y minutos desde medianoche, ahora mismo en la zona del negocio. */
export function ahoraNegocio(fecha = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    minutos: Number(partes.hour) * 60 + Number(partes.minute),
  };
}

/** 'HH:MM' o 'HH:MM:SS' → minutos desde medianoche. */
export function aMinutos(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

/** minutos desde medianoche → 'HH:MM'. */
export function aHHMM(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
  'octubre', 'noviembre', 'diciembre'];

/** 'YYYY-MM-DD' → '26 de diciembre de 2026' (sin pasar por Date: una fecha de calendario no tiene zona). */
export function fechaLarga(ymd) {
  const [a, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** Días de calendario entre dos 'YYYY-MM-DD' (hasta − desde). */
export function diasEntre(desde, hasta) {
  return Math.round((Date.parse(`${String(hasta).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(desde).slice(0, 10)}T00:00:00Z`)) / 86400000);
}
