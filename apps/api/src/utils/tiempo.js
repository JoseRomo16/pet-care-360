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
