import { env } from '../config/env.js';

// Logger estructurado mínimo (JSON por línea). No registra cuerpos, contraseñas,
// tokens ni cabeceras de autorización. En pruebas se mantiene silencioso.
const silent = env.nodeEnv === 'test';

function emit(level, type, data) {
  if (silent) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, type, ...data });
  if (level === 'error' || level === 'warn') console.error(line);
  else console.log(line);
}

/** Evento de seguridad (login fallido, acceso denegado, rate limit, reset…). */
export function logSecurityEvent(type, data = {}) {
  emit('warn', `security.${type}`, data);
}

/** Evento de operación del servidor (migraciones pendientes, etc.): `sistema.<tipo>`. Sin datos sensibles. */
export function logSistema(level, type, data = {}) {
  emit(level, `sistema.${type}`, data);
}

/** Log de acceso HTTP de alto nivel (sin datos sensibles). */
export function logAccess(data) {
  emit('info', 'http', data);
}
