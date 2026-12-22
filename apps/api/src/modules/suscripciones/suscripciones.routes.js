import { Router } from 'express';
import * as controller from './suscripciones.controller.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';

// La contratación (crear suscripción + pago) vive en /pagos/checkout: una suscripción solo se
// activa cuando la pasarela confirma el pago.
const router = Router();
router.use(requireAuth, requireRole('Cliente'));
router.get('/', controller.listar);

export default router;
