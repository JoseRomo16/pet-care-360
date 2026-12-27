import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

// Google simulado: el "credential" de las pruebas es el JSON del payload en base64.
const CLIENT_ID = vi.hoisted(() => {
  process.env.GOOGLE_CLIENT_ID = 'cliente-de-prueba.apps.googleusercontent.com';
  return process.env.GOOGLE_CLIENT_ID;
});
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    async verifyIdToken({ idToken }) {
      const payload = JSON.parse(Buffer.from(idToken, 'base64url').toString());
      if (payload.firmaMala) throw new Error('Invalid token signature');
      return { getPayload: () => payload };
    }
  },
}));

const { app, registrarCliente } = await import('./helpers.js');
const { closePool, query } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { enviadosEnPruebas } = await import('../src/mail/transporte.js');
const plantillas = await import('../src/mail/plantillas.js');

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; });

const post = (ruta, body) => request(app).post(`/api/v1/auth${ruta}`).send(body);

let seq = 0;
const unico = () => `${Date.now()}${(seq += 1)}`.slice(-10);
const datos = (extra = {}) => ({
  tipo_documento: 'CC', numero_documento: unico(), nombres: 'Ana', apellidos: 'Ruiz',
  telefono: '3001234567', direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true, ...extra,
});
const registrar = (correo, extra) => post('/register', datos({ correo, contrasena: 'Secreta123', ...extra }));
const credencial = (extra = {}) => Buffer.from(JSON.stringify({
  iss: 'https://accounts.google.com', aud: CLIENT_ID, email_verified: true,
  sub: `sub-${unico()}`, email: `g_${unico()}@gmail.com`, given_name: 'Gabi', family_name: 'Mora', ...extra,
})).toString('base64url');
const login = (correo, contrasena = 'Secreta123') => post('/login', { correo, contrasena });

describe('Activación por correo', () => {
  it('el registro no entrega sesión, envía el enlace y solo guarda el hash del token', async () => {
    const correo = `act_${unico()}@demo.co`;
    const r = await registrar(correo);
    expect(r.status).toBe(201);
    expect(r.body.requiere_activacion).toBe(true);
    expect(r.body.token).toBeUndefined();
    expect(enviadosEnPruebas).toHaveLength(1);
    expect(enviadosEnPruebas[0].to).toBe(correo);
    expect(enviadosEnPruebas[0].text).toContain(`/activar?token=${r.body.token_dev}`);
    const g = await query('SELECT token_hash FROM activacion_cuenta WHERE id_usuario = $1', [r.body.usuario.id_usuario]);
    expect(g.rows[0].token_hash).not.toBe(r.body.token_dev);
  });

  it('sin activar no inicia sesión (403), y con clave errada no revela el estado', async () => {
    const correo = `pend_${unico()}@demo.co`;
    await registrar(correo);
    const r = await login(correo);
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CUENTA_NO_ACTIVADA');
    expect((await login(correo, 'Otra12345')).status).toBe(401);
  });

  it('activa una sola vez, envía la bienvenida y permite entrar', async () => {
    const correo = `ok_${unico()}@demo.co`;
    const { body } = await registrar(correo);
    enviadosEnPruebas.length = 0;
    expect((await post('/activar', { token: body.token_dev, contrasena: 'Secreta123' })).status).toBe(200);
    expect(enviadosEnPruebas[0].subject).toContain('Bienvenido');
    expect((await login(correo)).status).toBe(200);
    const otra = await post('/activar', { token: body.token_dev, contrasena: 'Secreta123' });
    expect(otra.status).toBe(422);
    expect(otra.body.error.code).toBe('TOKEN_INVALIDO');
  });

  it('exige la contraseña del registro: con otra no activa y el enlace sigue sirviendo', async () => {
    const correo = `pw_${unico()}@demo.co`;
    const { body } = await registrar(correo);
    const mala = await post('/activar', { token: body.token_dev, contrasena: 'Otra12345' });
    expect(mala.status).toBe(422);
    expect(mala.body.error.code).toBe('TOKEN_INVALIDO');
    expect((await post('/activar', { token: body.token_dev })).status).toBe(400);
    expect((await login(correo)).status).toBe(403);
    expect((await post('/activar', { token: body.token_dev, contrasena: 'Secreta123' })).status).toBe(200);
    expect((await login(correo)).status).toBe(200);
  });

  it('rechaza un enlace vencido', async () => {
    const { body } = await registrar(`venc_${unico()}@demo.co`);
    await query("UPDATE activacion_cuenta SET expira_en = now() - interval '1 minute' WHERE id_usuario = $1",
      [body.usuario.id_usuario]);
    expect((await post('/activar', { token: body.token_dev, contrasena: 'Secreta123' })).status).toBe(422);
  });

  it('reenvía con respuesta uniforme y anula el enlace anterior', async () => {
    const correo = `re_${unico()}@demo.co`;
    const { body } = await registrar(correo);
    const si = await post('/reenviar-activacion', { correo });
    const no = await post('/reenviar-activacion', { correo: 'nadie@demo.co' });
    const activada = await post('/reenviar-activacion', { correo: 'cliente@demo.co' });
    expect([si.status, no.status, activada.status]).toEqual([200, 200, 200]);
    expect(no.body.mensaje).toBe(si.body.mensaje);
    expect(no.body.token_dev).toBeUndefined();
    expect(activada.body.token_dev).toBeUndefined();
    expect((await post('/activar', { token: body.token_dev, contrasena: 'Secreta123' })).status).toBe(422);
    expect((await post('/activar', { token: si.body.token_dev, contrasena: 'Secreta123' })).status).toBe(200);
  });

  it('restablecer la contraseña también activa la cuenta (recupera un correo usurpado)', async () => {
    const correo = `usurp_${unico()}@demo.co`;
    await registrar(correo);
    const { body } = await post('/forgot-password', { correo });
    expect((await post('/reset-password', { token: body.token_dev, contrasena: 'Nueva456y' })).status).toBe(200);
    expect((await login(correo, 'Nueva456y')).status).toBe(200);
    expect((await login(correo)).status).toBe(401);
  });

  it('las cuentas del seed siguen entrando', async () => {
    expect((await login('admin@petcare360.co', 'Admin123*')).status).toBe(200);
    expect((await login('carlos.vet@vetsur.co', 'Personal123*')).status).toBe(200);
  });
});

describe('Continuar con Google', () => {
  it('pide completar datos, crea la cuenta activa y luego inicia sesión', async () => {
    const c = credencial();
    const paso1 = await post('/google', { credential: c });
    expect(paso1.body).toMatchObject({ requiere_registro: true, perfil: { nombres: 'Gabi', apellidos: 'Mora' } });

    const sin = await post('/google/registro', datos({ credential: c, autoriza_datos: false }));
    expect(sin.body.error.code).toBe('CONSENTIMIENTO_REQUERIDO');

    for (const extra of [{ declara_mayor_edad: undefined }, { declara_mayor_edad: false }, { tipo_documento: 'TI' }]) {
      const menor = await post('/google/registro', datos({ credential: c, ...extra }));
      expect(menor.status).toBe(400);
      expect(menor.body.error.code).toBe('VALIDATION_ERROR');
    }

    const paso2 = await post('/google/registro', datos({ credential: c }));
    expect(paso2.status).toBe(201);
    expect(paso2.body.token).toBeTruthy();
    expect(paso2.body.usuario).not.toHaveProperty('contrasena_hash');
    expect(paso2.body.usuario).not.toHaveProperty('google_sub');
    expect(enviadosEnPruebas[0].subject).toContain('Bienvenido');

    const despues = await post('/google', { credential: c });
    expect(despues.body.usuario.id_usuario).toBe(paso2.body.usuario.id_usuario);
  });

  it.each([
    ['firma inválida', { firmaMala: true }],
    ['otra audiencia', { aud: 'otra-app' }],
    ['otro emisor', { iss: 'https://evil.example' }],
    ['correo sin verificar', { email_verified: false }],
  ])('rechaza un token con %s', async (_n, extra) => {
    const r = await post('/google', { credential: credencial(extra) });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('GOOGLE_TOKEN_INVALIDO');
  });

  it('vincula una cuenta activada por correo y conserva su contraseña', async () => {
    const correo = `v_${unico()}@gmail.com`;
    const { token_dev: token } = (await registrar(correo)).body;
    await post('/activar', { token, contrasena: 'Secreta123' });
    const r = await post('/google', { credential: credencial({ email: correo }) });
    expect(r.body.token).toBeTruthy();
    expect(r.body.contrasena_anulada).toBeUndefined();
    expect((await login(correo)).status).toBe(200);
  });

  it('pre-registro sin activar: se reemplazan los datos y la contraseña del tercero no sirve', async () => {
    const correo = `victima_${unico()}@gmail.com`;
    const atacante = await registrar(correo, { direccion: 'Del atacante' });
    const c = credencial({ email: correo });
    expect((await post('/google', { credential: c })).body.requiere_registro).toBe(true);
    const r = await post('/google/registro', datos({ credential: c, direccion: 'De la víctima' }));
    expect(r.status).toBe(201);
    expect(r.body.usuario.direccion).toBe('De la víctima');
    expect((await login(correo)).status).toBe(401);
    expect((await post('/activar', { token: atacante.body.token_dev, contrasena: 'Secreta123' })).status).toBe(422);
  });

  it('cuenta antigua sin buzón comprobado: se vincula y se anula su contraseña', async () => {
    const correo = `legado_${unico()}@gmail.com`;
    const { usuario } = await registrarCliente({ correo });
    await query('UPDATE usuario SET correo_verificado_en = NULL WHERE id_usuario = $1', [usuario.id_usuario]);
    const r = await post('/google', { credential: credencial({ email: correo }) });
    expect(r.body.contrasena_anulada).toBe(true);
    expect((await login(correo)).status).toBe(401);
  });

  it('no vincula si Google no administra el dominio del correo', async () => {
    const correo = `ajeno_${unico()}@empresa.co`;
    await registrarCliente({ correo });
    const r = await post('/google', { credential: credencial({ email: correo }) });
    expect(r.status).toBe(409);
  });

  it('sin GOOGLE_CLIENT_ID responde un error claro', async () => {
    env.googleClientId = '';
    const r = await post('/google', { credential: credencial() });
    env.googleClientId = CLIENT_ID;
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('GOOGLE_NO_CONFIGURADO');
  });
});

describe('Plantillas de correo', () => {
  it('escapan las variables en el HTML', () => {
    const { html, texto } = plantillas.activacion({ nombres: '<img src=x>', url: 'http://x/?a=1&b="2"', horas: 24 });
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain('a=1&amp;b=&quot;2&quot;');
    expect(texto).toContain('http://x/?a=1&b="2"');
  });
});
