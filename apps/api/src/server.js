import { createApp } from './app.js';
import { env } from './config/env.js';
import { vigilarMigraciones } from './utils/migraciones.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`PETCARE 360° API escuchando en http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
  // Aviso de migraciones pendientes: solo lee, no bloquea ni cambia /health (siempre 200). Nunca lanza.
  vigilarMigraciones();
});
