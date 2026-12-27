import { Router } from 'express';
import * as controller from './personal.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { idParamSchema, crearPersonalSchema, actualizarPersonalSchema } from './personal.schema.js';

// Gestión de personal (spec 07 §3): exclusivo del Administrador.
const router = Router();
router.use(requireAuth, requireRole('Administrador'));

router.get('/', controller.listar);
router.get('/calificaciones', controller.calificaciones);
router.post('/', validate(crearPersonalSchema), controller.crear);
router.patch('/:id', validate(idParamSchema, 'params'), validate(actualizarPersonalSchema), controller.actualizar);
router.post('/:id/reenviar-activacion', validate(idParamSchema, 'params'), controller.reenviarActivacion);
router.post('/:id/restablecer-contrasena', validate(idParamSchema, 'params'), controller.enviarRestablecimiento);

export default router;
