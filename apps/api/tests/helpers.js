import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

export async function loginAdmin() {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo: 'admin@petcare360.co', contrasena: 'Admin123*' });
  return r.body.token;
}

export async function loginClienteDemo() {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo: 'cliente@demo.co', contrasena: 'Cliente123*' });
  return r.body.token;
}

// Seed: carlos.vet (id_personal 1, veterinario) · diana.estetica (id_personal 2, estilista).
export async function loginPersonal(correo = 'carlos.vet@vetsur.co') {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo, contrasena: 'Personal123*' });
  return r.body.token;
}

let seq = 0;
/** Registra un cliente nuevo con datos únicos y devuelve { token, usuario }. */
export async function registrarCliente(overrides = {}) {
  seq += 1;
  const uniq = `${Date.now()}${seq}`.slice(-9);
  const body = {
    tipo_documento: 'CC',
    numero_documento: uniq,
    nombres: 'Test',
    apellidos: 'Cliente',
    correo: `cli_${uniq}@demo.co`,
    telefono: '3001234567',
    direccion: 'Calle Falsa 123',
    ciudad: 'Pasto',
    contrasena: 'Secreta123',
    autoriza_datos: true,
    ...overrides,
  };
  const r = await request(app).post('/api/v1/auth/register').send(body);
  // El registro deja la cuenta sin activar: se activa con el enlace y se inicia sesión.
  let token;
  if (r.body.token_dev) {
    await request(app).post('/api/v1/auth/activar').send({ token: r.body.token_dev, contrasena: body.contrasena });
    const login = await request(app).post('/api/v1/auth/login')
      .send({ correo: body.correo, contrasena: body.contrasena });
    token = login.body.token;
  }
  return { res: r, token, usuario: r.body.usuario };
}

/**
 * Simula que llegó el día de la cita: la API no deja crear citas en el pasado, así que
 * las pruebas mueven la fecha directamente en la base (hoy, en la zona del negocio).
 */
export async function llegaElDiaDe(idCita) {
  const { query } = await import('../src/config/db.js');
  const { ahoraNegocio } = await import('../src/utils/tiempo.js');
  await query('UPDATE cita SET fecha = $1 WHERE id_cita = $2', [ahoraNegocio().fecha, idCita]);
}
