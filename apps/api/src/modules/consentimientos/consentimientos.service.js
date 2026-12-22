import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { VERSIONES, TIPOS, OBLIGATORIOS } from './versiones.js';

/** Último evento de cada tipo para el usuario. */
async function ultimos(idUsuario) {
  const r = await query(
    `SELECT DISTINCT ON (tipo) tipo, version, aceptado, fecha
       FROM consentimiento WHERE id_usuario = $1
      ORDER BY tipo, id_consentimiento DESC`,
    [idUsuario],
  );
  return new Map(r.rows.map((f) => [f.tipo, f]));
}

const vigente = (f, tipo) => !!f && f.aceptado && f.version === VERSIONES[tipo];

/** Estado de los tres consentimientos y cuáles obligatorios faltan (cuenta nueva versión o sin aceptar). */
export async function estado(idUsuario) {
  const u = await ultimos(idUsuario);
  const consentimientos = TIPOS.map((tipo) => {
    const f = u.get(tipo);
    return {
      tipo,
      version_vigente: VERSIONES[tipo],
      aceptado: !!f?.aceptado,
      version_aceptada: f?.aceptado ? f.version : null,
      fecha: f?.fecha ?? null,
      vigente: vigente(f, tipo),
    };
  });
  return {
    consentimientos,
    pendientes: OBLIGATORIOS.filter((t) => !vigente(u.get(t), t)),
  };
}

/** Registra la aceptación de los tipos dados en la versión vigente (siempre agrega filas). */
export async function otorgar(idUsuario, tipos, origen, ejecutar = query) {
  const unicos = [...new Set(tipos)];
  for (const tipo of unicos) {
    await ejecutar(
      `INSERT INTO consentimiento (id_usuario, tipo, version, aceptado, origen)
       VALUES ($1,$2,$3,TRUE,$4)`,
      [idUsuario, tipo, VERSIONES[tipo], origen],
    );
  }
}

export async function retirar(idUsuario, tipo) {
  await query(
    `INSERT INTO consentimiento (id_usuario, tipo, version, aceptado, origen)
     VALUES ($1,$2,$3,FALSE,'perfil')`,
    [idUsuario, tipo, VERSIONES[tipo]],
  );
}

/** Exige el consentimiento vigente o responde 403 con un código estable que la app entiende. */
export async function exigir(idUsuario, tipo, mensaje) {
  const f = (await ultimos(idUsuario)).get(tipo);
  if (!vigente(f, tipo)) throw new AppError('CONSENTIMIENTO_REQUERIDO', 403, mensaje, [{ campo: tipo, mensaje }]);
}

/** Historial completo (para «Descargar mis datos»). */
export async function historial(idUsuario) {
  const r = await query(
    `SELECT tipo, version, aceptado, origen, fecha FROM consentimiento
      WHERE id_usuario = $1 ORDER BY id_consentimiento`,
    [idUsuario],
  );
  return r.rows;
}
