import { logAccess } from '../utils/logger.js';

/** Log de acceso HTTP: método, ruta, estado, duración e IP. Sin cuerpos ni cabeceras. */
export function accessLog(req, res, next) {
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    logAccess({
      metodo: req.method,
      ruta: req.originalUrl,
      estado: res.statusCode,
      ms: Math.round(ms),
      ip: req.ip,
    });
  });
  next();
}
