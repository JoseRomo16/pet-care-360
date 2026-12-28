// Mantenimiento de «Necesito ayuda» desde la línea de comandos (lo mismo que hace el planificador junto a los recordatorios):
//   · cierra las solicitudes RESPONDIDAS que la persona no contestó en AYUDA_AUTOCIERRE_DIAS días («Mis datos personales» nunca);
//   · retención: borra las CERRADAS que superan AYUDA_RETENCION_MESES / AYUDA_RETENCION_DATOS_MESES. Sin esas variables NO borra nada.
//   npm run ayuda:mantenimiento                 → autocierre y, si está configurada, la retención
//   npm run ayuda:mantenimiento -- --simulacro  → NO modifica nada: solo CUENTA lo que cerraría el autocierre y lo que borraría la
//                                                 retención (12 y 24 meses de propuesta si no hay variables)
import { closePool } from '../src/config/db.js';
import { mantenimiento } from '../src/modules/ayuda/ayuda.service.js';

const simulacro = process.argv.includes('--simulacro');
try {
  console.log(JSON.stringify(await mantenimiento({ simulacro }), null, 2));
} catch (err) {
  console.error('[ayuda-mantenimiento] error:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
