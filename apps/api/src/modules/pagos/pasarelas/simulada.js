import { env } from '../../../config/env.js';

// Pasarela de desarrollo: no cobra nada. Imposible en producción (env.js lo impide al arrancar
// y aquí se vuelve a comprobar).
export const simulada = {
  nombre: 'simulada',

  crearCheckout({ referencia }) {
    if (env.isProd) throw new Error('La pasarela simulada no está disponible en producción');
    return { proveedor: 'simulada', url: null, metodo: null, params: { reference: referencia } };
  },
};
