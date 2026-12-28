import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { logSecurityEvent, rutaParaLog } from '../utils/logger.js';

// En pruebas los límites se relajan para no interferir con la suite.
// Las pruebas E2E en navegador (apps/web/e2e) comparten una sola IP y harían saltar los límites:
// E2E_SIN_LIMITES=1 los relaja, pero JAMÁS en producción (ahí se ignora la variable).
const isTest = env.nodeEnv === 'test' || (!env.isProd && process.env.E2E_SIN_LIMITES === '1');

function onLimit(req, _res, _next, options) {
  logSecurityEvent('rate_limit', { ip: req.ip, ruta: rutaParaLog(req), limite: options.max });
}

const handler = (req, res, _next, options) => {
  onLimit(req, res, _next, options);
  res.status(options.statusCode).json({
    error: { code: 'DEMASIADAS_PETICIONES', message: 'Demasiadas peticiones; intente más tarde' },
  });
};

// Límite global: protege toda la API de abuso por IP.
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 100000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

// Límite estricto para autenticación y recuperación (anti fuerza bruta).
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 100000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

// Reenvío de activación: aún más estricto, porque cada petición puede enviar un correo.
export const reenvioLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 100000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});
