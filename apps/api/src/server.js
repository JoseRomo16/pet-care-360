import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`PETCARE 360° API escuchando en http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
});
