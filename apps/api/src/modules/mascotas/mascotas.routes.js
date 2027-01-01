import { Router } from 'express';
import * as controller from './mascotas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import saludRoutes from '../salud/salud.routes.js';
import { rutasDeMascota } from '../formulas/formulas.routes.js';
import { crearMascotaSchema, actualizarMascotaSchema, idParamSchema, buscarQuerySchema } from './mascotas.schema.js';

const router = Router();

router.use(requireAuth);

// Datos de salud anteriores a PetCare (vacunas, medicamentos y condiciones informados).
router.use(saludRoutes);

// Historial de salud: lo leen el dueño, el Administrador y el Personal con una visita confirmada de la mascota, hasta 30 días
// después. El alcance lo decide `accesoSalud` (módulo salud); sin acceso → 404.
router.get('/:id/historial', requireRole('Cliente', 'Personal', 'Administrador'),
  validate(idParamSchema, 'params'), controller.historial);

// Fórmulas de la mascota: el alcance (completo, resumen o nada) lo decide el módulo formulas.
rutasDeMascota(router);

// Solo el administrador: buscar la mascota de un cliente para agendarle una cita (nombre de la mascota o del propietario).
router.get('/buscar', requireRole('Administrador'), validate(buscarQuerySchema, 'query'), controller.buscar);

// El resto requiere un Cliente autenticado.
router.use(requireRole('Cliente'));

// Antes de «/:id»: si no, «vacunas-pendientes» se leería como un id.
router.get('/vacunas-pendientes', controller.vacunasPendientes);
router.post('/', validate(crearMascotaSchema), controller.crear);
router.get('/', controller.listar);
router.get('/:id', validate(idParamSchema, 'params'), controller.obtener);
router.patch('/:id', validate(idParamSchema, 'params'), validate(actualizarMascotaSchema), controller.actualizar);
router.delete('/:id', validate(idParamSchema, 'params'), controller.darDeBaja);

export default router;
