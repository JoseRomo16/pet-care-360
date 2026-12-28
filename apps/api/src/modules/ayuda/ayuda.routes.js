import { Router } from 'express';
import * as service from './ayuda.service.js';
import { crearSchema, mensajeSchema, idSchema, listarSchema } from './ayuda.schema.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { ayudaLimiter } from '../../middleware/rateLimit.js';

const wrap = (fn, status = 200) => async (req, res, next) => {
  try {
    const r = await fn(req);
    res.status(typeof status === 'function' ? status(r) : status).json(r.solicitud ?? r);
  } catch (e) { next(e); }
};

// «Necesito ayuda». Cliente y Personal escriben y ven SOLO lo suyo; el Administrador ve y responde todo (no crea).
// El detalle de cada regla (quién, estados, topes) vive en ayuda.service.js.
const router = Router();
router.use(requireAuth);

router.get('/resumen', wrap((req) => service.resumen(req.user)));
router.get('/solicitudes', validate(listarSchema, 'query'), wrap((req) => service.listar(req.user, req.query)));
router.post('/solicitudes', requireRole('Cliente', 'Personal'), ayudaLimiter, validate(crearSchema),
  wrap((req) => service.crear(req.user, req.body), (r) => (r.repetida ? 200 : 201)));
router.get('/solicitudes/:id', validate(idSchema, 'params'), wrap((req) => service.detalle(req.user, req.params.id)));
router.post('/solicitudes/:id/mensajes', ayudaLimiter, validate(idSchema, 'params'), validate(mensajeSchema),
  wrap((req) => service.responder(req.user, req.params.id, req.body), (r) => (r.repetido ? 200 : 201)));
router.post('/solicitudes/:id/visto', validate(idSchema, 'params'), wrap((req) => service.marcarVista(req.user, req.params.id)));
router.post('/solicitudes/:id/cerrar', validate(idSchema, 'params'), wrap((req) => service.cerrar(req.user, req.params.id)));
router.post('/solicitudes/:id/reabrir', requireRole('Administrador'), validate(idSchema, 'params'),
  wrap((req) => service.reabrir(req.user, req.params.id)));

export default router;
