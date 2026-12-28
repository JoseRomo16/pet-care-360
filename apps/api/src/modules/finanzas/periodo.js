import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, diasEntre } from '../../utils/tiempo.js';

const MAX_DIAS = 366;

/** Periodo pedido (inclusivo) o, por defecto, del día 1 del mes en curso a hoy. Máximo 366 días. */
export function resolverPeriodo({ desde, hasta } = {}) {
  const hoy = ahoraNegocio().fecha;
  const h = hasta ?? hoy;
  const d = desde ?? (hasta ? `${h.slice(0, 8)}01` : `${hoy.slice(0, 8)}01`);
  if (d > h) throw AppError.validation('La fecha «desde» no puede ser posterior a «hasta»');
  if (diasEntre(d, h) + 1 > MAX_DIAS) throw AppError.validation(`El periodo no puede pasar de ${MAX_DIAS} días`);
  return { desde: d, hasta: h };
}
