// Rellena la producción de los profesionales para las visitas YA hechas antes de existir la tabla `produccion`
// (Realizada, o «Cliente ausente» sin excepción). Idempotente: usa la misma regla que la API (finanzas/produccion.js) y no toca
// las visitas que ya tienen fila ni las ya pagadas.
//
//   npm run finanzas:rellenar               → SIMULACRO: solo cuenta qué haría (no escribe nada)
//   npm run finanzas:rellenar -- --aplicar  → escribe
//
// Lo ejecuta el PROPIETARIO, no la automatización, una vez definidos los porcentajes de pago. Las compras de plan anteriores a la
// migración 020 no tienen valores congelados: se valoran con los precios y el contenido ACTUALES del plan.
import { closePool } from '../src/config/db.js';
import { rellenar } from '../src/modules/finanzas/produccion.js';

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  console.warn('AVISO: las compras de plan anteriores usan los precios y el contenido ACTUALES del plan (no se guardaron al comprar).');
  console.warn('       El modo (prueba/real) de cada fila sale de su pago; revisa en Finanzas que los pagos reales estén marcados como tales.');
  const r = await rellenar({ aplicar });
  console.log(aplicar ? 'Producción registrada:' : 'SIMULACRO (no se escribió nada). Pendientes:', JSON.stringify(r));
  if (!aplicar) console.log('Para escribir: npm run finanzas:rellenar -- --aplicar');
}

main()
  .catch((err) => { console.error(`[finanzas:rellenar] ${err.message}`); process.exitCode = 1; })
  .finally(closePool);
