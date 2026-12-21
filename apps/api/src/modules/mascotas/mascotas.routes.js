import { Router } from 'express';
import * as controller from './mascotas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { crearMascotaSchema, actualizarMascotaSchema, idParamSchema } from './mascotas.schema.js';

const router = Router();

router.use(requireAuth);

// Historial de salud: lo leen el dueño, el Administrador y el Personal que haya atendido
// (o tenga agendada) a la mascota. El service aplica ese alcance; ajena → 404.
router.get('/:id/historial', requireRole('Cliente', 'Personal', 'Administrador'),
  validate(idParamSchema, 'params'), controller.historial);

// El resto requiere un Cliente autenticado.
router.use(requireRole('Cliente'));

router.post('/', validate(crearMascotaSchema), controller.crear);
router.get('/', controller.listar);
router.get('/:id', validate(idParamSchema, 'params'), controller.obtener);
router.patch('/:id', validate(idParamSchema, 'params'), validate(actualizarMascotaSchema), controller.actualizar);
router.delete('/:id', validate(idParamSchema, 'params'), controller.darDeBaja);

export default router;
