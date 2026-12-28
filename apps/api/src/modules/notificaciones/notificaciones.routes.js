// Endpoint interno para el planificador (GitHub Actions u otro cron). No es parte de la API
// pública: se protege con un secreto compartido y queda apagado (404) si CRON_SECRET no existe.
import { Router } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';
import { logSecurityEvent } from '../../utils/logger.js';
import { procesarRecordatorios } from './notificaciones.service.js';
import { mantenimiento as mantenimientoAyuda } from '../ayuda/ayuda.service.js';

const router = Router();

const huella = (v) => createHash('sha256').update(String(v)).digest();

/** Compara en tiempo constante (se comparan huellas SHA-256, de igual longitud). */
export function secretoValido(recibido) {
  if (!env.cronSecret || !recibido) return false;
  return timingSafeEqual(huella(recibido), huella(env.cronSecret));
}

// Acepta `X-Cron-Secret: <secreto>` o `Authorization: Bearer <secreto>` (formato de Vercel Cron).
function secretoDe(req) {
  const h = req.get('authorization') ?? '';
  return req.get('x-cron-secret') || (h.startsWith('Bearer ') ? h.slice(7) : '');
}

router.post('/recordatorios', async (req, res, next) => {
  if (!env.cronSecret) return next(); // apagado: se comporta como una ruta inexistente (404)
  if (!secretoValido(secretoDe(req))) {
    logSecurityEvent('cron_no_autorizado', { ip: req.ip });
    return res.status(401).json({ error: { code: 'NO_AUTENTICADO', message: 'Secreto inválido' } });
  }
  try {
    const limite = Number(req.body?.limite ?? req.query.limite) || undefined;
    const resultado = await procesarRecordatorios({ limite });
    // «Necesito ayuda»: cierre de las respondidas sin contestar y retención (apagada si no está configurada). Si esto falla, los
    // recordatorios ya se enviaron: se registra y la respuesta sigue siendo 200.
    let ayuda = null;
    try {
      ayuda = await mantenimientoAyuda({ simulacro: req.body?.simulacro_ayuda === true });
    } catch (e) {
      logSecurityEvent('ayuda_mantenimiento_fallido', { error: e.code ?? e.message });
    }
    res.json({ ...resultado, ayuda });
  } catch (err) {
    next(err);
  }
});

export default router;
