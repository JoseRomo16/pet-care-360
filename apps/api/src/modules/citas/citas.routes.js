import { Router } from 'express';
import * as controller from './citas.controller.js';
import { rutasDeCita } from '../formulas/formulas.routes.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import {
  idParamSchema, programarSchema, reprogramarSchema, cambiarEstadoSchema,
  tratamientoSchema, calificacionSchema, enCaminoSchema, listarQuerySchema, disponibilidadQuerySchema,
  corregirNoAtendidaSchema, extenderPlanSchema, noPuedoSchema, cambiarProfesionalSchema, historialQuerySchema,
} from './citas.schema.js';

const router = Router();
router.use(requireAuth);

// Horarios libres para agendar. Debe ir antes de '/:id' para no capturarse como id.
router.get('/disponibilidad', requireRole('Cliente', 'Administrador'),
  validate(disponibilidadQuerySchema, 'query'), controller.disponibilidad);

// Solo el profesional: sus visitas ya atendidas con la calificación de cada una. Antes de '/:id'.
router.get('/historial', requireRole('Personal'), validate(historialQuerySchema, 'query'), controller.historial);

// Políticas de tiempo (cancelar, reprogramar, espera de «No atendida»): la web las muestra, no las repite.
router.get('/politicas', controller.politicas);

// Cliente (con su plan) o Administrador (sin cobro)
router.post('/', requireRole('Cliente', 'Administrador'), validate(programarSchema), controller.programar);
router.post('/:id/calificacion', requireRole('Cliente'),
  validate(idParamSchema, 'params'), validate(calificacionSchema), controller.calificar);

// Personal asignado o Administrador (acciones operativas)
router.post('/:id/tratamiento', requireRole('Personal', 'Administrador'),
  validate(idParamSchema, 'params'), validate(tratamientoSchema), controller.registrarTratamiento);

// Cliente (dueño) o Administrador: mover una cita Programada/Confirmada a otro horario.
router.patch('/:id/reprogramar', requireRole('Cliente', 'Administrador'),
  validate(idParamSchema, 'params'), validate(reprogramarSchema), controller.reprogramar);

// Solo el administrador: corregir el motivo de una visita «No atendida» o autorizar una excepción; ampliar la vigencia
// de un plan cuando hay que devolver un uso y ya venció.
router.patch('/:id/no-atendida', requireRole('Administrador'),
  validate(idParamSchema, 'params'), validate(corregirNoAtendidaSchema), controller.corregirNoAtendida);
router.patch('/:id/extender-plan', requireRole('Administrador'),
  validate(idParamSchema, 'params'), validate(extenderPlanSchema), controller.extenderPlan);

// Solo el profesional asignado avisa a la administración que no podrá atender (no cambia el estado ni avisa al cliente).
router.post('/:id/no-puedo', requireRole('Personal'),
  validate(idParamSchema, 'params'), validate(noPuedoSchema), controller.noPuedoAtender);

// Retira ese aviso («Sí puedo atenderla» del profesional asignado, «Retirar aviso» de la administración); sin cuerpo, sin correos.
router.post('/:id/retirar-aviso', requireRole('Personal', 'Administrador'),
  validate(idParamSchema, 'params'), controller.retirarAvisoNoPuedo);

// Solo el administrador: quién puede tomar la visita y el cambio de profesional.
router.get('/:id/profesionales', requireRole('Administrador'),
  validate(idParamSchema, 'params'), controller.profesionalesParaCambio);
router.patch('/:id/profesional', requireRole('Administrador'),
  validate(idParamSchema, 'params'), validate(cambiarProfesionalSchema), controller.cambiarProfesional);

// Solo el profesional asignado avisa que va en camino (ETA declarada, sin GPS).
router.post('/:id/en-camino', requireRole('Personal'),
  validate(idParamSchema, 'params'), validate(enCaminoSchema), controller.enCamino);

// Lectura y ciclo de vida: el service aplica el alcance de cada rol
// (Cliente: sus mascotas · Personal: su agenda · Administrador: todas).
const lectores = requireRole('Cliente', 'Personal', 'Administrador');
router.get('/', lectores, validate(listarQuerySchema, 'query'), controller.listar);
router.get('/:id', lectores, validate(idParamSchema, 'params'), controller.obtener);
router.patch('/:id/estado', lectores,
  validate(idParamSchema, 'params'), validate(cambiarEstadoSchema), controller.cambiarEstado);

// Atención y fórmula de la visita (solo el veterinario asignado).
rutasDeCita(router);

export default router;
