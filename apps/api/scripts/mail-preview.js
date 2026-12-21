// Genera una vista previa de cada plantilla de correo en apps/api/.mail-preview/.
//   npm run mail:preview
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as plantillas from '../src/mail/plantillas.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.mail-preview');
const base = 'http://localhost:5173';
const ejemplos = {
  activacion: plantillas.activacion({ nombres: 'Laura', url: `${base}/activar?token=ejemplo`, horas: 24 }),
  bienvenida: plantillas.bienvenida({ nombres: 'Laura', url: `${base}/acceso` }),
  restablecimiento: plantillas.restablecimiento({ nombres: 'Laura', url: `${base}/restablecer?token=ejemplo`, minutos: 30 }),
};

await mkdir(carpeta, { recursive: true });
for (const [nombre, { html, texto }] of Object.entries(ejemplos)) {
  await writeFile(path.join(carpeta, `${nombre}.html`), html, 'utf8');
  await writeFile(path.join(carpeta, `${nombre}.txt`), texto, 'utf8');
  console.log(path.join(carpeta, `${nombre}.html`));
}
