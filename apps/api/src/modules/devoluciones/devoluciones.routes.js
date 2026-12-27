import { Router } from 'express';
import { z } from 'zod';
import * as service from './devoluciones.service.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';

const idSchema = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
const listarSchema = z.object({
  estado: z.enum(['Solicitada', 'Procesada', 'Fallida', 'Pendiente manual']).optional(),
}).strict();
const marcarSchema = z.object({ nota: z.string().trim().min(3, 'Indica cómo se devolvió el dinero').max(500) }).strict();
const wrap = (fn) => async (req, res, next) => { try { res.json(await fn(req)); } catch (e) { next(e); } };

// Cola de devoluciones: solo el administrador.
const router = Router();
router.use(requireAuth, requireRole('Administrador'));
router.get('/', validate(listarSchema, 'query'), wrap((req) => service.listar(req.query)));
router.get('/resumen', wrap(() => service.resumen()));
router.patch('/:id/devuelta', validate(idSchema, 'params'), validate(marcarSchema),
  wrap((req) => service.marcarDevuelta(req.user.id, req.params.id, req.body.nota)));
router.post('/:id/reintentar', validate(idSchema, 'params'), wrap((req) => service.reintentar(req.params.id)));

export default router;
