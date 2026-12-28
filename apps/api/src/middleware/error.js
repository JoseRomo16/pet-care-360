import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { logSecurityEvent, rutaParaLog } from '../utils/logger.js';

/** 404 para rutas no definidas. */
export function notFound(_req, res) {
  res.status(404).json({
    error: { code: 'NO_ENCONTRADO', message: 'Ruta no encontrada' },
  });
}

/** Manejador de errores global: formatea AppError y errores de PostgreSQL. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  // Violación de restricción única de PostgreSQL → 409.
  if (err.code === '23505') {
    return res.status(409).json({
      error: { code: 'CONFLICTO', message: 'El registro ya existe', ...(env.isProd ? {} : { detalle: err.detail }) },
    });
  }
  // Violación de CHECK (p. ej. consentimiento) → 422.
  if (err.code === '23514') {
    return res.status(422).json({
      error: { code: 'REGLA_VIOLADA', message: 'La operación viola una regla del modelo', ...(env.isProd ? {} : { detalle: err.constraint }) },
    });
  }

  // Cuerpo ilegible (JSON mal formado) o demasiado grande: es un error del cliente, no del servidor.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'JSON_INVALIDO', message: 'No se pudo leer lo enviado: el cuerpo no es un JSON válido' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'CUERPO_GRANDE', message: 'Lo enviado es demasiado grande' } });
  }

  // Origen bloqueado por CORS.
  if (err.message === 'Origen no permitido por CORS') {
    logSecurityEvent('cors_bloqueado', { ruta: rutaParaLog(_req), ip: _req.ip });
    return res.status(403).json({ error: { code: 'CORS_BLOQUEADO', message: err.message } });
  }

  if (err instanceof AppError) {
    // Vigilancia: registra accesos no autenticados o denegados.
    if (err.status === 401 || err.status === 403) {
      logSecurityEvent('acceso_denegado', {
        code: err.code, estado: err.status, ruta: rutaParaLog(_req), ip: _req.ip,
      });
    }
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  }

  // No controlado: registrar y responder genérico (sin filtrar el stack en prod).
  console.error('[error]', err);
  return res.status(500).json({
    error: {
      code: 'ERROR_INTERNO',
      message: 'Ocurrió un error inesperado',
      ...(env.isProd ? {} : { detalle: err.message }),
    },
  });
}
