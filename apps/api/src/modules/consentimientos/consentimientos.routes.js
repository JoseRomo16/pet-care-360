import { Router } from 'express';
import * as controller from './consentimientos.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { otorgarSchema, tipoParamSchema } from './consentimientos.schema.js';

const router = Router();
router.use(requireAuth);

router.get('/', controller.estado);
router.post('/', validate(otorgarSchema), controller.otorgar);
router.delete('/:tipo', validate(tipoParamSchema, 'params'), controller.retirar);

export default router;
