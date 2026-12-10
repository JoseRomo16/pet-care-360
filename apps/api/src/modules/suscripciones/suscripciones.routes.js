import { Router } from 'express';
import * as controller from './suscripciones.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { contratarSchema } from './suscripciones.schema.js';

const router = Router();
router.use(requireAuth, requireRole('Cliente'));

router.post('/', validate(contratarSchema), controller.contratar);
router.get('/', controller.listar);

export default router;
