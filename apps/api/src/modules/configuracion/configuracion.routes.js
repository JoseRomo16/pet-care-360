import { Router } from 'express';
import { env } from '../../config/env.js';
import { festivosDelAnio } from '../../utils/festivos.js';

const router = Router();

/** Festivos del año en curso (hora de Colombia) y del siguiente: la web los marca antes de que se toque el día. */
function festivos() {
  const anio = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric' }).format(new Date()));
  return [anio, anio + 1].flatMap((a) => [...festivosDelAnio(a)].map(([fecha, nombre]) => ({ fecha, nombre })));
}

/**
 * Configuración pública (sin sesión) que la web lee y NO repite como números fijos: ciudades de cobertura,
 * anticipación mínima para reservar, traslado entre visitas y festivos (días sin atención). La necesitan la portada y el registro.
 */
router.get('/', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    ciudades: env.ciudadesCobertura,
    cita_antelacion_min: env.citaAntelacionMin,
    cita_traslado_min: env.citaTrasladoMin,
    festivos: festivos(),
  });
});

export default router;
