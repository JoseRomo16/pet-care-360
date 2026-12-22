import { Router } from 'express';
import * as controller from './auth.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter, reenvioLimiter } from '../../middleware/rateLimit.js';
import {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, actualizarPerfilSchema,
  googleSchema, googleRegistroSchema, activarSchema, reenviarActivacionSchema,
} from './auth.schema.js';

const router = Router();

// Límite estricto en los endpoints sensibles (anti fuerza bruta / abuso).
router.post('/register', authLimiter, validate(registerSchema), controller.register);
router.post('/login', authLimiter, validate(loginSchema), controller.login);
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), controller.forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), controller.resetPassword);
router.post('/activar', authLimiter, validate(activarSchema), controller.activar);
router.post('/reenviar-activacion', reenvioLimiter, validate(reenviarActivacionSchema), controller.reenviarActivacion);
router.post('/google', authLimiter, validate(googleSchema), controller.google);
router.post('/google/registro', authLimiter, validate(googleRegistroSchema), controller.googleRegistro);
router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, validate(actualizarPerfilSchema), controller.actualizarPerfil);

export default router;
