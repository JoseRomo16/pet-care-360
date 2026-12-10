import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/error.js';

import authRoutes from './modules/auth/auth.routes.js';
import mascotasRoutes from './modules/mascotas/mascotas.routes.js';
import catalogoRoutes from './modules/catalogo/catalogo.routes.js';
import suscripcionesRoutes from './modules/suscripciones/suscripciones.routes.js';
import citasRoutes from './modules/citas/citas.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  // Salud del servicio.
  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok', service: 'petcare360-api' }));

  // Rutas de dominio.
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/mascotas', mascotasRoutes);
  app.use('/api/v1', catalogoRoutes); // /planes y /servicios
  app.use('/api/v1/suscripciones', suscripcionesRoutes);
  app.use('/api/v1/citas', citasRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
