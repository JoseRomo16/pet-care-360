import { Router } from 'express';
import * as controller from './pagos.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { checkoutSchema, checkoutCitaSchema, simularSchema } from './pagos.schema.js';

const router = Router();

// Público: lo invoca Wompi. La autenticidad se comprueba con el checksum del evento.
router.post('/webhook/wompi', controller.webhookWompi);

router.use(requireAuth, requireRole('Cliente'));
router.post('/checkout', validate(checkoutSchema), controller.checkout);
router.post('/checkout-cita', validate(checkoutCitaSchema), controller.checkoutCita);
router.get('/', controller.listar);
router.get('/:referencia', controller.obtener);
router.post('/:referencia/checkout', controller.reanudar);
router.post('/:referencia/simular', validate(simularSchema), controller.simular);

export default router;
