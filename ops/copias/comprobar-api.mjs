// Arranca la API de verdad (src/server.js) contra una base y comprueba /health e inicio de sesión con la cuenta de demostración.
// Solo para ensayos en este equipo: la base tiene que ser local. Uso: DATABASE_URL=… node comprobar-api.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const api = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../apps/api');
const host = new URL(process.env.DATABASE_URL).hostname;
if (!['localhost', '127.0.0.1'].includes(host)) throw new Error('Solo contra una base local.');

// Un puerto libre cualquiera, elegido por el sistema.
const puerto = await new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
// Sin las variables PG* del ensayo: la librería `pg` también las lee (PGSSLMODE la obligaría a usar SSL en local).
const entorno = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('PG')));
const servidor = spawn(process.execPath, ['src/server.js'], {
  cwd: api, stdio: 'ignore',
  env: { ...entorno, NODE_ENV: 'development', PORT: String(puerto), PAGOS_PROVEEDOR: 'simulada', JWT_SECRET: 'ensayo-local-secreto-largo-0123456789' },
});
const base = `http://127.0.0.1:${puerto}/api/v1`;
try {
  let salud;
  for (let i = 0; i < 60 && salud?.migraciones_pendientes == null; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    salud = await fetch(`${base}/health`).then((r) => r.json()).catch(() => undefined);
  }
  if (salud?.status !== 'ok' || salud.migraciones_pendientes !== 0) throw new Error(`/health no quedó bien: ${JSON.stringify(salud)}`);
  console.log(`[ensayo] /health: ${JSON.stringify(salud)}`);
  const entrar = (contrasena) => fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ correo: 'cliente@demo.co', contrasena }),
  });
  const bien = await entrar('Cliente123*');
  const { token } = await bien.json();
  if (bien.status !== 200 || !token) throw new Error(`el inicio de sesión respondió ${bien.status}`);
  const mal = await entrar('Equivocada123*');
  if (mal.status !== 401) throw new Error(`una contraseña equivocada respondió ${mal.status}`);
  const mascotas = await fetch(`${base}/mascotas`, { headers: { authorization: `Bearer ${token}` } });
  if (mascotas.status !== 200) throw new Error(`/mascotas respondió ${mascotas.status}`);
  console.log('[ensayo] inicio de sesión con la cuenta de demostración: 200; con clave equivocada: 401; sus mascotas: 200');
} finally {
  servidor.kill();
}
