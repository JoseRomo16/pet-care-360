import { Router } from 'express';
import * as controller from './mascotas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { crearMascotaSchema, actualizarMascotaSchema, idParamSchema } from './mascotas.schema.js';

const router = Router();

// Todas requieren un Cliente autenticado.
router.use(requireAuth, requireRole('Cliente'));

router.post('/', validate(crearMascotaSchema), controller.crear);
router.get('/', controller.listar);
router.get('/:id', validate(idParamSchema, 'params'), controller.obtener);
router.patch('/:id', validate(idParamSchema, 'params'), validate(actualizarMascotaSchema), controller.actualizar);
router.delete('/:id', validate(idParamSchema, 'params'), controller.darDeBaja);

export default router;
