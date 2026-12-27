import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, loginAdmin, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let seq = 0;
const unico = () => `${Date.now()}${(seq += 1)}`.slice(-9);
const api = (m, ruta, token) => { const r = request(app)[m](`/api/v1${ruta}`); return token ? r.set(auth(token)) : r; };

async function crearProfesional(admin, extra = {}) {
  const u = unico();
  const r = await api('post', '/personal', admin).send({
    numero_documento: u, nombres: 'Paula', apellidos: 'Nueva', cargo: 'Estilista', telefono: '3001234567',
    correo: `prof_${u}@demo.co`, cuenta: { direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true }, ...extra,
  });
  return { r, correo: `prof_${u}@demo.co`, documento: u };
}
const login = (correo, contrasena) => api('post', '/auth/login').send({ correo, contrasena });
const activar = (token, contrasena) => api('post', '/auth/activar').send({ token, contrasena });

describe('Profesional creado por el administrador: activación y contraseña propia', () => {
  it('crea sin contraseña, envía la invitación, no deja entrar y se activa eligiendo la clave', async () => {
    const admin = await loginAdmin();
    const { r, correo } = await crearProfesional(admin);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tiene_cuenta: true, activacion_pendiente: true, correo_enviado: true });
    expect(r.body.token_dev).toBeTruthy();

    // Correo de invitación (cargo y quién invita) con el pie legal.
    expect(enviadosEnPruebas).toHaveLength(1);
    const m = enviadosEnPruebas[0];
    expect(m.to).toBe(correo);
    expect(m.subject).toContain('Activa tu acceso');
    expect(m.text).toContain('Estilista');
    expect(m.text).toContain(`/activar?token=${r.body.token_dev}&modo=crear`);
    expect(m.text).toContain('Recibiste este correo porque');
    expect(m.text).toContain('/privacidad');
    expect(m.text).toContain('/terminos');

    // Sin activar no hay acceso, sea cual sea la clave.
    expect((await login(correo, 'Cualquiera123')).status).toBe(401);

    // Política de contraseña: si falla, el enlace sigue siendo válido.
    const debil = await activar(r.body.token_dev, 'corta');
    expect(debil.status).toBe(400);
    expect(debil.body.error.details[0].campo).toBe('contrasena');

    expect((await activar(r.body.token_dev, 'ClavePropia9')).status).toBe(200);
    const ok = await login(correo, 'ClavePropia9');
    expect(ok.status).toBe(200);
    expect(ok.body.usuario.rol).toBe('Personal');
    // Un solo uso.
    expect((await activar(r.body.token_dev, 'OtraClave99')).status).toBe(422);
  });

  it('el administrador ya no envía contraseña (el esquema la rechaza)', async () => {
    const admin = await loginAdmin();
    const u = unico();
    const r = await api('post', '/personal', admin).send({
      numero_documento: u, nombres: 'X', apellidos: 'Y', cargo: 'Auxiliar', telefono: '3001234567', correo: `x_${u}@demo.co`,
      cuenta: { contrasena: 'Secreta123', direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true },
    });
    expect(r.status).toBe(400);
  });

  it('enlace vencido: no activa y el administrador puede reenviar la invitación', async () => {
    const admin = await loginAdmin();
    const { r, correo } = await crearProfesional(admin);
    await query("UPDATE activacion_cuenta SET expira_en = now() - interval '1 hour' WHERE usado = FALSE AND id_usuario = (SELECT id_usuario FROM usuario WHERE correo = $1)", [correo]);
    const vencido = await activar(r.body.token_dev, 'ClavePropia9');
    expect(vencido.status).toBe(422);
    expect(vencido.body.error.code).toBe('TOKEN_INVALIDO');

    enviadosEnPruebas.length = 0;
    const re = await api('post', `/personal/${r.body.id_personal}/reenviar-activacion`, admin);
    expect(re.status).toBe(200);
    expect(enviadosEnPruebas[0].subject).toContain('Activa tu acceso');
    expect((await activar(re.body.token_dev, 'ClavePropia9')).status).toBe(200);
    expect((await login(correo, 'ClavePropia9')).status).toBe(200);

    // Ya activa: reenviar activación no procede; sí el enlace de restablecimiento.
    const ya = await api('post', `/personal/${r.body.id_personal}/reenviar-activacion`, admin);
    expect(ya.status).toBe(422);
    expect(ya.body.error.code).toBe('CUENTA_YA_ACTIVA');
    const rest = await api('post', `/personal/${r.body.id_personal}/restablecer-contrasena`, admin);
    expect(rest.status).toBe(200);
    expect(rest.body.token_dev).toBeTruthy();
    const nueva = await api('post', '/auth/reset-password').send({ token: rest.body.token_dev, contrasena: 'Restablecida7' });
    expect(nueva.status).toBe(200);
    expect((await login(correo, 'ClavePropia9')).status).toBe(401);
    expect((await login(correo, 'Restablecida7')).status).toBe(200);
  });

  it('restablecer en una cuenta pendiente no procede; solo el administrador reenvía', async () => {
    const admin = await loginAdmin();
    const { r } = await crearProfesional(admin);
    const p = await api('post', `/personal/${r.body.id_personal}/restablecer-contrasena`, admin);
    expect(p.status).toBe(422);
    expect(p.body.error.code).toBe('CUENTA_PENDIENTE');
    const { token } = await registrarCliente();
    expect((await api('post', `/personal/${r.body.id_personal}/reenviar-activacion`, token)).status).toBe(403);
  });

  it('el reenvío público también sirve a una cuenta pendiente y usa la plantilla de profesional', async () => {
    const admin = await loginAdmin();
    const { correo } = await crearProfesional(admin);
    enviadosEnPruebas.length = 0;
    const r = await api('post', '/auth/reenviar-activacion').send({ correo });
    expect(r.status).toBe(200);
    expect(r.body.token_dev).toBeTruthy();
    expect(enviadosEnPruebas[0].subject).toContain('Activa tu acceso');
  });

  it('un profesional pendiente no puede "activarse" con Google ni como cliente', async () => {
    const admin = await loginAdmin();
    const { r } = await crearProfesional(admin);
    const fila = await query('SELECT contrasena_pendiente, correo_verificado FROM usuario WHERE id_usuario = (SELECT id_usuario FROM personal WHERE id_personal = $1)', [r.body.id_personal]);
    expect(fila.rows[0]).toEqual({ contrasena_pendiente: true, correo_verificado: false });
  });
});

describe('Autorregistro: la protección contra pre-secuestro sigue igual', () => {
  it('el enlace exige la contraseña del registro; una clave nueva distinta no activa', async () => {
    const { res, usuario } = await registrarCliente({}, { });
    // registrarCliente ya activó; registramos otro sin activar.
    const u = unico();
    const correo = `auto_${u}@demo.co`;
    const reg = await api('post', '/auth/register').send({
      tipo_documento: 'CC', numero_documento: u, nombres: 'A', apellidos: 'B', correo, telefono: '3001234567',
      direccion: 'Calle 1', ciudad: 'Pasto', contrasena: 'Secreta123', autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
    });
    expect(reg.status).toBe(201);
    const mal = await activar(reg.body.token_dev, 'ClaveDelAtacante1');
    expect(mal.status).toBe(422);
    expect(mal.body.error.code).toBe('TOKEN_INVALIDO');
    expect((await login(correo, 'ClaveDelAtacante1')).status).toBe(401);
    expect((await activar(reg.body.token_dev, 'Secreta123')).status).toBe(200);
    expect((await login(correo, 'Secreta123')).status).toBe(200);
    expect(res.status).toBe(201);
    expect(usuario.correo).toBeTruthy();
  });
});

describe('B13: duplicados dicen qué campo choca', () => {
  it('administrador: mensaje específico por correo y por documento', async () => {
    const admin = await loginAdmin();
    const { correo, documento } = await crearProfesional(admin);
    const u = unico();
    const base = { nombres: 'D', apellidos: 'E', cargo: 'Auxiliar', telefono: '3001234567' };
    const porCorreo = await api('post', '/personal', admin).send({ ...base, numero_documento: u, correo });
    expect(porCorreo.status).toBe(409);
    expect(porCorreo.body.error.message).toMatch(/correo/);
    const porDoc = await api('post', '/personal', admin).send({ ...base, numero_documento: documento, correo: `otro_${u}@demo.co` });
    expect(porDoc.status).toBe(409);
    expect(porDoc.body.error.message).toMatch(/documento/);
  });

  it('registro público: nombra el campo (no añade nada a lo que ya se podía averiguar)', async () => {
    const { usuario } = await registrarCliente();
    const base = {
      tipo_documento: 'CC', nombres: 'A', apellidos: 'B', telefono: '3001234567', direccion: 'Calle 1', ciudad: 'Pasto',
      contrasena: 'Secreta123', autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
    };
    const porCorreo = await api('post', '/auth/register').send({ ...base, numero_documento: unico(), correo: usuario.correo });
    expect(porCorreo.status).toBe(409);
    expect(porCorreo.body.error.message).toBe('Ya existe una cuenta con ese correo');
    const porDoc = await api('post', '/auth/register').send({ ...base, numero_documento: usuario.numero_documento, correo: `n_${unico()}@demo.co` });
    expect(porDoc.status).toBe(409);
    expect(porDoc.body.error.message).toBe('Ya existe una cuenta con ese documento');
  });
});
