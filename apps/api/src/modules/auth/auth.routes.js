import { Router } from 'express';
import * as controller from './auth.controller.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, actualizarPerfilSchema,
} from './auth.schema.js';

const router = Router();

// Límite estricto en los endpoints sensibles (anti fuerza bruta / abuso).
router.post('/register', authLimiter, validate(registerSchema), controller.register);
router.post('/login', authLimiter, validate(loginSchema), controller.login);
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), controller.forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), controller.resetPassword);
router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, validate(actualizarPerfilSchema), controller.actualizarPerfil);

export default router;
