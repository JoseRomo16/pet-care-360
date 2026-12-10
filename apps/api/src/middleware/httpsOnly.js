import { env } from '../config/env.js';

/**
 * En producción exige HTTPS. Con `trust proxy` activo, req.secure refleja el
 * X-Forwarded-Proto del proxy. Fuera de producción no hace nada.
 */
export function httpsOnly(req, res, next) {
  if (!env.isProd) return next();
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') return next();
  return res.status(403).json({
    error: { code: 'HTTPS_REQUERIDO', message: 'Se requiere una conexión HTTPS' },
  });
}
