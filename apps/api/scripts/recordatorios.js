// Procesa los recordatorios vencidos (citas, controles y vacunas) desde la línea de comandos.
//   npm run recordatorios            → envía lo que corresponde ahora
//   npm run recordatorios -- --ahora=2026-12-22T14:00:00Z   → simula otra hora (solo desarrollo)
import { closePool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';

const arg = process.argv.find((a) => a.startsWith('--ahora='))?.slice(8);
if (arg && env.isProd) {
  console.error('[recordatorios] --ahora no se permite en producción');
  process.exit(1);
}
try {
  const ahora = arg ? new Date(arg) : new Date();
  if (Number.isNaN(ahora.getTime())) throw new Error('--ahora no es una fecha válida (usa ISO 8601)');
  console.log(JSON.stringify(await procesarRecordatorios({ ahora }), null, 2));
} catch (err) {
  console.error('[recordatorios] error:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
