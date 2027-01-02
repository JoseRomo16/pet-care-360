// Fórmula veterinaria en la API (spec features/14-formula-medica.md): quién formula, quién lee, numeración, doble envío,
// anulación, «qué toma ahora» y registro de consultas. Datos ficticios.
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { randomUUID, randomBytes } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { getDocumentProxy } from 'unpdf';
import {
  app, registrarCliente, loginAdmin, loginPersonal, agendar, crearHuecos, llegaElDiaDe } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { empresa } from '../src/config/empresa.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

// La base se comparte entre archivos: los veterinarios de esta prueba no pueden quedar libres en la agenda de las demás.
const creados = [];
afterAll(async () => {
  await query(`UPDATE personal SET estado = 'Inactivo' WHERE id_personal = ANY($1::int[])`, [creados]);
  await closePool();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (metodo, ruta, token) => { const r = request(app)[metodo](`/api/v1${ruta}`); return token ? r.set(auth(token)) : r; };
const binario = (r) => r.buffer(true).parse((res, listo) => { const partes = []; res.on('data', (d) => partes.push(d)); res.on('end', () => listo(null, Buffer.concat(partes))); });
const hoy = () => ahoraNegocio().fecha;
const masDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const hueco = crearHuecos(2500); // rango propio (ver los demás archivos de pruebas)

async function textoPdf(bytes) {
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  let texto = '';
  for (let i = 1; i <= doc.numPages; i += 1) texto += (await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ') + ' ';
  return texto.replace(/\s+/g, ' ');
}

/** PNG de 8 bits en gris; con `ruido` pesa casi tanto como sus píxeles. */
function png(ancho = 200, alto = 60, { ruido = false } = {}) {
  const trozo = (tipo, datos) => {
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
    const suma = Buffer.alloc(4); suma.writeUInt32BE(crc32(cuerpo) >>> 0);
    return Buffer.concat([largo, cuerpo, suma]);
  };
  const cab = Buffer.alloc(13); cab.writeUInt32BE(ancho, 0); cab.writeUInt32BE(alto, 4); cab[8] = 8; cab[9] = 0;
  const pixeles = ruido ? randomBytes((ancho + 1) * alto) : Buffer.alloc((ancho + 1) * alto, 200);
  for (let f = 0; f < alto; f += 1) pixeles[f * (ancho + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', cab), trozo('IDAT', deflateSync(pixeles)), trozo('IEND', Buffer.alloc(0))])
    .toString('base64');
}

const etapa = (dosis, duracion) => ({ dosis, frecuencia: 'Cada 12 horas', duracion });
const medicamento = (extra = {}) => ({
  nombre: 'Medicamento de prueba A', forma: 'Tableta', concentracion: '5 mg', via: 'Vía oral',
  cantidad: { valor: 1, unidad: 'caja de 20 tabletas' },
  etapas: [etapa('Una tableta', { tipo: 'dias', dias: 2 }), etapa('Media tableta', { tipo: 'indefinida' })], ...extra,
});
const receta = (extra = {}) => ({
  clave: randomUUID(), alergias_revisadas: true, sin_control_especial: true, peso_kg: 12.5, medicamentos: [medicamento()], ...extra,
});

let admin, carlos, diana, vetB, idVetB, idCarlos, dueno, otroCliente;

async function profesional(cargo, extra = {}) {
  const u = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-9);
  const correo = `prof_${u}@demo.co`;
  const r = await api('post', '/personal', admin).send({
    numero_documento: u, nombres: 'Paula', apellidos: 'Prueba', cargo, telefono: '3001234567', correo,
    cuenta: { direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true }, ...extra,
  });
  expect(r.status).toBe(201);
  await api('post', '/auth/activar').send({ token: r.body.token_dev, contrasena: 'ClavePropia9' });
  const login = await api('post', '/auth/login').send({ correo, contrasena: 'ClavePropia9' });
  creados.push(r.body.id_personal);
  return { token: login.body.token, id: r.body.id_personal };
}

async function mascotaNueva(cliente = dueno, nombre = 'Luna') {
  const r = await api('post', '/mascotas', cliente.token).send({ nombre, especie: 'Felino', sexo: 'H', fecha_nacimiento: '2020-08-01' });
  expect(r.status).toBe(201);
  return r.body.id_mascota;
}

/** Cita del profesional indicado. Por defecto, Confirmada y con la visita de hoy. */
async function cita(idMascota, { personal = idCarlos, servicio = 1, estado = 'Confirmada', esHoy = true, cliente = dueno } = {}) {
  const c = await agendar(cliente.token, { id_mascota: idMascota, id_servicio: servicio, id_personal: personal, ...hueco() });
  expect(c.status).toBe(201);
  const id = c.body.id_cita;
  await query('UPDATE cita SET estado = $2 WHERE id_cita = $1', [id, estado]);
  if (esHoy) await llegaElDiaDe(id);
  return id;
}

const emitir = (idCita, cuerpo = receta(), token = carlos) => api('post', `/citas/${idCita}/formula`, token).send(cuerpo);
const pdf = (idFormula, token) => binario(api('get', `/formulas/${idFormula}/pdf`, token));

/** Mascota, cita y fórmula ya emitida. */
async function emitida(extra = {}, opciones = {}) {
  const idMascota = await mascotaNueva();
  const idCita = await cita(idMascota, opciones);
  const r = await emitir(idCita, receta(extra));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { idMascota, idCita, f: r.body };
}

beforeAll(async () => {
  admin = await loginAdmin();
  carlos = await loginPersonal();
  diana = await loginPersonal('diana.estetica@vetsur.co');
  idCarlos = (await query(`SELECT id_personal FROM personal WHERE correo = 'carlos.vet@vetsur.co'`)).rows[0].id_personal;
  ({ token: vetB, id: idVetB } = await profesional('Médico veterinario', { tarjeta_profesional: 'TP-555' }));
  dueno = await registrarCliente({ nombres: 'Ana', apellidos: 'Ejemplo' });
  otroCliente = await registrarCliente();
});

describe('Firma del veterinario', () => {
  it('sin firma cargada no se emite', async () => {
    const idCita = await cita(await mascotaNueva());
    const r = await emitir(idCita);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('FIRMA_REQUERIDA');
    expect((await query('SELECT 1 FROM formula WHERE id_cita = $1', [idCita])).rowCount).toBe(0);
  });

  it('la sube el propio veterinario (también una de más de 100 KB); no un estilista, un cliente ni la administración', async () => {
    for (const token of [carlos, vetB]) {
      const grande = png(520, 280, { ruido: true });
      expect(grande.length).toBeGreaterThan(100 * 1024);
      const r = await api('post', '/formulas/mi-firma', token).send({ imagen: grande });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect((await api('get', '/formulas/mi-firma', token)).body.imagen).toMatch(/^data:image\/png;base64,/);
    }
    for (const token of [diana, dueno.token, admin]) {
      expect((await api('post', '/formulas/mi-firma', token).send({ imagen: png() })).status).toBe(403);
    }
    expect((await api('post', '/formulas/mi-firma', carlos).send({ imagen: Buffer.from('no es una imagen').toString('base64') })).status).toBe(400);
  });
});

describe('Emisión', () => {
  it('emite con número, guarda el PDF una vez y el dueño lo descarga con sus datos', async () => {
    const { f, idMascota } = await emitida({ pronostico: 'Bueno', nota_compra: 'Comprar en droguería veterinaria' });
    expect(f.consecutivo).toMatch(/^F-\d{4}-\d{6}$/);
    expect(f.estado).toBe('Vigente');
    const r = await pdf(f.id_formula, dueno.token);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.headers['cache-control']).toContain('no-store');
    const texto = await textoPdf(r.body);
    for (const dato of [f.consecutivo, `HC-${String(idMascota).padStart(6, '0')}`, 'Ana Ejemplo', 'Luna', '12,5 kg', 'Medicamento de prueba A', 'Bueno', 'droguería', 'Tarjeta profesional']) {
      expect(texto).toContain(dato);
    }
    const { rows: [fila] } = await query(`SELECT octet_length(pdf) AS largo, huella, encode(sha256(pdf), 'hex') AS real FROM formula WHERE id_formula = $1`, [f.id_formula]);
    expect(fila.huella).toBe(fila.real);
    expect(fila.largo).toBe(r.body.length);
    expect((await query('SELECT count(*)::int AS n FROM formula_etapa e JOIN formula_item i USING (id_item) WHERE i.id_formula = $1', [f.id_formula])).rows[0].n).toBe(2);
  });

  it('sin razón social ni NIT se omite la línea; con ellos, se imprimen', async () => {
    const antes = { razonSocial: empresa.razonSocial, nit: empresa.nit };
    try {
      Object.assign(empresa, { razonSocial: '', nit: '' });
      const sin = await emitida();
      const textoSin = await textoPdf((await pdf(sin.f.id_formula, dueno.token)).body);
      expect(textoSin).not.toContain('NIT');
      expect(textoSin).not.toContain('pendiente');
      Object.assign(empresa, { razonSocial: 'Empresa de Prueba SAS', nit: '900000000-0' });
      const con = await emitida();
      expect(await textoPdf((await pdf(con.f.id_formula, dueno.token)).body)).toContain('Empresa de Prueba SAS · NIT 900000000-0');
    } finally { Object.assign(empresa, antes); }
  });

  it('exige peso o motivo, alergias revisadas y declarar que no hay control especial', async () => {
    const idCita = await cita(await mascotaNueva());
    for (const [campo, cambio] of [
      ['peso_kg', { peso_kg: undefined }], ['alergias_revisadas', { alergias_revisadas: false }], ['sin_control_especial', { sin_control_especial: undefined }],
      ['medicamentos', { medicamentos: [] }],
    ]) {
      const r = await emitir(idCita, receta(cambio));
      expect(r.status, campo).toBe(400);
      expect(JSON.stringify(r.body.error.details), campo).toContain(campo);
    }
    const conMotivo = await emitir(idCita, receta({ peso_kg: undefined, motivo_sin_peso: 'No se dejó pesar' }));
    expect(conMotivo.status).toBe(201);
    expect(await textoPdf((await pdf(conMotivo.body.id_formula, dueno.token)).body)).toContain('No se dejó pesar');
  });

  it('las alergias de la ficha se imprimen aunque no se envíen, y las que agrega el veterinario quedan en la ficha', async () => {
    const idMascota = await mascotaNueva();
    await api('post', `/mascotas/${idMascota}/condiciones`, dueno.token).send({ tipo: 'alergia', descripcion: 'Penicilina' });
    const idCita = await cita(idMascota);
    const r = await emitir(idCita, receta({ alergias_adicionales: ['Látex'] }));
    expect(r.status).toBe(201);
    const texto = await textoPdf((await pdf(r.body.id_formula, dueno.token)).body);
    expect(texto).toContain('Penicilina');
    expect(texto).toContain('Látex');
    const alergias = (await api('get', `/mascotas/${idMascota}/salud`, dueno.token)).body.condiciones.map((c) => c.descripcion);
    expect(alergias).toEqual(expect.arrayContaining(['Penicilina', 'Látex']));
  });

  it('el día 1 es el de la emisión; un medicamento puede empezar después, nunca antes', async () => {
    const idCita = await cita(await mascotaNueva());
    const antes = await emitir(idCita, receta({ medicamentos: [medicamento({ inicio: masDias(hoy(), -1) })] }));
    expect(antes.status).toBe(400);
    const r = await emitir(idCita, receta({ medicamentos: [medicamento(), medicamento({ nombre: 'Medicamento de prueba B', inicio: masDias(hoy(), 3) })] }));
    expect(r.status).toBe(201);
    const { rows } = await query(`SELECT to_char(inicio, 'YYYY-MM-DD') AS inicio FROM formula_item WHERE id_formula = $1 ORDER BY orden`, [r.body.id_formula]);
    expect(rows.map((x) => x.inicio)).toEqual([hoy(), masDias(hoy(), 3)]);
  });

  it('en una visita realizada de hace días, el día 1 sigue siendo hoy (el de la emisión)', async () => {
    const idCita = await cita(await mascotaNueva(), { estado: 'Realizada' });
    await query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [idCita, masDias(hoy(), -5)]);
    const r = await emitir(idCita);
    expect(r.status).toBe(201);
    const { rows: [i] } = await query(`SELECT to_char(inicio, 'YYYY-MM-DD') AS inicio FROM formula_item WHERE id_formula = $1`, [r.body.id_formula]);
    expect(i.inicio).toBe(hoy());
  });

  it('la vista previa es un PDF marcado como borrador y no guarda nada ni gasta número', async () => {
    const idCita = await cita(await mascotaNueva());
    const ultimo = async () => (await query('SELECT COALESCE(max(ultimo), 0)::int AS n FROM formula_consecutivo')).rows[0].n;
    const n = await ultimo();
    const r = await binario(api('post', `/citas/${idCita}/formula/vista-previa`, carlos).send(receta()));
    expect(r.status).toBe(200);
    expect(await textoPdf(r.body)).toContain('BORRADOR');
    expect(await ultimo()).toBe(n);
    expect((await query('SELECT 1 FROM formula WHERE id_cita = $1', [idCita])).rowCount).toBe(0);
  });

  it('un doble toque no emite dos, y dos fórmulas a la vez no repiten número', async () => {
    const idCita = await cita(await mascotaNueva());
    const cuerpo = receta();
    const [a, b] = await Promise.all([emitir(idCita, cuerpo), emitir(idCita, cuerpo)]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id_formula).toBe(b.body.id_formula);
    expect((await query('SELECT 1 FROM formula WHERE id_cita = $1', [idCita])).rowCount).toBe(1);
    const otra = await emitir(idCita, receta());
    expect(otra.status).toBe(409);
    const citas = [await cita(await mascotaNueva()), await cita(await mascotaNueva()), await cita(await mascotaNueva())];
    const rs = await Promise.all(citas.map((id) => emitir(id)));
    expect(rs.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(new Set(rs.map((r) => r.body.consecutivo)).size).toBe(3);
  });

  it('solo confirmadas desde el día de la visita y realizadas hasta 30 días después', async () => {
    const casos = [
      ['programada', await cita(await mascotaNueva(), { estado: 'Programada' })],
      ['confirmada de otro día', await cita(await mascotaNueva(), { esHoy: false })],
      ['cancelada', await cita(await mascotaNueva(), { estado: 'Cancelada' })],
      ['no atendida', await cita(await mascotaNueva(), { estado: 'No atendida' })],
    ];
    const vieja = await cita(await mascotaNueva(), { estado: 'Realizada' });
    await query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [vieja, masDias(hoy(), -31)]);
    casos.push(['realizada hace 31 días', vieja]);
    for (const [nombre, idCita] of casos) {
      const r = await emitir(idCita);
      expect(r.status, nombre).toBe(422);
      expect(r.body.error.code, nombre).toBe('FORMULA_NO_DISPONIBLE');
    }
  });

  it('no formulan otro veterinario, un estilista, la administración ni el cliente', async () => {
    const idMascota = await mascotaNueva();
    const idCita = await cita(idMascota);
    const idBano = await cita(idMascota, { personal: 2, servicio: 3 });
    expect((await emitir(idCita, receta(), vetB)).status).toBe(404);
    expect((await emitir(idBano, receta(), diana)).status).toBe(403);
    expect((await emitir(idCita, receta(), admin)).status).toBe(403);
    expect((await emitir(idCita, receta(), dueno.token)).status).toBe(403);
    expect((await api('get', `/citas/${idCita}/atencion`, vetB)).status).toBe(404);
    expect((await api('get', `/citas/${idBano}/atencion`, diana)).status).toBe(403);
  });

  it('antes de empezar: alergias, texto antiguo, lo que toma y si puede formular', async () => {
    const idMascota = await mascotaNueva();
    await query(`UPDATE mascota SET condiciones_medicas = 'Alérgica al pollo (texto antiguo)' WHERE id_mascota = $1`, [idMascota]);
    const idCita = await cita(idMascota);
    const r = await api('get', `/citas/${idCita}/atencion`, carlos);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      puede_formular: true, tiene_firma: true, formula_vigente: null, condiciones_medicas: 'Alérgica al pollo (texto antiguo)', fecha_hoy: hoy(),
    });
  });
});

describe('Quién lee la fórmula', () => {
  it('rechaza a otro cliente, a un veterinario sin esa cita o con la cita cancelada, a un estilista y a un enlace copiado', async () => {
    const { f, idMascota } = await emitida();
    await cita(idMascota, { personal: idVetB, estado: 'Cancelada' });
    await cita(idMascota, { personal: 2, servicio: 3 }); // el estilista sí tiene una visita con la mascota
    for (const [quien, token, estado] of [
      ['otro cliente', otroCliente.token, 404], ['veterinario con la cita cancelada', vetB, 404], ['estilista', diana, 404], ['enlace copiado, sin sesión', null, 401],
    ]) {
      expect((await pdf(f.id_formula, token)).status, `${quien}: PDF`).toBe(estado);
      expect((await api('get', `/formulas/${f.id_formula}`, token)).status, `${quien}: detalle`).toBe(estado);
      expect((await api('get', `/mascotas/${idMascota}/formulas`, token)).status, `${quien}: lista`).toBe(estado);
    }
    expect((await pdf(999999, dueno.token)).status).toBe(404);
  });

  it('la administración ve número, fecha, estado y profesional, no el contenido ni el PDF', async () => {
    const { f, idMascota } = await emitida({ diagnostico: 'Diagnóstico reservado' });
    const lista = await api('get', `/mascotas/${idMascota}/formulas`, admin);
    expect(lista.status).toBe(200);
    expect(Object.keys(lista.body[0]).sort()).toEqual(['consecutivo', 'emitida_en', 'estado', 'id_cita', 'id_formula', 'profesional', 'puede_anular', 'puede_descargar']);
    const detalle = await api('get', `/formulas/${f.id_formula}`, admin);
    expect(detalle.status).toBe(200);
    expect(JSON.stringify([lista.body, detalle.body])).not.toMatch(/Diagnóstico reservado|Medicamento de prueba/);
    expect((await pdf(f.id_formula, admin)).status).toBe(403);
  });

  it('otro veterinario con cita confirmada sí la lee, y cada consulta queda registrada', async () => {
    const { f, idMascota } = await emitida();
    await cita(idMascota, { personal: idVetB });
    expect((await pdf(f.id_formula, vetB)).status).toBe(200);
    expect((await api('get', `/formulas/${f.id_formula}`, dueno.token)).status).toBe(200);
    const { rows } = await query('SELECT accion FROM formula_acceso WHERE id_formula = $1 ORDER BY id_acceso', [f.id_formula]);
    expect(rows.map((r) => r.accion)).toEqual(['descarga', 'consulta']);
  });
});

describe('Anulación', () => {
  it('la anula quien la emitió, con motivo; el PDF original no cambia y la descarga muestra «ANULADA»', async () => {
    const { f, idCita } = await emitida();
    const original = (await query(`SELECT encode(pdf, 'base64') AS pdf, huella FROM formula WHERE id_formula = $1`, [f.id_formula])).rows[0];
    const anular = (token, cuerpo) => api('post', `/formulas/${f.id_formula}/anular`, token).send(cuerpo);
    expect((await anular(carlos, {})).status).toBe(400);
    expect((await anular(vetB, { motivo: 'No es mía' })).status).toBe(404);
    expect((await anular(admin, { motivo: 'El profesional sigue activo' })).status).toBe(403);
    expect((await anular(dueno.token, { motivo: 'x' })).status).toBe(403);
    const r = await anular(carlos, { motivo: 'Dosis mal escrita' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ estado: 'Anulada', motivo_anulacion: 'Dosis mal escrita' });
    expect((await anular(carlos, { motivo: 'Otra vez' })).status).toBe(409);
    const despues = (await query(`SELECT encode(pdf, 'base64') AS pdf, huella, anulada_por, anulada_en FROM formula WHERE id_formula = $1`, [f.id_formula])).rows[0];
    expect({ pdf: despues.pdf, huella: despues.huella }).toEqual(original);
    expect(despues.anulada_por).toBeTruthy();
    expect(despues.anulada_en).toBeTruthy();
    const texto = await textoPdf((await pdf(f.id_formula, dueno.token)).body);
    expect(texto).toContain('ANULADA');
    expect(texto).toContain('Dosis mal escrita');
    expect((await emitir(idCita)).status).toBe(201); // ya se puede emitir la correcta
  });

  it('la administración solo anula si quien la emitió está desactivado', async () => {
    const otro = await profesional('Médico veterinario', { tarjeta_profesional: 'TP-900' });
    await api('post', '/formulas/mi-firma', otro.token).send({ imagen: png() });
    const idMascota = await mascotaNueva();
    const idCita = await cita(idMascota, { personal: otro.id });
    const f = (await emitir(idCita, receta(), otro.token)).body;
    await query(`UPDATE cita SET estado = 'Realizada' WHERE id_cita = $1`, [idCita]);
    expect((await api('patch', `/personal/${otro.id}`, admin).send({ estado: 'Inactivo' })).status).toBe(200);
    const r = await api('post', `/formulas/${f.id_formula}/anular`, admin).send({ motivo: 'El profesional ya no trabaja aquí' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { rows: [fila] } = await query('SELECT u.rol FROM formula f JOIN usuario u ON u.id_usuario = f.anulada_por WHERE id_formula = $1', [f.id_formula]);
    expect(fila.rol).toBe('Administrador');
  });
});

describe('Qué toma ahora, exámenes y datos', () => {
  it('al emitir pasan a «qué toma ahora» y no se editan; al anular dejan de verse sin borrarse', async () => {
    const { f, idMascota } = await emitida();
    const salud = (token = dueno.token) => api('get', `/mascotas/${idMascota}/salud`, token);
    const [m] = (await salud()).body.medicamentos;
    expect(m).toMatchObject({ nombre: 'Medicamento de prueba A', actual: true, puede_editar: false, dosis: 'Una tableta', formula: { id_formula: f.id_formula, consecutivo: f.consecutivo } });
    expect(m.etapas.map((e) => e.dosis)).toEqual(['Una tableta', 'Media tableta']);
    expect((await api('delete', `/mascotas/${idMascota}/medicamentos/${m.id_medicamento}?version=${m.version}`, carlos)).status).toBeGreaterThanOrEqual(400);
    expect((await salud(carlos)).body.medicamentos[0].puede_editar).toBe(false);
    expect((await salud(admin)).body.medicamentos).toEqual([]); // contenido clínico de la fórmula: la administración no lo ve
    await api('post', `/formulas/${f.id_formula}/anular`, carlos).send({ motivo: 'Prueba' });
    expect((await salud()).body.medicamentos).toEqual([]);
    const { rows } = await query('SELECT retirado_en FROM medicamento_mascota WHERE id_formula = $1', [f.id_formula]);
    expect(rows).toHaveLength(1);
    expect(rows[0].retirado_en).not.toBeNull();
  });

  it('los exámenes solicitados quedan pendientes, con fórmula o sin ella', async () => {
    const { f } = await emitida({ examenes_solicitados: [{ nombre: 'Cuadro hemático', nota: 'Antes del control' }] });
    const ficha = (await api('get', `/mascotas/${(await query('SELECT id_mascota FROM formula WHERE id_formula = $1', [f.id_formula])).rows[0].id_mascota}/salud`, dueno.token)).body;
    expect(ficha.examenes.map((e) => e.nombre)).toEqual(['Cuadro hemático']);
    expect((await query('SELECT nombre, estado FROM examen_solicitado WHERE id_formula = $1', [f.id_formula])).rows)
      .toEqual([{ nombre: 'Cuadro hemático', estado: 'pendiente' }]);
    const idCita = await cita(await mascotaNueva(), { estado: 'Realizada' });
    const t = await api('post', `/citas/${idCita}/tratamiento`, carlos).send({
      tipo_tratamiento: 'Consulta', descripcion: 'Control', motivo: 'Vómito', temperatura_c: 38.6, hallazgos: 'Deshidratación leve',
      diagnostico: 'Gastritis', examenes: [{ nombre: 'Coprológico' }],
    });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    expect(t.body).toMatchObject({ motivo: 'Vómito', hallazgos: 'Deshidratación leve', diagnostico: 'Gastritis' });
    expect(Number(t.body.temperatura_c)).toBe(38.6);
    expect((await query('SELECT nombre FROM examen_solicitado WHERE id_cita = $1 AND id_formula IS NULL', [idCita])).rows).toEqual([{ nombre: 'Coprológico' }]);
  });

  it('«Descargar mis datos» incluye las fórmulas y los exámenes, sin la imagen de la firma', async () => {
    const { f } = await emitida({ examenes_solicitados: [{ nombre: 'Ecografía' }] });
    const r = await api('get', '/perfil/mis-datos', dueno.token);
    const texto = JSON.stringify(r.body);
    expect(texto).toContain(f.consecutivo);
    expect(texto).toContain('Ecografía');
    expect(texto).not.toMatch(/"firma":"/);
  });
});

describe('Quién registra la valoración clínica', () => {
  it('ni un estilista ni la administración guardan valoración clínica ni piden exámenes', async () => {
    const { rows: [{ id_personal: idDiana }] } = await query(`SELECT id_personal FROM personal WHERE correo = 'diana.estetica@vetsur.co'`);
    const { rows: [{ id_servicio }] } = await query(
      `SELECT s.id_servicio FROM servicio s WHERE s.categoria ILIKE 'est%' AND s.estado = 'Activo' ORDER BY s.id_servicio LIMIT 1`);
    const idCita = await cita(await mascotaNueva(), { personal: idDiana, servicio: id_servicio, estado: 'Realizada' });
    const base = { tipo_tratamiento: 'Baño', descripcion: 'Baño y corte.' };
    for (const token of [diana, admin]) {
      for (const extra of [{ diagnostico: 'Dermatitis' }, { hallazgos: 'Piel irritada' }, { examenes: [{ nombre: 'Raspado' }] }]) {
        const r = await api('post', `/citas/${idCita}/tratamiento`, token).send({ ...base, ...extra });
        expect(r.status, JSON.stringify(extra)).toBe(403);
      }
    }
    expect((await query('SELECT 1 FROM examen_solicitado WHERE id_cita = $1', [idCita])).rowCount).toBe(0);
    expect((await api('post', `/citas/${idCita}/tratamiento`, diana).send(base)).status).toBe(201);
  });
});

describe('Casos que encontró la revisión', () => {
  beforeAll(async () => { expect((await api('post', '/formulas/mi-firma', carlos).send({ imagen: png() })).status).toBe(200); });
  const tratamiento = (extra = {}) => ({ tipo_tratamiento: 'Consulta', descripcion: 'Valoración de prueba.', ...extra });

  it('repetir un envío ya anulado o cambiado no devuelve la anterior como si se hubiera emitido', async () => {
    const envio = receta();
    const { idCita, f } = await emitida(envio);
    const cambiado = await emitir(idCita, { ...envio, medicamentos: [medicamento({ nombre: 'Otro medicamento' })] });
    expect(cambiado.status).toBe(409);
    expect(cambiado.body.error.code).toBe('ENVIO_YA_USADO');
    expect((await api('post', `/formulas/${f.id_formula}/anular`, carlos).send({ motivo: 'Se corrige' })).status).toBe(200);
    const anulada = await emitir(idCita, envio);
    expect(anulada.status).toBe(409);
    expect(anulada.body.error.code).toBe('ENVIO_YA_USADO');
    expect((await emitir(idCita, { ...envio, clave: randomUUID() })).status).toBe(201);
  });

  it('una visita confirmada que nadie cerró deja de admitir atención y fórmula a los 30 días', async () => {
    const idCita = await cita(await mascotaNueva(), { esHoy: false });
    await query(`UPDATE cita SET fecha = $2, hora_inicio = '06:00', hora_fin = '06:30' WHERE id_cita = $1`, [idCita, masDias(hoy(), -40)]);
    for (const r of [await api('get', `/citas/${idCita}/atencion`, carlos), await emitir(idCita)]) {
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      expect(r.body.error.code).toBe('FORMULA_NO_DISPONIBLE');
    }
  });

  it('la administración no recibe motivo, temperatura, hallazgos ni diagnóstico de la atención', async () => {
    const idCita = await cita(await mascotaNueva(), { estado: 'Realizada' });
    const clinico = { motivo: 'Vómito', temperatura_c: 38.6, hallazgos: 'Dolor abdominal', diagnostico: 'Gastritis' };
    expect((await api('post', `/citas/${idCita}/tratamiento`, carlos).send(tratamiento(clinico))).status).toBe(201);
    const visto = (await api('get', `/citas/${idCita}`, admin)).body.tratamiento;
    expect(visto.descripcion).toBe('Valoración de prueba.');
    for (const campo of Object.keys(clinico)) expect(visto, campo).not.toHaveProperty(campo);
    expect((await api('get', `/citas/${idCita}`, dueno.token)).body.tratamiento.diagnostico).toBe('Gastritis');
  });

  it('repetir el mismo registro de tratamiento (respuesta perdida) no lo duplica', async () => {
    const idCita = await cita(await mascotaNueva(), { estado: 'Realizada' });
    const cuerpo = tratamiento({ examenes: [{ nombre: 'Parcial de orina' }] });
    const [a, b] = await Promise.all([1, 2].map(() => api('post', `/citas/${idCita}/tratamiento`, carlos).send(cuerpo)));
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id_tratamiento).toBe(b.body.id_tratamiento);
    expect((await query('SELECT 1 FROM tratamiento WHERE id_cita = $1', [idCita])).rowCount).toBe(1);
    expect((await query('SELECT 1 FROM examen_solicitado WHERE id_cita = $1', [idCita])).rowCount).toBe(1);
  });

  it('un examen pedido al registrar y repetido en la fórmula queda una sola vez, dentro de ella', async () => {
    const idCita = await cita(await mascotaNueva(), { estado: 'Realizada' });
    await api('post', `/citas/${idCita}/tratamiento`, carlos).send(tratamiento({ examenes: [{ nombre: 'Cuadro hemático' }] })).expect(201);
    const f = await emitir(idCita, receta({ examenes_solicitados: [{ nombre: 'Cuadro hemático' }] }));
    expect(f.status, JSON.stringify(f.body)).toBe(201);
    expect((await query('SELECT id_formula FROM examen_solicitado WHERE id_cita = $1', [idCita])).rows).toEqual([{ id_formula: f.body.id_formula }]);
  });

  it('los medicamentos de fórmulas no gastan el tope de lo que informa el propietario', async () => {
    const { idMascota, f } = await emitida();
    await query(
      `INSERT INTO medicamento_mascota (id_mascota, nombre, origen, id_personal, id_formula)
       SELECT $1, 'De fórmula ' || n, 'veterinario', $2, $3 FROM generate_series(1, 45) n`, [idMascota, idCarlos, f.id_formula]);
    const r = await api('post', `/mascotas/${idMascota}/medicamentos`, dueno.token).send({ nombre: 'Informado por el propietario' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  });
});

describe('Lo que dice la ficha sobre alergias o condiciones', () => {
  beforeAll(async () => { expect((await api('post', '/formulas/mi-firma', carlos).send({ imagen: png() })).status).toBe(200); });

  const ETIQUETA = 'Informado en la ficha (alergias o condiciones médicas):';
  async function visitaCon(texto, alergia) {
    const idMascota = await mascotaNueva();
    await query('UPDATE mascota SET condiciones_medicas = $2 WHERE id_mascota = $1', [idMascota, texto]);
    if (alergia) await api('post', `/mascotas/${idMascota}/condiciones`, dueno.token).send({ tipo: 'alergia', descripcion: alergia }).expect(201);
    return { idMascota, idCita: await cita(idMascota) };
  }
  const guardado = async (idFormula) => (await query('SELECT contenido FROM formula WHERE id_formula = $1', [idFormula])).rows[0].contenido.alergias;
  const previa = (idCita) => binario(api('post', `/citas/${idCita}/formula/vista-previa`, carlos).send(receta()));

  it('solo el texto libre: sale en la vista previa, en la fórmula, en lo guardado y en la anulada; no se vuelve alergia', async () => {
    const { idMascota, idCita } = await visitaCon('Alergia a la penicilina');
    const vista = await textoPdf((await previa(idCita)).body);
    const f = (await emitir(idCita)).body;
    const emitido = await textoPdf((await pdf(f.id_formula, dueno.token)).body);
    await api('post', `/formulas/${f.id_formula}/anular`, carlos).send({ motivo: 'Se corrige' }).expect(200);
    const anulada = await textoPdf((await pdf(f.id_formula, dueno.token)).body);
    expect(anulada).toContain('ANULADA');
    for (const texto of [vista, emitido, anulada]) {
      expect(texto).toContain(`${ETIQUETA} Alergia a la penicilina.`);
      expect(texto).not.toMatch(/ninguna/i);
    }
    expect(await guardado(f.id_formula)).toEqual({ lista: [], ficha: 'Alergia a la penicilina', revisadas: true });
    expect((await query(`SELECT 1 FROM condicion_mascota WHERE id_mascota = $1`, [idMascota])).rowCount).toBe(0);
  });

  it('texto libre y alergias registradas: salen los dos, y un texto del máximo de la ficha llega completo', async () => {
    const largo = `${'Dato ficticio de la ficha. '.repeat(36)}FIN-DEL-TEXTO`.slice(-1000);
    const { idCita } = await visitaCon(largo, 'Polen');
    const f = (await emitir(idCita)).body;
    const texto = await textoPdf((await pdf(f.id_formula, dueno.token)).body);
    expect(texto).toContain('Alergias: Polen.');
    expect(texto).toContain(ETIQUETA);
    expect(texto).toContain('FIN-DEL-TEXTO');
    expect(await guardado(f.id_formula)).toMatchObject({ lista: ['Polen'], ficha: largo.trim() });
  });

  it('sin texto ni alergias: «ninguna informada por el propietario»', async () => {
    const { idCita } = await visitaCon(null);
    const f = (await emitir(idCita)).body;
    expect(await textoPdf((await pdf(f.id_formula, dueno.token)).body)).toContain('Alergias: ninguna informada por el propietario.');
    expect(await guardado(f.id_formula)).toEqual({ lista: [], revisadas: true });
  });
});

// Una fórmula vigente es de una visita que ocurrió: no puede quedar «Cancelada» ni «No atendida» sin anularla antes.
describe('Fórmula vigente y estado de la visita', () => {
  beforeAll(async () => { await api('post', '/formulas/mi-firma', carlos).send({ imagen: png() }).expect(200); });
  const pasar = (idCita, token, cuerpo) => api('patch', `/citas/${idCita}/estado`, token).send(cuerpo);
  const estadoDe = async (idCita) => (await query('SELECT estado FROM cita WHERE id_cita = $1', [idCita])).rows[0].estado;
  const rechazada = async (r, idCita, estado = 'Confirmada') => {
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    expect(r.body.error.code).toBe('FORMULA_VIGENTE');
    expect(r.body.error.message).toMatch(/anular/i);
    expect(await estadoDe(idCita)).toBe(estado);
  };

  it('no la cancela la administración ni queda «No atendida»; tras anularla, sí', async () => {
    const { idCita, f } = await emitida();
    await rechazada(await pasar(idCita, admin, { estado: 'Cancelada', nota: 'Prueba' }), idCita);
    await llegaElDiaDe(idCita, { minutosDespues: 20 });
    for (const [token, cuerpo] of [
      [carlos, { estado: 'No atendida', nota: 'Nadie abrió' }],
      [admin, { estado: 'No atendida', motivo: 'Profesional no asistió', nota: 'Prueba' }],
    ]) await rechazada(await pasar(idCita, token, cuerpo), idCita);
    await api('post', `/formulas/${f.id_formula}/anular`, carlos).send({ motivo: 'Se cancela la visita' }).expect(200);
    await pasar(idCita, admin, { estado: 'Cancelada', nota: 'Prueba' }).expect(200);
  });

  it('tampoco la cancela el cliente (visita reprogramada con la fórmula ya emitida)', async () => {
    const { idCita } = await emitida();
    const { fecha, hora_inicio: hora } = hueco();
    await query(`UPDATE cita SET fecha = $2, hora_inicio = $3::time, hora_fin = $3::time + interval '30 minutes' WHERE id_cita = $1`, [idCita, fecha, hora]);
    await rechazada(await pasar(idCita, dueno.token, { estado: 'Cancelada' }), idCita);
  });

  it('con quien la emitió desactivado, el mensaje manda a la administración, que la anula y cancela', async () => {
    const otro = await profesional('Médico veterinario', { tarjeta_profesional: 'TP-556' });
    await api('post', '/formulas/mi-firma', otro.token).send({ imagen: png() }).expect(200);
    const idCita = await cita(await mascotaNueva(), { personal: otro.id });
    const f = (await emitir(idCita, receta(), otro.token)).body;
    await query(`UPDATE personal SET estado = 'Inactivo' WHERE id_personal = $1`, [otro.id]);
    const r = await pasar(idCita, admin, { estado: 'Cancelada', nota: 'Prueba' });
    await rechazada(r, idCita);
    expect(r.body.error.message).toMatch(/administración/i);
    await api('post', `/formulas/${f.id_formula}/anular`, admin).send({ motivo: 'Profesional desactivado' }).expect(200);
    await pasar(idCita, admin, { estado: 'Cancelada', nota: 'Prueba' }).expect(200);
  });
});

describe('Fórmula vigente y cambios de la visita', () => {
  beforeAll(async () => { await api('post', '/formulas/mi-firma', carlos).send({ imagen: png() }).expect(200); });
  const filaDe = async (idCita) => (await query(
    'SELECT estado, id_personal, fecha::text AS fecha, hora_inicio::text AS hora FROM cita WHERE id_cita = $1', [idCita])).rows[0];
  const reasignar = (idCita, idPersonal) => api('patch', `/citas/${idCita}/profesional`, admin).send({ id_personal: idPersonal });
  const reprogramar = (idCita, token) => { const { fecha, hora_inicio: hora } = hueco(); return api('patch', `/citas/${idCita}/reprogramar`, token).send({ fecha, hora }); };
  const anular = (idFormula, token = carlos) => api('post', `/formulas/${idFormula}/anular`, token).send({ motivo: 'Cambia la visita' }).expect(200);
  /** La fórmula se emite el día de la visita; luego la visita queda para otro día, sin haber empezado. */
  async function aFuturo(idCita) {
    const { fecha, hora_inicio: hora } = hueco();
    await query(`UPDATE cita SET fecha = $2, hora_inicio = $3::time, hora_fin = $3::time + interval '30 minutes' WHERE id_cita = $1`, [idCita, fecha, hora]);
  }
  async function conFormulaAFuturo() {
    const e = await emitida();
    await aFuturo(e.idCita);
    return e;
  }
  /** 409 FORMULA_VIGENTE, con qué no se puede hacer y quién debe anularla; la visita no cambia. */
  async function rechazado(pedido, idCita, que, quien = /veterinario que la emitió/) {
    const antes = await filaDe(idCita);
    const r = await pedido;
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    expect(r.body.error.code).toBe('FORMULA_VIGENTE');
    expect(r.body.error.message).toMatch(que);
    expect(r.body.error.message).toMatch(/anular/);
    expect(r.body.error.message).toMatch(quien);
    expect(await filaDe(idCita)).toEqual(antes);
  }

  it('la administración no le cambia el profesional; tras anularla, sí', async () => {
    const { idCita, f } = await conFormulaAFuturo();
    await rechazado(reasignar(idCita, idVetB), idCita, /cambiar el profesional/);
    await anular(f.id_formula);
    await reasignar(idCita, idVetB).expect(200);
  });

  it('ni el cliente ni la administración la reprograman; tras anularla, sí', async () => {
    const { idCita, f } = await conFormulaAFuturo();
    await rechazado(reprogramar(idCita, dueno.token), idCita, /no se puede reprogramar/);
    await rechazado(reprogramar(idCita, admin), idCita, /no se puede reprogramar/);
    await anular(f.id_formula);
    await reprogramar(idCita, dueno.token).expect(200);
  });

  it('con quien la emitió desactivado, la administración la anula y después reasigna, reprograma y cancela', async () => {
    const otro = await profesional('Médico veterinario', { tarjeta_profesional: 'TP-557' });
    await api('post', '/formulas/mi-firma', otro.token).send({ imagen: png() }).expect(200);
    const visitas = [];
    for (let i = 0; i < 3; i += 1) {
      const idCita = await cita(await mascotaNueva(), { personal: otro.id });
      const r = await emitir(idCita, receta(), otro.token);
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      await aFuturo(idCita);
      visitas.push({ idCita, f: r.body });
    }
    await api('patch', `/personal/${otro.id}`, admin).send({ estado: 'Inactivo' }).expect(200);
    const acciones = [
      [(id) => reasignar(id, idVetB), /cambiar el profesional/],
      [(id) => reprogramar(id, admin), /no se puede reprogramar/],
      [(id) => api('patch', `/citas/${id}/estado`, admin).send({ estado: 'Cancelada', nota: 'Prueba' }), /cancelada/],
    ];
    for (const [i, [accion, que]] of acciones.entries()) {
      const { idCita, f } = visitas[i];
      await rechazado(accion(idCita), idCita, que, /administración, porque quien la emitió está desactivado/);
      await anular(f.id_formula, admin);
      const r = await accion(idCita);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
    }
  });

  it('«No puedo atenderla» se recibe y el veterinario tiene a mano la fórmula que debe anular', async () => {
    const { idMascota, idCita, f } = await conFormulaAFuturo();
    await api('post', `/citas/${idCita}/no-puedo`, carlos).send({ motivo: 'Se me cruzó una urgencia' }).expect(200);
    const suya = (await api('get', `/mascotas/${idMascota}/formulas`, carlos)).body.find((x) => x.id_cita === idCita);
    expect(suya).toMatchObject({ id_formula: f.id_formula, estado: 'Vigente', puede_anular: true });
    await rechazado(reasignar(idCita, idVetB), idCita, /cambiar el profesional/);
    await anular(f.id_formula);
    await reasignar(idCita, idVetB).expect(200);
  });

  it('emitir y reasignar a la vez nunca deja la visita en otro profesional con fórmula vigente', async () => {
    for (let i = 0; i < 3; i += 1) {
      // Visita de hoy que aún no empieza: se puede formular y también reasignar.
      const idCita = await cita(await mascotaNueva(), { esHoy: false });
      await query(`UPDATE cita SET fecha = $2, hora_inicio = '23:59', hora_fin = '23:59:59' WHERE id_cita = $1`, [idCita, hoy()]);
      const [e, r] = await Promise.all([emitir(idCita), reasignar(idCita, idVetB)]);
      const vigente = (await query('SELECT 1 FROM formula WHERE id_cita = $1 AND anulada_en IS NULL', [idCita])).rowCount > 0;
      if (vigente) {
        expect([e.status, r.status]).toEqual([201, 409]);
        expect((await filaDe(idCita)).id_personal).toBe(idCarlos);
      } else {
        expect([e.status, r.status]).toEqual([404, 200]);
      }
      // Libera el horario para la siguiente vuelta.
      await query(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [idCita]);
    }
  });
});

describe('Peso de la visita', () => {
  beforeAll(async () => { await api('post', '/formulas/mi-firma', carlos).send({ imagen: png() }).expect(200); });
  const contexto = async (idCita) => (await api('get', `/citas/${idCita}/atencion`, carlos)).body;
  const pesos = async (idMascota, idCita) => ({
    ficha: Number((await query('SELECT peso_kg FROM mascota WHERE id_mascota = $1', [idMascota])).rows[0].peso_kg),
    visita: (await query('SELECT peso_kg::float AS kg FROM tratamiento WHERE id_cita = $1', [idCita])).rows.map((r) => r.kg),
    historial: (await api('get', `/mascotas/${idMascota}/historial`, dueno.token)).body.pesos.map((p) => p.peso_kg),
  });
  async function pesada(kg) {
    const idMascota = await mascotaNueva();
    const idCita = await cita(idMascota, { estado: 'Realizada' });
    await api('post', `/citas/${idCita}/tratamiento`, carlos)
      .send({ tipo_tratamiento: 'Consulta', descripcion: 'Valoración.', ...(kg ? { peso_kg: kg } : {}) }).expect(201);
    return { idMascota, idCita };
  }

  it('la atención trae el peso registrado en esa visita, no el último de la ficha', async () => {
    const { idMascota, idCita } = await pesada(8.4);
    await query('UPDATE mascota SET peso_kg = 9.9 WHERE id_mascota = $1', [idMascota]);
    expect((await contexto(idCita)).peso_visita_kg).toBe(8.4);
    expect((await contexto(await cita(await mascotaNueva()))).peso_visita_kg).toBeNull();
  });

  it('si al formular cambia, la ficha, el historial y el PDF quedan con el mismo valor', async () => {
    const { idMascota, idCita } = await pesada(8.4);
    const f = (await emitir(idCita, receta({ peso_kg: 8.6 }))).body;
    expect(await pesos(idMascota, idCita)).toEqual({ ficha: 8.6, visita: [8.6], historial: [8.6] });
    expect(await textoPdf((await pdf(f.id_formula, dueno.token)).body)).toContain('8,6 kg');
  });

  it('una visita registrada sin peso lo recibe al formular', async () => {
    const { idMascota, idCita } = await pesada(null);
    await emitir(idCita, receta({ peso_kg: 7.2 })).expect(201);
    expect(await pesos(idMascota, idCita)).toEqual({ ficha: 7.2, visita: [7.2], historial: [7.2] });
  });

  it('sin cambiarlo, no pisa un peso más reciente de la ficha', async () => {
    const { idMascota, idCita } = await pesada(8.4);
    await query('UPDATE mascota SET peso_kg = 9.9 WHERE id_mascota = $1', [idMascota]);
    await emitir(idCita, receta({ peso_kg: 8.4 })).expect(201);
    expect(await pesos(idMascota, idCita)).toEqual({ ficha: 9.9, visita: [8.4], historial: [8.4] });
  });
});
