// Estado de sesión por usuario (rol, estado, versión) con una caché mínima en memoria.
// requireAuth lo consulta en cada petición: una consulta indexada por clave primaria solo
// cuando la caché falla (TTL corto). Los cambios hechos en ESTA instancia invalidan la caché al
// instante; los hechos en otra instancia se notan como mucho tras `sesionCacheTtlMs`.
import { query } from '../config/db.js';
import { env } from '../config/env.js';

const cache = new Map(); // id_usuario → { valor, vence }

/** @returns {Promise<{rol:string, estado:string, sesion_version:number}|null>} */
export async function estadoDeSesion(id) {
  const ahora = Date.now();
  const hit = cache.get(id);
  if (hit && hit.vence > ahora) return hit.valor;
  const r = await query('SELECT rol, estado, sesion_version FROM usuario WHERE id_usuario = $1', [id]);
  const valor = r.rows[0] ?? null;
  if (env.sesionCacheTtlMs > 0) {
    cache.set(id, { valor, vence: ahora + env.sesionCacheTtlMs });
    if (cache.size > 5000) cache.clear(); // tope de memoria
  }
  return valor;
}

export const invalidarSesion = (id) => { cache.delete(id); };
export const limpiarCacheSesiones = () => { cache.clear(); };

/**
 * Invalida todos los tokens emitidos hasta ahora para el usuario. Acepta un cliente de
 * transacción (`db`) o usa el pool. Devuelve la versión nueva.
 */
export async function revocarSesiones(id, db = { query }) {
  const r = await db.query(
    'UPDATE usuario SET sesion_version = sesion_version + 1 WHERE id_usuario = $1 RETURNING sesion_version', [id]);
  invalidarSesion(id);
  return r.rows[0]?.sesion_version;
}
