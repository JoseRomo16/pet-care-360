import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, loginClienteDemo } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { claveVacuna, estadoSinFecha, unirVacunas } from '../src/modules/salud/vacunas.js';
import { TOPES } from '../src/modules/salud/salud.service.js';

// Spec: features/12-historial-medico.md. Seed: personal 1 = Carlos (veterinario) · 2 = Diana (estilista).
// Las citas se insertan directamente (fecha y estado exactos): aquí se prueba el acceso, no la reserva.
afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const base = '/api/v1/mascotas';
const llamar = (metodo, ruta, token, cuerpo) => {
  const r = request(app)[metodo](`${base}${ruta}`);
  if (token) r.set(auth(token));
  return cuerpo === undefined ? r : r.send(cuerpo);
};
const hoy = ahoraNegocio().fecha;
const dia = (n) => new Date(Date.parse(`${hoy}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TIPOS = {
  vacunas: { nombre: 'Vacuna antirrábica', fecha: dia(-100), fecha_precision: 'exacta' },
  medicamentos: { nombre: 'Prednisolona', dosis: 'media tableta', frecuencia: 'cada 12 horas' },
  condiciones: { tipo: 'alergia', descripcion: 'Penicilina' },
};
const PK = { vacunas: 'id_vacuna', medicamentos: 'id_medicamento', condiciones: 'id_condicion' };

let carlos; let diana; let admin;
beforeAll(async () => {
  carlos = await loginPersonal();
  diana = await loginPersonal('diana.estetica@vetsur.co');
  admin = await loginAdmin();
});

async function clienteConMascota(extra = {}) {
  const { token, usuario } = await registrarCliente();
  const m = await llamar('post', '', token, { nombre: 'Luna', especie: 'Canino', sexo: 'H', ...extra });
  expect(m.status).toBe(201);
  return { token, usuario, id: m.body.id_mascota };
}
let minuto = 0;
/** Cita insertada a mano; cada una en un minuto distinto. */
async function cita(idMascota, { personal = 1, servicio = personal === 2 ? 3 : 1, estado = 'Confirmada', dias = 0 } = {}) {
  minuto += 1;
  const hora = `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
  const r = await query(
    `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
     VALUES ($1,$2,$3,$4,$5::time,$5::time + interval '1 minute','Calle Falsa 123',$6) RETURNING id_cita`,
    [idMascota, servicio, personal, dia(dias), hora, estado]);
  return r.rows[0].id_cita;
}
async function crear(token, id, tipo, extra = {}) {
  const r = await llamar('post', `/${id}/${tipo}`, token, { ...TIPOS[tipo], ...extra });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}
const aplicar = (idCita, tipo, proximo = null) => query(
  `INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, proximo_control) VALUES ($1,$2,'x',$3)`, [idCita, tipo, proximo]);

describe('Migración 022', () => {
  it('es idempotente, conserva los datos y deja RLS activo; el texto libre de la mascota sigue intacto', async () => {
    const { readFile } = await import('node:fs/promises');
    const { token, id } = await clienteConMascota({ condiciones_medicas: 'Soplo leve' });
    await crear(token, id, 'vacunas');
    await query(await readFile(new URL('../db/migrations/022_historial_datos_anteriores.sql', import.meta.url), 'utf8'));
    expect((await llamar('get', `/${id}/salud`, token)).body.vacunas).toHaveLength(1);
    expect((await llamar('get', `/${id}`, token)).body.condiciones_medicas).toBe('Soplo leve');
    const r = await query(`SELECT count(*)::int AS n FROM pg_tables
      WHERE tablename IN ('vacuna_registro','medicamento_mascota','condicion_mascota') AND rowsecurity`);
    expect(r.rows[0].n).toBe(3);
  });

  it('la base rechaza estados a medias aunque falle la aplicación', async () => {
    const { id } = await clienteConMascota();
    const insertar = (cols, vals) => query(`INSERT INTO vacuna_registro (id_mascota, nombre, ${cols}) VALUES (${id}, 'Rabia', ${vals})`);
    const violaciones = [
      ['fecha, fecha_precision, origen', "NULL, 'exacta', 'cliente'"],
      ['fecha, fecha_precision, origen', "'2025-03-05', 'mes', 'cliente'"],
      ['fecha, fecha_precision, origen', "'2025-03-05', 'desconocida', 'cliente'"],
      ['fecha, fecha_precision, origen, proximo_refuerzo', "'2025-03-05', 'exacta', 'cliente', '2025-03-05'"],
      ['fecha, fecha_precision, origen, verificada_en', "'2025-03-05', 'exacta', 'cliente', now()"],
      ['fecha, fecha_precision, origen', "'2025-03-05', 'exacta', 'veterinario'"],
    ];
    for (const [c, v] of violaciones) await expect(insertar(c, v), v).rejects.toMatchObject({ code: '23514' });
  });
});

describe('El propietario registra, corrige y retira lo suyo', () => {
  it('crea los tres tipos y los ve con su origen; corrige y retira sin borrar la fila', async () => {
    const { token, id } = await clienteConMascota();
    for (const tipo of Object.keys(TIPOS)) {
      const r = await crear(token, id, tipo);
      expect(r).toMatchObject({ ...TIPOS[tipo], origen: 'cliente', puede_editar: true, version: 1, registrada_por: null });
      const campo = tipo === 'condiciones' ? 'descripcion' : 'nombre';
      const ed = await llamar('patch', `/${id}/${tipo}/${r[PK[tipo]]}`, token, { version: 1, [campo]: '  Otro   nombre ' });
      expect(ed.status).toBe(200);
      expect(ed.body).toMatchObject({ [campo]: 'Otro nombre', version: 2 });
      expect((await llamar('delete', `/${id}/${tipo}/${r[PK[tipo]]}`, token)).status).toBe(204);
      expect((await llamar('get', `/${id}/salud`, token)).body[tipo]).toEqual([]);
      expect((await llamar('delete', `/${id}/${tipo}/${r[PK[tipo]]}`, token)).status).toBe(404); // ya retirado
      expect((await llamar('patch', `/${id}/${tipo}/${r[PK[tipo]]}`, token, { version: 3, [campo]: 'Nada' })).status).toBe(404);
    }
    const c = (await query('SELECT activa, retirada_en FROM condicion_mascota WHERE id_mascota = $1', [id])).rows[0];
    expect(c.activa).toBe(false);
    expect(c.retirada_en).not.toBeNull();
    expect((await query('SELECT 1 FROM vacuna_registro WHERE id_mascota = $1', [id])).rowCount).toBe(1);
  });

  it('un campo opcional se puede vaciar al corregir', async () => {
    const { token, id } = await clienteConMascota();
    const m = await crear(token, id, 'medicamentos', { para_que: 'La piel', hasta: dia(3) });
    const r = await llamar('patch', `/${id}/medicamentos/${m.id_medicamento}`, token, { version: 1, para_que: '', hasta: null });
    expect(r.body).toMatchObject({ para_que: null, hasta: null, actual: true, dosis: 'media tableta' });
  });

  it('sin la autorización de datos de salud no agrega ni corrige, pero sí puede retirar', async () => {
    const { token, id } = await clienteConMascota();
    const v = await crear(token, id, 'vacunas');
    await request(app).delete('/api/v1/consentimientos/datos_mascota').set(auth(token));
    const r = await llamar('post', `/${id}/condiciones`, token, TIPOS.condiciones);
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CONSENTIMIENTO_REQUERIDO');
    expect((await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 1, nombre: 'Rabia' })).status).toBe(403);
    expect((await llamar('delete', `/${id}/vacunas/${v.id_vacuna}`, token)).status).toBe(204);
  });

  it('una mascota dada de baja no recibe datos nuevos, pero los que tiene se ven y se corrigen', async () => {
    const { token, id } = await clienteConMascota();
    const v = await crear(token, id, 'vacunas');
    await llamar('delete', `/${id}`, token);
    const r = await llamar('post', `/${id}/medicamentos`, token, TIPOS.medicamentos);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('MASCOTA_INACTIVA');
    expect((await llamar('get', `/${id}/salud`, token)).body.vacunas).toHaveLength(1);
    expect((await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 1, veterinaria: 'Clínica Sur' })).status).toBe(200);
  });
});

describe('Quién puede leer y escribir', () => {
  const SIN_ACCESO = [
    ['veterinario sin cita', null, () => carlos],
    ['veterinario con cita Cancelada', { estado: 'Cancelada' }, () => carlos],
    ['veterinario con cita Pendiente de pago', { estado: 'Pendiente de pago', dias: 3 }, () => carlos],
    ['veterinario con cita Programada (sin confirmar)', { estado: 'Programada', dias: 3 }, () => carlos],
    ['veterinario 31 días después de la visita', { estado: 'Realizada', dias: -31 }, () => carlos],
    ['estilista sin cita', { personal: 1 }, () => diana],
    ['estilista con cita Cancelada', { personal: 2, estado: 'Cancelada' }, () => diana],
  ];
  it.each(SIN_ACCESO)('%s: 404 en todo', async (_n, datosCita, quien) => {
    const { token, id } = await clienteConMascota();
    if (datosCita) await cita(id, datosCita);
    const v = await crear(token, id, 'vacunas');
    expect((await llamar('get', `/${id}/salud`, quien())).status).toBe(404);
    expect((await llamar('get', `/${id}/historial`, quien())).status).toBe(404);
    expect((await llamar('post', `/${id}/vacunas/${v.id_vacuna}/verificar`, quien(), { version: 1 })).status).toBe(404);
    for (const tipo of Object.keys(TIPOS)) expect((await llamar('post', `/${id}/${tipo}`, quien(), TIPOS[tipo])).status, tipo).toBe(404);
  });

  it.each([
    ['Confirmada a futuro', { dias: 40 }], ['Confirmada hoy', {}], ['Realizada hace 30 días', { estado: 'Realizada', dias: -30 }],
    ['No atendida ayer', { estado: 'No atendida', dias: -1 }],
  ])('veterinario con cita %s: lee la historia completa', async (_n, datosCita) => {
    const { token, id } = await clienteConMascota();
    await cita(id, datosCita);
    for (const tipo of Object.keys(TIPOS)) await crear(token, id, tipo);
    const s = await llamar('get', `/${id}/salud`, carlos);
    expect(s.status).toBe(200);
    expect(s.body.alcance).toBe('completo');
    expect(s.body.vacunas[0]).toMatchObject({ puede_verificar: true, puede_editar: false });
    expect(s.body.medicamentos).toHaveLength(1);
    expect((await llamar('get', `/${id}/historial`, carlos)).body.vacunas).toHaveLength(1);
  });

  it('el estilista con cita ve solo alergias y condiciones, y no escribe ni verifica', async () => {
    const { token, id } = await clienteConMascota();
    await aplicar(await cita(id, { estado: 'Realizada', dias: -5 }), 'Vacuna múltiple', dia(100));
    await cita(id, { personal: 2 });
    for (const tipo of Object.keys(TIPOS)) await crear(token, id, tipo);
    const s = await llamar('get', `/${id}/salud`, diana);
    expect(s.body).toMatchObject({ alcance: 'cuidados', medicamentos: [], vacunas: [] });
    expect(s.body.condiciones).toEqual([expect.objectContaining({ descripcion: 'Penicilina', puede_editar: false })]);
    expect(JSON.stringify(s.body)).not.toMatch(/Prednisolona|antirrábica/);
    expect((await llamar('get', `/${id}/historial`, diana)).body)
      .toEqual({ alcance: 'cuidados', tratamientos: [], pesos: [], vacunas: [], vacunas_sin_fecha: [] });
    const v = (await llamar('get', `/${id}/salud`, token)).body.vacunas[0];
    expect((await llamar('post', `/${id}/vacunas/${v.id_vacuna}/verificar`, diana, { version: 1 })).status).toBe(403);
    for (const tipo of Object.keys(TIPOS)) expect((await llamar('post', `/${id}/${tipo}`, diana, TIPOS[tipo])).status).toBe(403);
  });

  it('otro cliente recibe 404 en todo, también con el id de un registro real', async () => {
    const { token, id } = await clienteConMascota();
    const otro = await clienteConMascota();
    for (const tipo of Object.keys(TIPOS)) {
      const r = await crear(token, id, tipo);
      const idR = r[PK[tipo]];
      expect((await llamar('post', `/${id}/${tipo}`, otro.token, TIPOS[tipo])).status).toBe(404);
      expect((await llamar('patch', `/${id}/${tipo}/${idR}`, otro.token, { version: 1, ...TIPOS[tipo] })).status).toBe(404);
      expect((await llamar('delete', `/${id}/${tipo}/${idR}`, otro.token)).status).toBe(404);
      // Colar el registro ajeno bajo la mascota propia tampoco sirve.
      expect((await llamar('patch', `/${otro.id}/${tipo}/${idR}`, otro.token, { version: 1, ...TIPOS[tipo] })).status).toBe(404);
      expect((await llamar('delete', `/${otro.id}/${tipo}/${idR}`, otro.token)).status).toBe(404);
    }
    expect((await llamar('get', `/${id}/salud`, otro.token)).status).toBe(404);
  });

  it('sin sesión 401; la administración lee pero no escribe (403); el cliente no verifica (403)', async () => {
    const { token, id } = await clienteConMascota();
    const v = await crear(token, id, 'vacunas');
    const ruta = `/${id}/vacunas/${v.id_vacuna}`;
    for (const [m, r, c] of [['get', `/${id}/salud`], ['post', `/${id}/vacunas`, TIPOS.vacunas], ['patch', ruta, { version: 1, nombre: 'Rabia' }],
      ['delete', ruta], ['post', `${ruta}/verificar`, { version: 1 }]]) {
      expect((await llamar(m, r, null, c)).status, `${m} ${r}`).toBe(401);
      expect((await llamar(m, r, admin, c)).status, `${m} ${r}`).toBe(m === 'get' ? 200 : 403);
    }
    expect((await llamar('post', `${ruta}/verificar`, token, { version: 1 })).status).toBe(403);
  });

  it('el veterinario agrega con su nombre; ni el cliente ni otro veterinario cambian lo suyo, ni él lo del cliente', async () => {
    const { token, id } = await clienteConMascota();
    await cita(id);
    // Otro veterinario con su propia cita (la cuenta de Diana, con cargo de médica solo durante la prueba).
    await cita(id, { personal: 2 });
    for (const tipo of Object.keys(TIPOS)) {
      const suyo = await crear(carlos, id, tipo);
      expect(suyo).toMatchObject({ origen: 'veterinario', registrada_por: 'Carlos Martínez', puede_editar: true });
      const ruta = `/${id}/${tipo}/${suyo[PK[tipo]]}`;
      const cambio = { version: 1, ...TIPOS[tipo] };
      expect((await llamar('patch', ruta, token, cambio)).status).toBe(403);
      expect((await llamar('delete', ruta, token)).status).toBe(403);
      expect((await llamar('get', `/${id}/salud`, token)).body[tipo][0].puede_editar).toBe(false);
      await query(`UPDATE personal SET cargo = 'Médico veterinario', tarjeta_profesional = 'MV-PRUEBA' WHERE id_personal = 2`);
      try {
        expect((await llamar('patch', ruta, diana, cambio)).status).toBe(403);
        expect((await llamar('delete', ruta, diana)).status).toBe(403);
      } finally {
        await query(`UPDATE personal SET cargo = 'Estilista', tarjeta_profesional = NULL WHERE id_personal = 2`);
      }
      expect((await llamar('patch', ruta, carlos, cambio)).status).toBe(200);
      expect((await llamar('delete', ruta, carlos)).status).toBe(204);
      const delCliente = await crear(token, id, tipo);
      expect((await llamar('patch', `/${id}/${tipo}/${delCliente[PK[tipo]]}`, carlos, cambio)).status).toBe(403);
      expect((await llamar('delete', `/${id}/${tipo}/${delCliente[PK[tipo]]}`, carlos)).status).toBe(403);
    }
  });
});

describe('Verificar una vacuna', () => {
  it('queda quién y cuándo; desde ahí el cliente no la cambia ni la retira, y no se verifica dos veces', async () => {
    const { token, id } = await clienteConMascota();
    await cita(id);
    const v = await crear(token, id, 'vacunas');
    const ruta = `/${id}/vacunas/${v.id_vacuna}`;
    const r = await llamar('post', `${ruta}/verificar`, carlos, { version: 1 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ verificada_por: 'Carlos Martínez', origen: 'cliente', puede_verificar: false });
    expect(Math.abs(Date.now() - Date.parse(r.body.verificada_en))).toBeLessThan(60_000);
    for (const x of [await llamar('patch', ruta, token, { version: 2, nombre: 'Rabia' }), await llamar('delete', ruta, token),
      await llamar('post', `${ruta}/verificar`, carlos, { version: 2 })]) {
      expect(x.status).toBe(409);
      expect(x.body.error.code).toBe('REGISTRO_VERIFICADO');
    }
    expect((await llamar('get', `/${id}/salud`, token)).body.vacunas[0]).toMatchObject({ puede_editar: false, verificada_por: 'Carlos Martínez' });
    expect((await llamar('get', `/${id}/historial`, token)).body.vacunas[0]).toMatchObject({ origen: 'cliente', verificada_por: 'Carlos Martínez' });
  });

  it('la que agregó un veterinario no necesita verificación; una versión vieja se rechaza', async () => {
    const { token, id } = await clienteConMascota();
    await cita(id);
    const suya = await crear(carlos, id, 'vacunas');
    expect((await llamar('post', `/${id}/vacunas/${suya.id_vacuna}/verificar`, carlos, { version: 1 })).body.error.code).toBe('NO_REQUIERE_VERIFICACION');
    const v = await crear(token, id, 'vacunas', { nombre: 'Vacuna múltiple' });
    await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 1, fecha: dia(-50) });
    const r = await llamar('post', `/${id}/vacunas/${v.id_vacuna}/verificar`, carlos, { version: 1 });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('REGISTRO_CAMBIO');
    expect((await llamar('post', `/${id}/vacunas/${v.id_vacuna}/verificar`, carlos, {})).status).toBe(400);
  });

  it('carrera verificar / corregir / retirar: gana una sola y nunca queda verificado algo que el veterinario no vio', async () => {
    const { token, id } = await clienteConMascota();
    await cita(id);
    for (let i = 0; i < 12; i += 1) {
      const v = await crear(token, id, 'vacunas', { nombre: `Vacuna carrera ${i}` });
      const ruta = `/${id}/vacunas/${v.id_vacuna}`;
      const cliente = i % 3 === 0 ? () => llamar('delete', ruta, token) : () => llamar('patch', ruta, token, { version: 1, veterinaria: 'Otra' });
      const verificar = () => llamar('post', `${ruta}/verificar`, carlos, { version: 1 });
      const rs = await Promise.all((i % 2 ? [cliente, verificar] : [verificar, cliente]).map((f) => f()));
      expect(rs.filter((r) => r.status < 300), `vuelta ${i}`).toHaveLength(1);
      expect([404, 409]).toContain(rs.find((r) => r.status >= 300).status);
      const f = (await query('SELECT * FROM vacuna_registro WHERE id_vacuna = $1', [v.id_vacuna])).rows[0];
      expect(f.version).toBe(2);
      if (f.verificada_en) expect(f).toMatchObject({ veterinaria: null, retirada_en: null });
    }
  });

  it('dos correcciones a la vez desde dos pantallas: una entra y la otra se entera', async () => {
    const { token, id } = await clienteConMascota();
    const m = await crear(token, id, 'medicamentos');
    const ruta = `/${id}/medicamentos/${m.id_medicamento}`;
    const rs = await Promise.all(['A1', 'B2'].map((dosis) => llamar('patch', ruta, token, { version: 1, dosis })));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe('Fechas de una vacuna y su efecto en el historial', () => {
  it('sin fecha: nunca «Al día», ni con un refuerzo lejano; va aparte y no rompe `vacunas`', async () => {
    const { token, id } = await clienteConMascota();
    await crear(token, id, 'vacunas', { fecha: undefined, fecha_precision: 'desconocida', proximo_refuerzo: dia(300) });
    const h = (await llamar('get', `/${id}/historial`, token)).body;
    expect(h.vacunas).toEqual([]);
    expect(h.vacunas_sin_fecha).toEqual([expect.objectContaining({ nombre: 'Vacuna antirrábica', aplicada: null, estado: 'Sin fecha', id_tratamiento: null })]);
    expect(estadoSinFecha(null)).toBe('Sin fecha');
    expect(estadoSinFecha(dia(-1))).toBe('Vencida');
    expect(estadoSinFecha(dia(10))).toBe('Por vencer');
    for (let n = -400; n < 1500; n += 7) expect(estadoSinFecha(dia(n))).not.toBe('Al día');
  });

  it('solo mes y año: se guarda el día 1 con su precisión y se muestra así', async () => {
    const { token, id } = await clienteConMascota();
    const v = await crear(token, id, 'vacunas', { fecha: '2025-03', fecha_precision: 'mes' });
    expect(v).toMatchObject({ fecha: '2025-03-01', fecha_precision: 'mes' });
    expect((await llamar('get', `/${id}/historial`, token)).body.vacunas[0])
      .toMatchObject({ aplicada: '2025-03-01', aplicada_precision: 'mes', estado: 'Sin refuerzo' });
    // Pasar a «exacta» exige escribir el día: no se inventa «1 de marzo».
    const mal = await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 1, fecha_precision: 'exacta' });
    expect(mal.status).toBe(400);
    const bien = await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 1, fecha_precision: 'exacta', fecha: '2025-03-18' });
    expect(bien.body.fecha).toBe('2025-03-18');
    const sin = await llamar('patch', `/${id}/vacunas/${v.id_vacuna}`, token, { version: 2, fecha_precision: 'desconocida' });
    expect(sin.body).toMatchObject({ fecha: null, fecha_precision: 'desconocida' });
  });

  it('el mes en curso y el mes de nacimiento valen; el siguiente mes y el anterior al nacimiento, no', async () => {
    const { token, id } = await clienteConMascota({ fecha_nacimiento: '2024-05-20' });
    const mes = (m) => ({ nombre: `Vacuna ${m}`, fecha: m, fecha_precision: 'mes' });
    expect((await llamar('post', `/${id}/vacunas`, token, mes(hoy.slice(0, 7)))).status).toBe(201);
    expect((await llamar('post', `/${id}/vacunas`, token, mes('2024-05'))).status).toBe(201);
    expect((await llamar('post', `/${id}/vacunas`, token, mes(dia(32).slice(0, 7)))).status).toBe(400);
    const antes = await llamar('post', `/${id}/vacunas`, token, mes('2024-04'));
    expect(antes.body.error.details[0]).toMatchObject({ campo: 'fecha', mensaje: expect.stringContaining('nacimiento de Luna') });
  });

  it.each([
    ['fecha futura', 'vacunas', { fecha: dia(1) }, 'fecha'],
    ['exacta sin fecha', 'vacunas', { fecha: undefined }, 'fecha'],
    ['exacta sin día', 'vacunas', { fecha: '2025-03' }, 'fecha'],
    ['fecha inexistente', 'vacunas', { fecha: '2025-02-30' }, 'fecha'],
    ['refuerzo antes de la aplicación', 'vacunas', { proximo_refuerzo: dia(-100) }, 'proximo_refuerzo'],
    ['refuerzo a 50 años', 'vacunas', { proximo_refuerzo: dia(365 * 50) }, 'proximo_refuerzo'],
    ['precisión desconocida', 'vacunas', { fecha_precision: 'semana' }, 'fecha_precision'],
    ['nombre vacío', 'vacunas', { nombre: '   ' }, 'nombre'],
    ['nombre largo', 'vacunas', { nombre: 'x'.repeat(41) }, 'nombre'],
    ['campo que no existe', 'vacunas', { verificada_por: 1 }, ''],
    ['origen impuesto', 'condiciones', { origen: 'veterinario' }, ''],
    ['inicio futuro', 'medicamentos', { desde: dia(1) }, 'desde'],
    ['fin antes del inicio', 'medicamentos', { desde: dia(-3), hasta: dia(-4) }, 'hasta'],
    ['tipo inválido', 'condiciones', { tipo: 'cirugía' }, 'tipo'],
    ['descripción larga', 'condiciones', { descripcion: 'x'.repeat(161) }, 'descripcion'],
  ])('rechaza %s con el campo señalado', async (_n, tipo, extra, campo) => {
    const { token, id } = await clienteConMascota();
    const r = await llamar('post', `/${id}/${tipo}`, token, { ...TIPOS[tipo], ...extra });
    expect(r.status).toBe(400);
    expect(r.body.error.details[0].campo).toBe(campo);
  });
});

describe('Vacunas informadas y aplicadas en PetCare, sin duplicar', () => {
  it('reconoce la misma vacuna escrita distinto, sin adivinar sinónimos', () => {
    expect(new Set(['Vacuna antirrábica', 'ANTIRRABICA', ' vacuna  Antirrábica '].map(claveVacuna)).size).toBe(1);
    expect(claveVacuna('Vacuna contra la tos de las perreras')).toBe(claveVacuna('tos de las perreras'));
    expect(claveVacuna('Rabia')).not.toBe(claveVacuna('Antirrábica'));
    expect(claveVacuna('Vacuna')).toBe('vacuna');
  });

  it('cuenta la aplicación más reciente, venga de donde venga', async () => {
    const { token, id } = await clienteConMascota();
    await aplicar(await cita(id, { estado: 'Realizada', dias: -60 }), 'Vacuna antirrábica', dia(-1));
    await crear(token, id, 'vacunas', { nombre: 'Antirrabica', fecha: dia(-300), proximo_refuerzo: dia(200) }); // más antigua: no tapa la vencida
    let h = (await llamar('get', `/${id}/historial`, token)).body;
    expect(h.vacunas).toEqual([expect.objectContaining({ origen: 'petcare', estado: 'Vencida', profesional: 'Carlos Martínez', id_vacuna: null })]);
    expect((await llamar('get', '/vacunas-pendientes', token)).body).toEqual([
      { id_mascota: id, mascota: 'Luna', vacuna: 'Vacuna antirrábica', aplicada: dia(-60), proxima: dia(-1) }]);

    await crear(token, id, 'vacunas', { fecha: dia(-10), proximo_refuerzo: dia(355) }); // se la pusieron en otra parte
    h = (await llamar('get', `/${id}/historial`, token)).body;
    expect(h.vacunas).toEqual([expect.objectContaining({ origen: 'cliente', estado: 'Al día', aplicada: dia(-10), id_tratamiento: null })]);
    expect(h.tratamientos).toHaveLength(1); // los tratamientos no cambian
    expect((await llamar('get', '/vacunas-pendientes', token)).body).toEqual([]);

    await crear(token, id, 'vacunas', { fecha: undefined, fecha_precision: 'desconocida' }); // sin fecha no desplaza a la que sí la tiene
    h = (await llamar('get', `/${id}/historial`, token)).body;
    expect(h.vacunas).toHaveLength(1);
    expect(h.vacunas_sin_fecha).toEqual([]);
  });

  it('una vacuna informada y vencida también sale en pendientes, solo para su dueño y con la mascota activa', async () => {
    const { token, id } = await clienteConMascota();
    const v = await crear(token, id, 'vacunas', { fecha: dia(-400), proximo_refuerzo: dia(-35) });
    expect((await llamar('get', '/vacunas-pendientes', token)).body).toHaveLength(1);
    const demo = (await llamar('get', '/vacunas-pendientes', await loginClienteDemo())).body;
    expect(demo.some((x) => x.id_mascota === id)).toBe(false);
    await llamar('delete', `/${id}/vacunas/${v.id_vacuna}`, token);
    expect((await llamar('get', '/vacunas-pendientes', token)).body).toEqual([]);
    await crear(token, id, 'vacunas', { fecha: dia(-400), proximo_refuerzo: dia(-35) });
    await llamar('delete', `/${id}`, token);
    expect((await llamar('get', '/vacunas-pendientes', token)).body).toEqual([]);
  });

  it('empates: PetCare manda en la misma fecha o el mismo mes; entre informadas, la verificada', () => {
    const t = { id_tratamiento: 1, fecha: '2026-03-15', servicio: 'Vacunación', tipo_tratamiento: 'Vacuna múltiple', proximo_control: null };
    const v = (id, extra) => ({ id_vacuna: id, nombre: 'múltiple', fecha: '2026-03-01', fecha_precision: 'mes', origen: 'cliente', verificada_en: null, proximo_refuerzo: null, ...extra });
    expect(unirVacunas([t], [v(1)], '2026-12-30').vacunas.map((x) => x.origen)).toEqual(['petcare']);
    expect(unirVacunas([t], [v(1, { fecha: '2026-03-15', fecha_precision: 'exacta' })], '2026-12-30').vacunas[0].origen).toBe('petcare');
    expect(unirVacunas([t], [v(1, { fecha: '2026-04-01' })], '2026-12-30').vacunas[0].id_vacuna).toBe(1);
    expect(unirVacunas([], [v(1, { verificada_en: new Date() }), v(2)], '2026-12-30').vacunas.map((x) => x.id_vacuna)).toEqual([1]);
  });

  it('no deja repetir el mismo dato: ni dos veces, ni a la vez, ni lo que ya aplicó PetCare, ni al corregir', async () => {
    const { token, id } = await clienteConMascota();
    for (const tipo of Object.keys(TIPOS)) {
      const rs = await Promise.all([1, 2, 3].map(() => llamar('post', `/${id}/${tipo}`, token, TIPOS[tipo])));
      expect(rs.map((r) => r.status).sort(), tipo).toEqual([201, 409, 409]);
      expect(rs.find((r) => r.status === 409).body.error.code).toBe('YA_REGISTRADO');
    }
    const c = await cita(id, { estado: 'Realizada', dias: -20 });
    await aplicar(c, 'Vacuna múltiple');
    expect((await llamar('post', `/${id}/vacunas`, token, { nombre: 'Multiple', fecha: dia(-20), fecha_precision: 'exacta' })).status).toBe(409);
    expect((await llamar('post', `/${id}/vacunas`, token, { nombre: 'Multiple', fecha: dia(-20).slice(0, 7), fecha_precision: 'mes' })).status).toBe(409);
    const otra = await crear(token, id, 'vacunas', { fecha: dia(-101) });
    expect((await llamar('patch', `/${id}/vacunas/${otra.id_vacuna}`, token, { version: 1, fecha: dia(-100) })).status).toBe(409);
    // Volver a tomar un medicamento que ya terminó no es repetirlo.
    const m = (await llamar('get', `/${id}/salud`, token)).body.medicamentos[0];
    await llamar('patch', `/${id}/medicamentos/${m.id_medicamento}`, token, { version: 1, hasta: dia(-1) });
    await crear(token, id, 'medicamentos', { desde: hoy });
  });
});

describe('Tope de registros por mascota', () => {
  it('ni con altas simultáneas se pasa del tope, y crear y retirar en bucle también tiene límite', async () => {
    const { token, id } = await clienteConMascota();
    await query(`INSERT INTO condicion_mascota (id_mascota, tipo, descripcion, origen)
      SELECT $1, 'enfermedad', 'Condición ' || n, 'cliente' FROM generate_series(1, $2::int) n`, [id, TOPES.condiciones - 1]);
    const rs = await Promise.all([1, 2, 3, 4].map((n) => llamar('post', `/${id}/condiciones`, token, { tipo: 'alergia', descripcion: `Alergia ${n}` })));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 422, 422, 422]);
    expect(rs.find((r) => r.status === 422).body.error.code).toBe('LIMITE_REGISTROS');
    await query('UPDATE condicion_mascota SET activa = FALSE, retirada_en = now() WHERE id_mascota = $1', [id]);
    expect((await llamar('post', `/${id}/condiciones`, token, TIPOS.condiciones)).status).toBe(201);
    await query(`INSERT INTO condicion_mascota (id_mascota, tipo, descripcion, origen, activa, retirada_en)
      SELECT $1, 'enfermedad', 'x' || n, 'cliente', FALSE, now() FROM generate_series(1, $2::int) n`, [id, TOPES.condiciones * 5]);
    expect((await llamar('post', `/${id}/condiciones`, token, { tipo: 'alergia', descripcion: 'Polen' })).status).toBe(422);
  });
});

describe('Seguridad en la ficha de la visita y «Descargar mis datos»', () => {
  const detalle = async (idCita, token) => (await request(app).get(`/api/v1/citas/${idCita}`).set(auth(token))).body.mascota;

  it('quien va a la casa ve alergias y condiciones, también con la visita Programada; cancelada o antigua, no se afirma nada', async () => {
    const { token, id } = await clienteConMascota({ condiciones_medicas: 'Nerviosa' });
    await crear(token, id, 'condiciones');
    const esperado = [{ tipo: 'alergia', descripcion: 'Penicilina', origen: 'cliente' }];
    expect((await detalle(await cita(id, { estado: 'Programada', dias: 2 }), carlos)).condiciones).toEqual(esperado);
    const baño = await detalle(await cita(id, { personal: 2 }), diana);
    expect(baño).toMatchObject({ condiciones: esperado, condiciones_medicas: 'Nerviosa' });
    const cancelada = await cita(id, { estado: 'Cancelada' });
    expect((await detalle(cancelada, carlos)).condiciones).toBeNull();
    expect((await detalle(await cita(id, { estado: 'Realizada', dias: -31 }), carlos)).condiciones).toBeNull();
    expect((await detalle(cancelada, admin)).condiciones).toEqual(esperado);
    expect(await detalle(cancelada, token)).not.toHaveProperty('condiciones');
  });

  it('la copia de datos trae lo informado, también lo retirado, y nada de otras personas', async () => {
    const { token, id } = await clienteConMascota();
    const otro = await clienteConMascota();
    await crear(otro.token, otro.id, 'medicamentos', { nombre: 'Ajeno' });
    await cita(id);
    const v = await crear(token, id, 'vacunas');
    await llamar('post', `/${id}/vacunas/${v.id_vacuna}/verificar`, carlos, { version: 1 });
    const m = await crear(token, id, 'medicamentos');
    await llamar('delete', `/${id}/medicamentos/${m.id_medicamento}`, token);
    await crear(token, id, 'condiciones');
    const r = (await request(app).get('/api/v1/perfil/mis-datos').set(auth(token))).body;
    expect(r.vacunas_informadas).toEqual([expect.objectContaining({ nombre: 'Vacuna antirrábica', verificada_por_nombre: 'Carlos Martínez' })]);
    expect(r.medicamentos_mascota).toHaveLength(1);
    expect(r.medicamentos_mascota[0].retirado_en).not.toBeNull();
    expect(r.condiciones_mascota).toHaveLength(1);
    expect(JSON.stringify(r)).not.toContain('Ajeno');
  });
});
