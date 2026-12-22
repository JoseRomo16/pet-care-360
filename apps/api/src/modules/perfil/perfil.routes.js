import { Router } from 'express';
import * as controller from './perfil.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { fotoSchema, preferenciasSchema, contrasenaSchema } from './perfil.schema.js';

const router = Router();
router.use(requireAuth);

router.get('/', controller.resumen);
router.get('/foto', controller.getFoto);
router.post('/foto', validate(fotoSchema), controller.guardarFoto);
router.delete('/foto', controller.quitarFoto);
router.patch('/preferencias', validate(preferenciasSchema), controller.preferencias);
router.post('/contrasena', authLimiter, validate(contrasenaSchema), controller.cambiarContrasena);
router.get('/mis-datos', controller.misDatos);

export default router;
