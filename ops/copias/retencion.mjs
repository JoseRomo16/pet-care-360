// Decide qué copias sobran: conserva 30 diarias y 12 mensuales (la última de cada mes). De los últimos
// 7 días guarda todas: así la copia manual de antes de una migración no la borra otra hecha el mismo día.
// Cuenta sobre las copias que EXISTEN, no sobre el calendario: si dejan de hacerse, no se borra nada.
// Uso: printf '%s\n' copia-2027-01-31 … | node retencion.mjs   → escribe las que se pueden borrar, una por línea.
import { pathToFileURL } from 'node:url';

export const POLITICA = { diarias: 30, mensuales: 12, diasCompletos: 7 };
const PATRON = /^copia-(\d{4})-(\d{2})-(\d{2})(?:-\d{6})?$/;

function fechaDe(nombre) {
  const m = PATRON.exec(nombre);
  if (!m) return null;
  const f = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return f.toISOString().slice(0, 10) === `${m[1]}-${m[2]}-${m[3]}` ? f : null;
}

/** Copias que se pueden borrar. Lo que no tenga nombre de copia no se toca nunca. */
export function sobrantes(nombres, politica = POLITICA) {
  const copias = [...new Set(nombres)].map((nombre) => ({ nombre, fecha: fechaDe(nombre) })).filter((c) => c.fecha)
    .sort((a, b) => (a.nombre < b.nombre ? 1 : -1)); // la más reciente primero
  // Se cuenta desde la copia más reciente, no desde hoy.
  const desde = copias.length ? copias[0].fecha.getTime() - (politica.diasCompletos - 1) * 86_400_000 : 0;
  const conservar = new Set(copias.filter((c) => c.fecha.getTime() >= desde).map((c) => c.nombre));
  const guardar = (cuantas, grupo) => {
    const vistos = new Set();
    for (const c of copias) {
      const g = grupo(c.fecha);
      if (vistos.has(g)) continue;
      if (vistos.size >= cuantas) break;
      vistos.add(g);
      conservar.add(c.nombre);
    }
  };
  guardar(politica.diarias, (f) => f.toISOString().slice(0, 10));
  guardar(politica.mensuales, (f) => f.toISOString().slice(0, 7));
  return copias.map((c) => c.nombre).filter((n) => !conservar.has(n));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let texto = '';
  for await (const parte of process.stdin) texto += parte;
  const borrar = sobrantes(texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  if (borrar.length) console.log(borrar.join('\n'));
}
