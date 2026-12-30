import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginPersonal, loginAdmin } from './helpers.js';
import { closePool, query } from '../src/config/db.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]);
const webp = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'), Buffer.alloc(20, 1)]);
const subir = (token, buf) => request(app).post('/api/v1/perfil/foto').set(auth(token))
  .send({ imagen: buf.toString('base64') });
const leer = (token) => request(app).get('/api/v1/perfil/foto').set(auth(token));

describe('Perfil: foto', () => {
  it('exige autenticación', async () => {
    expect((await request(app).get('/api/v1/perfil/foto')).status).toBe(401);
    expect((await request(app).post('/api/v1/perfil/foto').send({})).status).toBe(401);
  });

  it('sube, reemplaza y quita la foto propia', async () => {
    const { token } = await registrarCliente();
    expect((await leer(token)).body.foto).toBeNull();

    const r = await subir(token, jpeg);
    expect(r.status).toBe(200);
    expect(r.body.foto).toBe(`data:image/jpeg;base64,${jpeg.toString('base64')}`);

    expect((await subir(token, webp)).status).toBe(200);
    expect((await leer(token)).body.foto).toMatch(/^data:image\/webp;base64,/);

    expect((await request(app).delete('/api/v1/perfil/foto').set(auth(token))).status).toBe(204);
    expect((await leer(token)).body.foto).toBeNull();
  });

  it('cada quien ve solo su foto', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    await subir(a.token, jpeg);
    expect((await leer(b.token)).body.foto).toBeNull();
  });

  it('decide el tipo por los bytes: rechaza SVG, PNG y texto', async () => {
    const { token } = await registrarCliente();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
    for (const buf of [png, Buffer.from('<svg onload=alert(1)></svg>'), Buffer.from('no soy una imagen')]) {
      const r = await subir(token, buf);
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('FOTO_NO_VALIDA');
    }
  });

  it('rechaza fotos demasiado grandes', async () => {
    const { token } = await registrarCliente();
    const grande = Buffer.concat([jpeg, Buffer.alloc(61 * 1024)]);
    expect((await subir(token, grande)).status).toBe(400);
  });
});

describe('Perfil: contraseña', () => {
  const cambiar = (token, body) => request(app).post('/api/v1/perfil/contrasena').set(auth(token)).send(body);
  const entrar = (correo, contrasena) => request(app).post('/api/v1/auth/login').send({ correo, contrasena });

  it('exige la actual y no devuelve 401 (la web cerraría la sesión)', async () => {
    const { token } = await registrarCliente();
    expect((await cambiar(token, { nueva: 'Nueva456y' })).status).toBe(400);
    const r = await cambiar(token, { actual: 'Equivocada1', nueva: 'Nueva456y' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CONTRASENA_INCORRECTA');
  });

  it('cambia la contraseña e invalida la anterior', async () => {
    const { token, usuario } = await registrarCliente();
    const r = await cambiar(token, { actual: 'Secreta123', nueva: 'Nueva456y' });
    expect(r.status).toBe(200);
    expect(typeof r.body.token).toBe('string');
    expect((await entrar(usuario.correo, 'Secreta123')).status).toBe(401);
    expect((await entrar(usuario.correo, 'Nueva456y')).status).toBe(200);
  });

  it('aplica la política de contraseña', async () => {
    const { token } = await registrarCliente();
    expect((await cambiar(token, { actual: 'Secreta123', nueva: 'corta' })).status).toBe(400);
  });
});

describe('Perfil: preferencias, ficha y copia de datos', () => {
  const guardar = (token, body) => request(app).patch('/api/v1/perfil/preferencias').set(auth(token)).send(body);
  const resumen = (token) => request(app).get('/api/v1/perfil').set(auth(token));

  it('persiste las preferencias del Cliente sin pisar las demás', async () => {
    const { token } = await registrarCliente();
    expect((await resumen(token)).body).toMatchObject({
      usa_google: false, ficha: null,
      preferencias: { correo_recordatorio_cita: true, correo_control_salud: true, medio_pago_preferido: null },
    });
    expect((await guardar(token, { correo_control_salud: false })).status).toBe(200);
    await guardar(token, { medio_pago_preferido: 'PSE' });
    expect((await resumen(token)).body.preferencias).toEqual({
      correo_recordatorio_cita: true, correo_control_salud: false, medio_pago_preferido: 'PSE',
    });
  });

  it('indica si la cuenta está vinculada a Google', async () => {
    const { token, usuario } = await registrarCliente();
    await query('UPDATE usuario SET google_sub = $1 WHERE id_usuario = $2', [`g-${usuario.id_usuario}`, usuario.id_usuario]);
    expect((await resumen(token)).body.usa_google).toBe(true);
  });

  it('cada rol solo cambia las suyas', async () => {
    const personal = await loginPersonal();
    const admin = await loginAdmin();
    // Carlos es el profesional que reciben otras pruebas (avisos de cita nueva, reprogramada…): se deja como estaba. Si se quedara en
    // «false», esas pruebas fallarían según el orden en que corran los archivos.
    expect((await guardar(personal, { correo_agenda: false })).status).toBe(200);
    expect((await guardar(personal, { correo_agenda: true })).status).toBe(200);
    expect((await guardar(personal, { medio_pago_preferido: 'PSE' })).status).toBe(403);
    expect((await guardar(admin, { correo_agenda: false })).status).toBe(403);
    expect((await guardar(admin, { rol: 'Cliente' })).status).toBe(400);
  });

  it('el Personal ve su ficha profesional', async () => {
    const r = await resumen(await loginPersonal());
    expect(r.body.ficha.cargo).toBe('Médico veterinario');
  });

  it('entrega la copia de datos propios sin hashes ni datos de otros', async () => {
    const { token, usuario } = await registrarCliente();
    await request(app).post('/api/v1/mascotas').set(auth(token))
      .send({ nombre: 'Luna', especie: 'Canino', sexo: 'H' });
    const r = await request(app).get('/api/v1/perfil/mis-datos').set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body.usuario.correo).toBe(usuario.correo);
    expect(r.body.mascotas.map((m) => m.nombre)).toEqual(['Luna']);
    expect(JSON.stringify(r.body)).not.toContain('contrasena');
  });

  it('las tablas nuevas tienen RLS', async () => {
    const r = await query(
      `SELECT count(*)::int AS n FROM pg_tables
        WHERE tablename IN ('usuario_foto','usuario_preferencias') AND rowsecurity`,
    );
    expect(r.rows[0].n).toBe(2);
  });
});
