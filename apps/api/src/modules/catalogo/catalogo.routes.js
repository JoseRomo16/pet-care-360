import { Router } from 'express';
import * as controller from './catalogo.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import {
  idParamSchema, crearPlanSchema, actualizarPlanSchema,
  crearServicioSchema, actualizarServicioSchema,
} from './catalogo.schema.js';

const router = Router();
const admin = [requireAuth, requireRole('Administrador')];

// Público (sin sesión): precios para la portada
router.get('/catalogo/publico', controller.catalogoPublico);

// Planes
router.get('/planes', requireAuth, controller.listarPlanes);
router.get('/planes/:id', requireAuth, validate(idParamSchema, 'params'), controller.obtenerPlan);
router.post('/planes', ...admin, validate(crearPlanSchema), controller.crearPlan);
router.patch('/planes/:id', ...admin, validate(idParamSchema, 'params'), validate(actualizarPlanSchema), controller.actualizarPlan);

// Servicios
router.get('/servicios', requireAuth, controller.listarServicios);
router.post('/servicios', ...admin, validate(crearServicioSchema), controller.crearServicio);
router.patch('/servicios/:id', ...admin, validate(idParamSchema, 'params'), validate(actualizarServicioSchema), controller.actualizarServicio);

export default router;
