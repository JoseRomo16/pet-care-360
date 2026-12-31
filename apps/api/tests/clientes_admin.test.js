// Sección «Clientes» del administrador (spec features/13-clientes-admin.md): lista con búsqueda y ficha de solo lectura.
import { describe, it, expect, afterAll, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

const eventos = vi.hoisted(() => []);
vi.mock('../src/utils/logger.js', async (original) => ({
  ...(await original()),
  logSecurityEvent: (tipo, datos) => { eventos.push({ tipo, datos }); },
}));

const { app, registrarCliente, loginAdmin, loginPersonal, crearHuecos, conSesionesLargas, llegaElDiaDe } = await import('./helpers.js');
const { closePool, query } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(1900);
const modoInicial = env.pagos.modoPrueba;
const marca = `Zq${Date.now().toString(36)}`; // apellido único: aísla estas pruebas de los clientes de otros archivos
let admin;

const pedir = (ruta, token = admin) => request(app).get(`/api/v1/clientes${ruta}`).set(auth(token));
const buscar = async (q, extra = '') => {
  const r = await pedir(`?q=${encodeURIComponent(q)}${extra}`);
  expect(r.status).toBe(200);
  return r.body;
};
const ids = (r) => r.data.map((c) => c.id_cliente);

async function cliente(datos = {}, mascota = 'Nube') {
  const { token, usuario } = await registrarCliente({ apellidos: marca, ...datos });
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({
    nombre: mascota, especie: 'Canino', sexo: 'M', raza: 'Criollo', fecha_nacimiento: '2022-01-15', condiciones_medicas: 'Alergia-secreta a la penicilina',
  });
  expect(m.status).toBe(201);
  return { token, id: usuario.id_usuario, usuario, idMascota: m.body.id_mascota };
}
async function comprarPlan(c, idPlan = 1) {
  const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token)).send({ id_mascota: c.idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
  await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  return r.body.pago.id_suscripcion;
}
async function citaPagada(c) {
  const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
    .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), medio_pago: 'PSE' });
  expect(r.status).toBe(201);
  const a = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  expect(a.status).toBe(200);
  return r.body.pago.id_cita;
}

beforeAll(async () => { await conSesionesLargas(2500); admin = await loginAdmin(); });
beforeEach(() => { eventos.length = 0; });
afterAll(async () => { env.pagos.modoPrueba = modoInicial; await closePool(); });

describe('Permisos', () => {
  it('sin sesión 401; Cliente y Personal (veterinario y estilista) 403, en la lista y en la ficha', async () => {
    const c = await cliente();
    const vet = await loginPersonal();
    const estilista = await loginPersonal('diana.estetica@vetsur.co');
    for (const ruta of ['', `/${c.id}`]) {
      expect((await request(app).get(`/api/v1/clientes${ruta}`)).status).toBe(401);
      for (const t of [c.token, vet, estilista]) {
        const r = await pedir(ruta, t);
        expect(r.status).toBe(403);
        expect(r.body.error.code).toBe('SIN_PERMISO');
      }
    }
    expect(eventos.filter((e) => e.tipo === 'ficha_cliente_abierta')).toEqual([]);
  });

  it('es de solo lectura: no hay rutas para crear, editar ni borrar', async () => {
    const c = await cliente();
    for (const metodo of ['post', 'patch', 'delete']) {
      expect((await request(app)[metodo](`/api/v1/clientes/${c.id}`).set(auth(admin)).send({ estado: 'Inactivo' })).status).toBe(404);
    }
    expect((await query('SELECT estado FROM usuario WHERE id_usuario = $1', [c.id])).rows[0].estado).toBe('Activo');
  });
});

describe('Lista', () => {
  it('trae lo necesario para reconocer a la persona, con el documento enmascarado y sin campos sensibles', async () => {
    const c = await cliente();
    const r = await buscar(c.usuario.correo);
    expect(r.meta).toEqual({ page: 1, limit: 20, total: 1 });
    const { rows: [u] } = await query('SELECT numero_documento FROM usuario WHERE id_usuario = $1', [c.id]);
    expect(r.data[0]).toEqual({
      id_cliente: c.id, nombre: `Test ${marca}`, correo: c.usuario.correo, telefono: '3001234567',
      tipo_documento: 'CC', documento: `••••${u.numero_documento.slice(-4)}`, cuenta: 'activa', ciudad: 'Pasto',
      mascotas: ['Nube'], plan_vigente: false, proxima_cita: null,
    });
    const { correo, ...resto } = r.data[0]; // el correo de prueba lleva el mismo número
    expect(JSON.stringify(resto)).not.toContain(u.numero_documento);
  });

  it('solo aparecen clientes: ni la administración ni los profesionales', async () => {
    expect((await buscar('admin@petcare360.co')).data).toEqual([]);
    expect((await buscar('carlos.vet@vetsur.co')).data).toEqual([]);
  });

  it('pagina sin repetir ni perder, y valida los límites', async () => {
    const ap = `${marca}Pag`;
    const creados = [];
    for (let i = 0; i < 3; i += 1) creados.push((await cliente({ apellidos: ap })).id);
    const uno = await buscar(ap, '&limit=2&page=1');
    const dos = await buscar(ap, '&limit=2&page=2');
    expect(uno.meta).toEqual({ page: 1, limit: 2, total: 3 });
    expect(uno.data).toHaveLength(2);
    expect([...ids(uno), ...ids(dos)].sort()).toEqual([...creados].sort());
    expect((await buscar(ap, '&limit=2&page=9')).data).toEqual([]);
    for (const malo of ['?limit=0', '?limit=101', '?page=0', '?page=x', '?cuenta=rara', '?plan=no', '?otro=1', `?q=${'a'.repeat(81)}`]) {
      expect((await pedir(malo)).status, malo).toBe(400);
    }
  });

  it('busca por nombre completo (sin importar tildes ni mayúsculas), correo, documento, celular y mascota', async () => {
    const c = await cliente({ nombres: 'Íngrid', apellidos: `${marca} Muñoz` }, `Ñoño${marca}`);
    const { rows: [u] } = await query('SELECT numero_documento FROM usuario WHERE id_usuario = $1', [c.id]);
    await query(`UPDATE usuario SET telefono = '3987650123' WHERE id_usuario = $1`, [c.id]);
    const doc = u.numero_documento;
    for (const q of [`ingrid ${marca} munoz`, `ÍNGRID ${marca}`, c.usuario.correo.toUpperCase(), doc, `${doc.slice(0, 3)}.${doc.slice(3, 6)}.${doc.slice(6)}`,
      '398 765 0123', '+57 398-765-0123', `nono${marca}`]) {
      expect(ids(await buscar(q)), q).toContain(c.id);
    }
  });

  it('% y _ (y la barra invertida) se buscan tal cual: no son comodines', async () => {
    const con = await cliente({ apellidos: `${marca} 100%_x` });
    const sin = await cliente({ apellidos: `${marca} 100abx` });
    const r = await buscar('100%_x');
    expect(ids(r)).toContain(con.id);
    expect(ids(r)).not.toContain(sin.id);
    expect((await buscar('%')).data.every((c) => c.nombre.includes('%'))).toBe(true);
    expect((await buscar('\\')).data).toEqual([]);
    expect((await buscar(`${marca}' OR '1'='1`)).data).toEqual([]);
  });

  it('filtra por estado de la cuenta', async () => {
    const ap = `${marca}Cta`;
    const [activa, porActivar, inactiva] = [await cliente({ apellidos: ap }), await cliente({ apellidos: ap }), await cliente({ apellidos: ap })];
    await query('UPDATE usuario SET correo_verificado = FALSE WHERE id_usuario = $1', [porActivar.id]);
    await query(`UPDATE usuario SET estado = 'Inactivo' WHERE id_usuario = $1`, [inactiva.id]);
    for (const [cuenta, c] of [['activa', activa], ['por_activar', porActivar], ['inactiva', inactiva]]) {
      const r = await buscar(ap, `&cuenta=${cuenta}`);
      expect(ids(r)).toEqual([c.id]);
      expect(r.data[0].cuenta).toBe(cuenta);
    }
  });

  it('«con plan vigente» usa la misma regla que «Mis planes»: ni vencido, ni agotado, ni pagado en el otro modo', async () => {
    const ap = `${marca}Plan`;
    const [vigente, vencido, agotado] = [await cliente({ apellidos: ap }), await cliente({ apellidos: ap }), await cliente({ apellidos: ap })];
    await cliente({ apellidos: ap }); // sin plan
    await comprarPlan(vigente);
    const s1 = await comprarPlan(vencido);
    await query(`UPDATE suscripcion SET fecha_inicio = '2020-01-01', fecha_fin = '2020-02-01' WHERE id_suscripcion = $1`, [s1]);
    const s2 = await comprarPlan(agotado);
    await query(`INSERT INTO cita (id_mascota, id_servicio, id_personal, id_suscripcion, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
                 SELECT $1, x, 1, $2, '2020-01-01'::date + x, '09:00', '09:30', 'Calle 1', 'Realizada' FROM unnest(ARRAY[1,3]::int[]) x`, [agotado.idMascota, s2]);
    const r = await buscar(ap, '&plan=vigente');
    expect(ids(r)).toEqual([vigente.id]);
    expect(r.meta.total).toBe(1);
    expect((await buscar(ap)).data.filter((c) => c.plan_vigente).map((c) => c.id_cliente)).toEqual([vigente.id]);
    env.pagos.modoPrueba = !modoInicial;
    try { expect((await buscar(ap, '&plan=vigente')).data).toEqual([]); } finally { env.pagos.modoPrueba = modoInicial; }
  });

  it('muestra la próxima cita', async () => {
    const c = await cliente();
    const idCita = await citaPagada(c);
    const fila = (await buscar(c.usuario.correo)).data[0];
    expect(fila.proxima_cita).toMatchObject({ id_cita: idCita, estado: 'Programada' });
  });
});

describe('Enlaces a la ficha desde otras secciones', () => {
  it('la cita, la devolución y la solicitud de ayuda llevan el id del cliente solo para la administración', async () => {
    const c = await cliente();
    const idCita = await citaPagada(c);
    const deCita = (t) => request(app).get(`/api/v1/citas/${idCita}`).set(auth(t));
    expect((await deCita(admin)).body.cliente.id_cliente).toBe(c.id);
    expect((await deCita(await loginPersonal())).body.cliente).not.toHaveProperty('id_cliente');
    expect((await deCita(c.token)).body.cliente).toBeUndefined();

    const s = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(c.token))
      .send({ clave: crypto.randomUUID(), categoria: 'otro', asunto: 'Enlace a la ficha', mensaje: 'Un mensaje cualquiera de prueba.' });
    expect(s.body).not.toHaveProperty('persona');
    const deAyuda = await request(app).get(`/api/v1/ayuda/solicitudes/${s.body.id_solicitud}`).set(auth(admin));
    expect(deAyuda.body.persona.id_cliente).toBe(c.id);
    const profesional = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(await loginPersonal()))
      .send({ clave: crypto.randomUUID(), categoria: 'otro', asunto: 'De un profesional', mensaje: 'Un mensaje cualquiera de prueba.' });
    expect((await request(app).get(`/api/v1/ayuda/solicitudes/${profesional.body.id_solicitud}`).set(auth(admin))).body.persona.id_cliente).toBeNull();

    await request(app).patch(`/api/v1/citas/${idCita}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
    const cola = await request(app).get('/api/v1/devoluciones').set(auth(admin));
    expect(cola.body.find((d) => d.id_cita === idCita).id_cliente).toBe(c.id);
  });
});

describe('Ficha', () => {
  it('404 si no existe, si es un administrador o si es un profesional; 400 si el id no vale', async () => {
    const { rows } = await query(`SELECT id_usuario FROM usuario WHERE rol <> 'Cliente'`);
    for (const id of [2147483647, ...rows.map((x) => x.id_usuario)]) {
      const r = await pedir(`/${id}`);
      expect(r.status).toBe(404);
      expect(r.body.error.code).toBe('NO_ENCONTRADO');
    }
    for (const id of ['abc', '0', '-1', '99999999999']) expect((await pedir(`/${id}`)).status).toBe(400);
    expect(eventos.filter((e) => e.tipo === 'ficha_cliente_abierta')).toEqual([]);
  });

  it('contacto completo, cuenta, mascotas mínimas, plan con usos, citas, pagos y ayuda', async () => {
    const c = await cliente();
    const sus = await comprarPlan(c);
    const futura = await citaPagada(c);
    const pasada = await citaPagada(c);
    await llegaElDiaDe(pasada);
    await query(`UPDATE cita SET fecha = fecha - 1, estado = 'Realizada' WHERE id_cita = $1`, [pasada]);
    await request(app).post('/api/v1/ayuda/solicitudes').set(auth(c.token))
      .send({ clave: crypto.randomUUID(), categoria: 'pagos', asunto: 'No veo mi pago', mensaje: 'Texto-privado de la conversación.' });

    const r = await pedir(`/${c.id}`);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const f = r.body;
    const { rows: [u] } = await query('SELECT numero_documento FROM usuario WHERE id_usuario = $1', [c.id]);
    expect(f.cliente).toEqual({
      id_cliente: c.id, nombres: 'Test', apellidos: marca, tipo_documento: 'CC', numero_documento: u.numero_documento,
      correo: c.usuario.correo, telefono: '3001234567', direccion: 'Calle Falsa 123', ciudad: 'Pasto',
      fecha_registro: expect.any(String), cuenta: 'activa', correo_verificado: true,
    });
    expect(f.modo_prueba).toBe(env.pagos.modoPrueba);
    expect(f.mascotas).toEqual([{ id_mascota: c.idMascota, nombre: 'Nube', especie: 'Canino', raza: 'Criollo', edad_meses: expect.any(Number), estado: 'Activa' }]);
    expect(f.planes).toHaveLength(1);
    expect(f.planes[0]).toMatchObject({ id_suscripcion: sus, plan: 'Plan Básico', mascota: 'Nube', estado_efectivo: 'Vigente' });
    expect(f.planes[0].usos_por_servicio.map((x) => x.restantes)).toEqual([1, 1]);
    expect(f.citas.proximas).toEqual({ total: 1, items: [expect.objectContaining({ id_cita: futura, servicio: 'Consulta general', mascota: 'Nube', profesional: 'Carlos Martínez', estado: 'Programada' })] });
    expect(f.citas.ultimas).toEqual({ total: 1, items: [expect.objectContaining({ id_cita: pasada, estado: 'Realizada' })] });
    expect(f.pagos.total).toBe(3);
    expect(f.pagos.items.map((p) => p.origen).sort()).toEqual(['cita', 'cita', 'plan']);
    expect(f.pagos.items.every((p) => typeof p.valor === 'number' && p.estado === 'Aprobado')).toBe(true);
    expect(f.devoluciones).toEqual({ total: 0, pendientes: 0, items: [] });
    expect(f.ayuda.total).toBe(1);
    expect(f.ayuda.items[0]).toMatchObject({ asunto: 'No veo mi pago', estado: 'Abierta', categoria: 'pagos' });
  });

  it('no trae datos clínicos, secretos, conversaciones ni proveedores internos', async () => {
    const c = await cliente();
    const idCita = await citaPagada(c);
    await llegaElDiaDe(idCita);
    await query(`UPDATE cita SET estado = 'Realizada', observaciones = 'Indicación-privada' WHERE id_cita = $1`, [idCita]);
    await query(`INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, medicamentos) VALUES ($1, 'Consulta', 'Diagnóstico-reservado', 'Amoxicilina')`, [idCita]);
    await query(`UPDATE usuario SET google_sub = $2 WHERE id_usuario = $1`, [c.id, `gsub-${c.id}`]);
    await request(app).post('/api/v1/ayuda/solicitudes').set(auth(c.token))
      .send({ clave: crypto.randomUUID(), categoria: 'otro', asunto: 'Una duda', mensaje: 'Texto-privado de la conversación.' });
    for (const cuerpo of [(await pedir(`/${c.id}`)).body, await buscar(c.usuario.correo)]) {
      const texto = JSON.stringify(cuerpo);
      for (const dato of ['Alergia-secreta', 'Diagnóstico-reservado', 'Amoxicilina', 'Indicación-privada', 'Texto-privado', `gsub-${c.id}`, '$2']) {
        expect(texto, dato).not.toContain(dato);
      }
      for (const campo of ['contrasena', 'hash', 'token', 'google', 'sesion_version', 'proveedor', 'id_transaccion', 'pasarela', 'condiciones', 'tratamiento', 'medicamentos', 'peso', 'extracto']) {
        expect(texto, campo).not.toContain(`"${campo}`);
      }
    }
  });

  it('pagos, planes y devoluciones: solo los del modo de pago activo', async () => {
    const c = await cliente();
    await comprarPlan(c);
    const idCita = await citaPagada(c);
    const cancelada = await request(app).patch(`/api/v1/citas/${idCita}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
    expect(cancelada.status).toBe(200);
    const f = (await pedir(`/${c.id}`)).body;
    expect(f.pagos.total).toBe(2);
    expect(f.devoluciones).toMatchObject({ total: 1, pendientes: 1, items: [{ id_cita: idCita, estado: 'Pendiente manual', monto: 60000, concepto: 'Consulta general' }] });
    env.pagos.modoPrueba = !modoInicial;
    try {
      const otro = (await pedir(`/${c.id}`)).body;
      expect(otro.modo_prueba).toBe(!modoInicial);
      expect([otro.pagos.total, otro.devoluciones.total, otro.planes.length]).toEqual([0, 0, 0]);
      expect(otro.citas.ultimas.total).toBe(1); // la cita sí se ve: no depende del modo
    } finally { env.pagos.modoPrueba = modoInicial; }
  });

  it('no mezcla datos de otro cliente', async () => {
    const a = await cliente();
    const b = await cliente();
    await comprarPlan(a);
    await citaPagada(a);
    const f = (await pedir(`/${b.id}`)).body;
    expect([f.planes.length, f.citas.proximas.total, f.pagos.total, f.ayuda.total]).toEqual([0, 0, 0, 0]);
    expect(f.mascotas.map((m) => m.id_mascota)).toEqual([b.idMascota]);
  });

  it('una cuenta inactiva o sin activar también se puede consultar', async () => {
    const c = await cliente();
    await query(`UPDATE usuario SET estado = 'Inactivo', correo_verificado = FALSE WHERE id_usuario = $1`, [c.id]);
    expect((await pedir(`/${c.id}`)).body.cliente).toMatchObject({ cuenta: 'inactiva', correo_verificado: false });
  });

  it('abrir la ficha deja un evento de seguridad con solo identificadores', async () => {
    const c = await cliente();
    eventos.length = 0;
    await pedir(`/${c.id}`);
    const { rows: [a] } = await query(`SELECT id_usuario FROM usuario WHERE correo = 'admin@petcare360.co'`);
    expect(eventos).toEqual([{ tipo: 'ficha_cliente_abierta', datos: { id_admin: a.id_usuario, id_cliente: c.id } }]);
  });

  it('no hace una consulta por mascota, plan ni cita', async () => {
    const { pool } = await import('../src/config/db.js');
    const contar = async (id) => {
      const espia = vi.spyOn(pool, 'query');
      try { await pedir(`/${id}`); return espia.mock.calls.length; } finally { espia.mockRestore(); }
    };
    const poco = await cliente();
    await comprarPlan(poco);
    const mucho = await cliente();
    for (let i = 0; i < 3; i += 1) {
      const m = await request(app).post('/api/v1/mascotas').set(auth(mucho.token)).send({ nombre: `Extra${i}`, especie: 'Felino', sexo: 'H' });
      await comprarPlan({ ...mucho, idMascota: m.body.id_mascota });
      await citaPagada(mucho);
    }
    const base = await contar(poco.id);
    expect(base).toBeGreaterThan(0);
    expect(await contar(mucho.id)).toBe(base);
  });
});
