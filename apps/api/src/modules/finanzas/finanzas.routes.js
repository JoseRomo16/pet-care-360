import { Router } from 'express';
import * as controller from './finanzas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { periodoSchema, movimientosSchema, movimientosCsvSchema, planesSchema } from './finanzas.schema.js';

// Finanzas del administrador (RF-13). Solo Administrador; todo es de lectura.
const router = Router();
router.use(requireAuth, requireRole('Administrador'));

router.get('/resumen', validate(periodoSchema, 'query'), controller.resumen);
router.get('/movimientos', validate(movimientosSchema, 'query'), controller.movimientos);
router.get('/movimientos.csv', validate(movimientosCsvSchema, 'query'), controller.movimientosCsv);
router.get('/planes', validate(planesSchema, 'query'), controller.planes);

export default router;
