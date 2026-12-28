import { Router } from 'express';
import * as controller from './mascotas.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { crearMascotaSchema, actualizarMascotaSchema, idParamSchema, buscarQuerySchema } from './mascotas.schema.js';

const router = Router();

router.use(requireAuth);

// Historial de salud: lo leen el dueño, el Administrador y el Personal que haya atendido
// (o tenga agendada) a la mascota. El service aplica ese alcance; ajena → 404.
router.get('/:id/historial', requireRole('Cliente', 'Personal', 'Administrador'),
  validate(idParamSchema, 'params'), controller.historial);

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
