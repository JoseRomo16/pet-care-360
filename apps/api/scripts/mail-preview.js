// Genera una vista previa de cada plantilla de correo en apps/api/.mail-preview/.
//   npm run mail:preview
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as plantillas from '../src/mail/plantillas.js';
import * as notif from '../src/mail/plantillas-notificaciones.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.mail-preview');
const base = 'http://localhost:5173';
const ejemplos = {
  activacion: plantillas.activacion({ nombres: 'Laura', url: `${base}/activar?token=ejemplo`, horas: 24 }),
  activacionProfesional: plantillas.activacionProfesional({ nombres: 'Paula', cargo: 'Estilista', invitadoPor: 'Admin Demo', url: `${base}/activar?token=ejemplo&modo=crear`, horas: 24 }),
  bienvenida: plantillas.bienvenida({ nombres: 'Laura', url: `${base}/acceso` }),
  restablecimiento: plantillas.restablecimiento({ nombres: 'Laura', url: `${base}/restablecer?token=ejemplo`, minutos: 30 }),
};

// Avisos de notificaciones (citas, en camino, controles y vacunas, agenda).
const g = { url: `${base}/cliente/citas/1`, gestion: `${base}/cliente/perfil` };
const cita = { mascota: 'Firulais', servicio: 'Vacunación antirrábica', fecha: '2026-12-22', hora: '09:30', direccion: 'Cra 5 # 12-34, Pasto', profesional: 'Carlos Pérez' };
const p = { url: `${base}/personal/citas/1`, gestion: `${base}/personal/perfil` };
Object.assign(ejemplos, {
  'cita-programada': notif.citaProgramada({ nombres: 'Laura', ...cita, ...g }),
  'cita-recordatorio-24h': notif.recordatorioCita({ nombres: 'Laura', cuando: '24h', ...cita, ...g }),
  'cita-recordatorio-2h': notif.recordatorioCita({ nombres: 'Laura', cuando: '2h', ...cita, ...g }),
  'cita-en-camino': notif.enCamino({ nombres: 'Laura', profesional: 'Carlos', cargo: 'Médico veterinario', llegada: '9:20 a. m.', direccion: cita.direccion, mascota: cita.mascota, servicio: cita.servicio, ...g }),
  'cita-cancelada': notif.citaCancelada({ nombres: 'Laura', ...cita, url: `${base}/cliente/agendar`, gestion: g.gestion }),
  'cita-reprogramada': notif.citaReprogramada({ nombres: 'Laura', ...cita, anterior: { fecha: '2026-12-21', hora: '15:00' }, ...g }),
  'salud-vacuna': notif.recordatorioSalud({ nombres: 'Laura', mascota: 'Firulais', esVacuna: true, nombre: 'Vacuna antirrábica', fecha: '2026-12-28', dias: 7, url: `${base}/cliente/agendar`, gestion: g.gestion }),
  'salud-control': notif.recordatorioSalud({ nombres: 'Laura', mascota: 'Misi', esVacuna: false, nombre: 'Control general', fecha: '2026-12-22', dias: 0, url: `${base}/cliente/agendar`, gestion: g.gestion }),
  'agenda-nueva': notif.agendaNueva({ nombres: 'Carlos', ...cita, ...p }),
  'agenda-cancelada': notif.agendaCancelada({ nombres: 'Carlos', ...cita, url: `${base}/personal`, gestion: p.gestion }),
  'agenda-reprogramada': notif.agendaReprogramada({ nombres: 'Carlos', ...cita, anterior: { fecha: '2026-12-21', hora: '15:00' }, ...p }),
});

await mkdir(carpeta, { recursive: true });
for (const [nombre, { html, texto }] of Object.entries(ejemplos)) {
  await writeFile(path.join(carpeta, `${nombre}.html`), html, 'utf8');
  await writeFile(path.join(carpeta, `${nombre}.txt`), texto, 'utf8');
  console.log(path.join(carpeta, `${nombre}.html`));
}
