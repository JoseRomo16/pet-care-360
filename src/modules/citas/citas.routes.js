import { Router } from 'express';
import * as controller from './citas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import {
  idParamSchema, programarSchema, cambiarEstadoSchema,
  tratamientoSchema, calificacionSchema, listarQuerySchema,
} from './citas.schema.js';

const router = Router();
router.use(requireAuth);

// Cliente
router.post('/', requireRole('Cliente'), validate(programarSchema), controller.programar);
router.post('/:id/calificacion', requireRole('Cliente'),
  validate(idParamSchema, 'params'), validate(calificacionSchema), controller.calificar);

// Administrador (acciones operativas; en v0.1 representa al Personal)
router.post('/:id/tratamiento', requireRole('Administrador'),
  validate(idParamSchema, 'params'), validate(tratamientoSchema), controller.registrarTratamiento);

// Cliente o Administrador
router.get('/', requireRole('Cliente', 'Administrador'),
  validate(listarQuerySchema, 'query'), controller.listar);
router.get('/:id', requireRole('Cliente', 'Administrador'),
  validate(idParamSchema, 'params'), controller.obtener);
router.patch('/:id/estado', requireRole('Cliente', 'Administrador'),
  validate(idParamSchema, 'params'), validate(cambiarEstadoSchema), controller.cambiarEstado);

export default router;
