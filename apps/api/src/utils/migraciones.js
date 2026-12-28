// Aviso de migraciones pendientes (solo LECTURA: el rol de la API no tiene permisos de DDL y esto no aplica nada).
//
// Al arrancar la API se compara la carpeta db/migrations con la tabla schema_migrations. Si el código se desplegó
// antes de aplicar una migración, el problema no se ve hasta que algún flujo falla; aquí se deja dicho desde el primer
// minuto, en el registro de Render y en `GET /api/v1/health` (solo la CANTIDAD; los nombres van al registro).
//
// Es solo un aviso: no frena el arranque, no cambia el estado de salud (/health siempre responde 200) y no hay ninguna
// variable que lo vuelva bloqueante. Mientras queden pendientes —o no se haya podido leer la tabla— se vuelve a
// comprobar cada cierto tiempo, y el registro solo habla cuando el resultado CAMBIA (no repite el mismo aviso).
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { query } from '../config/db.js';
import { logSistema } from './logger.js';

const DIR_MIGRACIONES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'db', 'migrations');

/** Cada cuánto se vuelve a comprobar mientras haya pendientes o no se pueda leer la tabla. */
export const RECHEQUEO_MS = 5 * 60 * 1000;

// Último resultado conocido: número de pendientes, o null si todavía no se comprobó o no se pudo leer la tabla.
let pendientes = null;

/** Cantidad de migraciones pendientes según la última comprobación (null = desconocido). Es lo que muestra /health. */
export const migracionesPendientes = () => pendientes;

/** Solo para pruebas: vuelve al estado «sin comprobar». */
export function reiniciarEstadoMigraciones() { pendientes = null; }

/**
 * Nombres de las migraciones de `dir` que no figuran en schema_migrations (en orden). Solo lee.
 * `consultar` se puede cambiar en pruebas; por defecto usa el pool de la API.
 */
export async function comprobarMigraciones({ dir = DIR_MIGRACIONES, consultar = query } = {}) {
  const archivos = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const aplicadas = new Set((await consultar('SELECT archivo FROM schema_migrations')).rows.map((r) => r.archivo));
  return archivos.filter((f) => !aplicadas.has(f));
}

/** Qué hacer cuando no se puede leer la tabla: texto corto para el registro (sin credenciales ni cadenas de conexión). */
function pista(err) {
  if (err?.code === '42501') {
    return 'El rol de la API no puede leer schema_migrations. Solución en Supabase: GRANT SELECT ON schema_migrations TO petcare_app;';
  }
  if (err?.code === '42P01') {
    return 'La tabla schema_migrations no existe: la base no se migró con scripts/migrate.js (npm run db:migrate).';
  }
  return 'No se pudo consultar schema_migrations; se reintentará.';
}

/**
 * Comprueba ahora y, mientras queden pendientes o no se pueda leer, vuelve a hacerlo cada `cada` ms. No lanza nunca:
 * cualquier fallo se resume en el registro y deja el resultado en «desconocido». Devuelve:
 *   · `primera`: promesa de la primera comprobación (las pruebas la esperan);
 *   · `detener()`: cancela el reintento programado.
 * El temporizador no mantiene vivo el proceso (unref).
 */
export function vigilarMigraciones({ dir = DIR_MIGRACIONES, consultar = query, cada = RECHEQUEO_MS, log = logSistema } = {}) {
  let detenido = false;
  let temporizador = null;
  let ultimo = null; // 'pendientes:<n>' | 'al_dia' | 'sin_leer': para no repetir el mismo aviso en cada vuelta

  const decir = (clave, nivel, tipo, datos) => {
    if (clave === ultimo) return;
    // «Al día» solo se cuenta si antes se avisó de algo: en el arranque normal no hace falta ruido.
    if (clave === 'al_dia' && ultimo === null) { ultimo = clave; return; }
    ultimo = clave;
    log(nivel, tipo, datos);
  };

  async function vuelta() {
    let seguir = true;
    try {
      const faltan = await comprobarMigraciones({ dir, consultar });
      pendientes = faltan.length;
      if (faltan.length > 0) {
        decir(`pendientes:${faltan.length}`, 'warn', 'migraciones_pendientes', {
          cantidad: faltan.length,
          archivos: faltan,
          accion: 'Aplica estas migraciones en la base (npm run db:migrate con la conexión de administración).',
        });
      } else {
        decir('al_dia', 'info', 'migraciones_al_dia', { cantidad: 0 });
        seguir = false;
      }
    } catch (err) {
      pendientes = null;
      decir('sin_leer', 'warn', 'migraciones_sin_comprobar', { codigo: err?.code ?? null, motivo: pista(err) });
    }
    if (seguir && !detenido) {
      temporizador = setTimeout(vuelta, cada);
      temporizador.unref?.();
    }
  }

  return {
    primera: vuelta(),
    detener() { detenido = true; clearTimeout(temporizador); },
  };
}
