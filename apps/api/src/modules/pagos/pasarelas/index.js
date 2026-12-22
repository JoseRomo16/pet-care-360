import { env } from '../../../config/env.js';
import { wompi } from './wompi.js';
import { simulada } from './simulada.js';

/** Devuelve el adaptador configurado. La simulada jamás se entrega en producción. */
export function proveedorActivo() {
  if (env.pagos.proveedor === 'wompi') return wompi;
  if (env.isProd) throw new Error('Proveedor de pagos simulado deshabilitado en producción');
  return simulada;
}
export { wompi, simulada };
