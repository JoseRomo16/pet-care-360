import { Router } from 'express';
import { env } from '../../config/env.js';

const router = Router();

/**
 * Configuración pública (sin sesión) que la web lee y NO repite como números fijos: ciudades de cobertura,
 * anticipación mínima para reservar y traslado entre visitas. La necesitan la portada y el registro.
 */
router.get('/', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    ciudades: env.ciudadesCobertura,
    cita_antelacion_min: env.citaAntelacionMin,
    cita_traslado_min: env.citaTrasladoMin,
  });
});

export default router;
