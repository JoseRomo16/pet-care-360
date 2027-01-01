import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/error.js';
import { globalLimiter } from './middleware/rateLimit.js';
import { httpsOnly } from './middleware/httpsOnly.js';
import { accessLog } from './middleware/accessLog.js';

import authRoutes from './modules/auth/auth.routes.js';
import mascotasRoutes from './modules/mascotas/mascotas.routes.js';
import catalogoRoutes from './modules/catalogo/catalogo.routes.js';
import suscripcionesRoutes from './modules/suscripciones/suscripciones.routes.js';
import pagosRoutes from './modules/pagos/pagos.routes.js';
import formulasRoutes from './modules/formulas/formulas.routes.js';
import citasRoutes from './modules/citas/citas.routes.js';
import devolucionesRoutes from './modules/devoluciones/devoluciones.routes.js';
import ayudaRoutes from './modules/ayuda/ayuda.routes.js';
import finanzasRoutes from './modules/finanzas/finanzas.routes.js';
import personalRoutes from './modules/personal/personal.routes.js';
import perfilRoutes from './modules/perfil/perfil.routes.js';
import notificacionesRoutes from './modules/notificaciones/notificaciones.routes.js';
import consentimientosRoutes from './modules/consentimientos/consentimientos.routes.js';
import configuracionRoutes from './modules/configuracion/configuracion.routes.js';
import { migracionesPendientes } from './utils/migraciones.js';

// Política CORS: lista blanca de orígenes. "*" solo se permite fuera de producción.
function corsOptions() {
  const permitidos = env.corsOrigins;
  const permiteTodo = permitidos.includes('*') && !env.isProd;
  return {
    origin(origin, cb) {
      // Peticiones sin Origin (curl, apps móviles nativas, same-origin) se permiten.
      if (!origin || permiteTodo || permitidos.includes(origin)) return cb(null, true);
      return cb(new Error('Origen no permitido por CORS'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  };
}

export function createApp() {
  const app = express();

  // Detrás de un proxy/ingreso (Render, Nginx) para leer X-Forwarded-* correctamente.
  if (env.trustProxy && env.trustProxy !== 'false') {
    app.set('trust proxy', Number.isNaN(Number(env.trustProxy)) ? env.trustProxy : Number(env.trustProxy));
  }
  app.disable('x-powered-by');

  // Cabeceras de seguridad. CSP restrictiva: la API solo sirve JSON, no recursos.
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] },
    },
    hsts: { maxAge: 15552000, includeSubDomains: true, preload: true }, // 180 días
    referrerPolicy: { policy: 'no-referrer' },
  }));

  app.use(httpsOnly);           // fuerza HTTPS en producción
  app.use(cors(corsOptions()));
  app.use('/api/v1/formulas/mi-firma', express.json({ limit: '300kb' })); // la imagen de la firma (hasta 200 KB) no cabe en el límite general
  app.use(express.json({ limit: '100kb' }));  // límite de cuerpo
  app.use(accessLog);           // log de acceso (sin datos sensibles)
  app.use(globalLimiter);       // rate limit global

  // Siempre 200 (Render lo usa para decidir si la API está viva). `migraciones_pendientes` es solo la CANTIDAD que dejó la
  // última comprobación en memoria (null = no comprobada o ilegible): no consulta la base en cada ping y no filtra nombres.
  app.get('/api/v1/health', (_req, res) => res.json({
    status: 'ok', service: 'petcare360-api', migraciones_pendientes: migracionesPendientes(),
  }));

  app.use('/api/v1/configuracion', configuracionRoutes); // pública: ciudades, anticipación y traslado
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/mascotas', mascotasRoutes);
  app.use('/api/v1', catalogoRoutes);
  app.use('/api/v1/suscripciones', suscripcionesRoutes);
  app.use('/api/v1/pagos', pagosRoutes);
  app.use('/api/v1/citas', citasRoutes);
  app.use('/api/v1/formulas', formulasRoutes);
  app.use('/api/v1/devoluciones', devolucionesRoutes);
  app.use('/api/v1/ayuda', ayudaRoutes);                  // «Necesito ayuda»: solicitudes y bandeja del administrador
  app.use('/api/v1/finanzas', finanzasRoutes);
  app.use('/api/v1/personal', personalRoutes);
  app.use('/api/v1/perfil', perfilRoutes);
  app.use('/api/v1/internal', notificacionesRoutes); // planificador (CRON_SECRET)
  app.use('/api/v1/consentimientos', consentimientosRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
