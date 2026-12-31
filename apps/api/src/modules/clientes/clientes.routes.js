import { Router } from 'express';
import * as service from './clientes.service.js';
import { idSchema, listarSchema } from './clientes.schema.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';

// Son datos personales: ni el navegador ni un intermediario guardan copia de la respuesta.
const wrap = (fn) => async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store').json(await fn(req)); } catch (e) { next(e); }
};

// Clientes (spec features/13-clientes-admin.md). Solo Administrador y solo lectura.
const router = Router();
router.use(requireAuth, requireRole('Administrador'));

router.get('/', validate(listarSchema, 'query'), wrap((req) => service.listar(req.query)));
router.get('/:id', validate(idSchema, 'params'), wrap((req) => service.ficha(req.user, req.params.id)));

export default router;
