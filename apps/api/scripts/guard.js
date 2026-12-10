// Protección para operaciones destructivas o de demostración (reset del esquema,
// seed con credenciales de ejemplo): solo se permiten contra una base local.
import { env } from '../src/config/env.js';

const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function exigirBaseLocal(accion) {
  let host = '';
  try { host = new URL(env.databaseUrl).hostname; } catch { /* URL inválida: se bloquea */ }
  if (env.isProd || !HOSTS_LOCALES.has(host)) {
    throw new Error(`${accion} solo se permite contra una base local (host actual: "${host || 'desconocido'}"). `
      + 'Nunca se ejecuta en producción.');
  }
}
