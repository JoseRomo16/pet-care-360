import { Router } from 'express';
import * as controller from './salud.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireRole } from '../../middleware/auth.js';
import { mascotaParamSchema, registroParamSchema, crear, corregir, verificarSchema } from './salud.schema.js';

/**
 * Datos de salud anteriores a PetCare, bajo la mascota (se monta en mascotas.routes.js, ya con sesión):
 *   GET  /mascotas/:id/salud
 *   POST /mascotas/:id/{vacunas|medicamentos|condiciones}   ·  PATCH y DELETE …/:idRegistro
 *   POST /mascotas/:id/vacunas/:idRegistro/verificar
 * El rol se filtra aquí; el alcance fino (dueño, veterinario con cita, de quién es cada dato), en el service.
 */
const router = Router();
const registro = validate(registroParamSchema, 'params');

router.get('/:id/salud', requireRole('Cliente', 'Personal', 'Administrador'), validate(mascotaParamSchema, 'params'), controller.listar);
router.post('/:id/vacunas/:idRegistro/verificar', requireRole('Personal'), registro, validate(verificarSchema), controller.verificar);

for (const tipo of ['vacunas', 'medicamentos', 'condiciones']) {
  const escribe = requireRole('Cliente', 'Personal');
  router.post(`/:id/${tipo}`, escribe, validate(mascotaParamSchema, 'params'), validate(crear[tipo]), controller.crear(tipo));
  router.patch(`/:id/${tipo}/:idRegistro`, escribe, registro, validate(corregir[tipo]), controller.corregir(tipo));
  router.delete(`/:id/${tipo}/:idRegistro`, escribe, registro, controller.retirar(tipo));
}

export default router;
