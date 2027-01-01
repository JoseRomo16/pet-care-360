import { query, withTransaction } from '../../config/db.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { AppError } from '../../utils/AppError.js';
import { logSecurityEvent } from '../../utils/logger.js';
import { MAX_FOTO_BYTES } from './perfil.schema.js';
import { signToken } from '../../utils/jwt.js';
import { invalidarSesion } from '../../utils/sesiones.js';
import { paraMisDatos as saludParaMisDatos } from '../salud/salud.service.js';
import { paraMisDatos as formulasParaMisDatos } from '../formulas/formulas.service.js';

// Preferencias que aplican a cada rol. El Administrador no tiene ninguna.
const PREFERENCIAS_POR_ROL = {
  Cliente: ['correo_recordatorio_cita', 'correo_control_salud', 'medio_pago_preferido'],
  Personal: ['correo_agenda'],
  Administrador: [],
};
const POR_DEFECTO = {
  correo_recordatorio_cita: true,
  correo_control_salud: true,
  correo_agenda: true,
  medio_pago_preferido: null,
};

/** Tipo real según los primeros bytes (JPEG o WebP); null si no es ninguno. */
export function tipoDeImagen(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const aDataUrl = (f) => `data:${f.mime};base64,${f.datos.toString('base64')}`;

export async function getFoto(id) {
  const r = await query('SELECT mime, datos FROM usuario_foto WHERE id_usuario = $1', [id]);
  return { foto: r.rows[0] ? aDataUrl(r.rows[0]) : null };
}

export async function guardarFoto(id, base64) {
  const datos = Buffer.from(base64, 'base64');
  if (datos.length > MAX_FOTO_BYTES) {
    throw AppError.negocio('FOTO_MUY_GRANDE', 'La foto supera el tamaño permitido (60 KB)');
  }
  const mime = tipoDeImagen(datos);
  if (!mime) throw AppError.negocio('FOTO_NO_VALIDA', 'El archivo no es una imagen JPEG o WebP');
  await query(
    `INSERT INTO usuario_foto (id_usuario, mime, datos) VALUES ($1, $2, $3)
     ON CONFLICT (id_usuario) DO UPDATE SET mime = $2, datos = $3, actualizada_en = now()`,
    [id, mime, datos],
  );
  return { foto: aDataUrl({ mime, datos }) };
}

export async function quitarFoto(id) {
  await query('DELETE FROM usuario_foto WHERE id_usuario = $1', [id]);
}

async function preferenciasDe(id, rol) {
  const r = await query('SELECT * FROM usuario_preferencias WHERE id_usuario = $1', [id]);
  const fila = r.rows[0] ?? POR_DEFECTO;
  return Object.fromEntries((PREFERENCIAS_POR_ROL[rol] ?? []).map((c) => [c, fila[c]]));
}

async function cuenta(id) {
  const r = await query('SELECT rol, google_sub FROM usuario WHERE id_usuario = $1', [id]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return r.rows[0];
}

/** Ajustes propios: preferencias del rol, si hay contraseña y, para el Personal, su ficha. */
export async function resumen(id) {
  const u = await cuenta(id);
  let ficha = null;
  if (u.rol === 'Personal') {
    const r = await query(
      `SELECT p.cargo, p.tarjeta_profesional, p.zona_cobertura, p.estado, e.razon_social AS empresa
         FROM personal p LEFT JOIN empresa e ON e.id_empresa = p.id_empresa
        WHERE p.id_usuario = $1`,
      [id],
    );
    ficha = r.rows[0] ?? null;
  }
  return {
    // Las cuentas creadas con Google tienen una contraseña inutilizable (ver módulo auth):
    // la web les ofrece crearla con el enlace de recuperación.
    usa_google: Boolean(u.google_sub),
    preferencias: await preferenciasDe(id, u.rol),
    ficha,
  };
}

export async function guardarPreferencias(id, data) {
  const { rol } = await cuenta(id);
  const campos = Object.keys(data);
  if (campos.some((c) => !PREFERENCIAS_POR_ROL[rol].includes(c))) {
    throw new AppError('SIN_PERMISO', 403, 'Esa preferencia no aplica a tu rol');
  }
  // Los nombres de columna vienen del esquema estricto y de la lista por rol.
  const marcas = campos.map((_, i) => `$${i + 2}`);
  await query(
    `INSERT INTO usuario_preferencias (id_usuario, ${campos.join(', ')}) VALUES ($1, ${marcas.join(', ')})
     ON CONFLICT (id_usuario) DO UPDATE SET ${campos.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}, actualizada_en = now()`,
    [id, ...campos.map((c) => data[c])],
  );
  return preferenciasDe(id, rol);
}

/**
 * Cambia la contraseña; siempre exige la actual. Quien no la tiene (cuenta de Google) la crea
 * demostrando el control del correo (/auth/forgot-password). Los errores usan 422, no 401: la web cierra la sesión ante un 401.
 * Cierra las demás sesiones (sube sesion_version) y devuelve un token nuevo para esta.
 */
export async function cambiarContrasena(id, { actual, nueva }) {
  const fila = await withTransaction(async (client) => {
    const r = await client.query('SELECT contrasena_hash FROM usuario WHERE id_usuario = $1 FOR UPDATE', [id]);
    if (r.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
    if (!(await verifyPassword(actual, r.rows[0].contrasena_hash))) {
      logSecurityEvent('cambio_clave_fallido', { idUsuario: id });
      throw AppError.negocio('CONTRASENA_INCORRECTA', 'La contraseña actual no es correcta');
    }
    if (actual === nueva) {
      throw AppError.negocio('CONTRASENA_REPETIDA', 'La nueva contraseña debe ser distinta de la actual');
    }
    const u = await client.query(
      `UPDATE usuario SET contrasena_hash = $1, sesion_version = sesion_version + 1
        WHERE id_usuario = $2 RETURNING id_usuario, rol, sesion_version`,
      [await hashPassword(nueva), id]);
    await client.query('UPDATE password_reset SET usado = TRUE WHERE id_usuario = $1 AND usado = FALSE', [id]);
    return u.rows[0];
  });
  invalidarSesion(id);
  logSecurityEvent('cambio_clave', { idUsuario: id });
  return { token: signToken(fila) };
}

/** Copia de los datos propios (derecho de consulta, Ley 1581 de 2012). Nunca incluye hashes. */
export async function misDatos(id) {
  const filas = async (sql) => (await query(sql, [id])).rows;
  const [usuario] = await filas(
    `SELECT tipo_documento, numero_documento, nombres, apellidos, correo, telefono, direccion, ciudad,
            rol, autoriza_datos, fecha_registro, estado FROM usuario WHERE id_usuario = $1`,
  );
  if (!usuario) throw AppError.noEncontrado('Usuario no encontrado');
  const propias = 'JOIN mascota m ON m.id_mascota = x.id_mascota WHERE m.id_usuario = $1';
  return {
    generado_en: new Date().toISOString(),
    usuario,
    preferencias: await preferenciasDe(id, usuario.rol),
    mascotas: await filas('SELECT * FROM mascota WHERE id_usuario = $1 ORDER BY id_mascota'),
    citas: await filas(
      `SELECT x.id_cita, x.id_mascota, s.nombre AS servicio, to_char(x.fecha, 'YYYY-MM-DD') AS fecha,
              x.hora_inicio, x.hora_fin, x.direccion_atencion, x.estado, x.observaciones
         FROM cita x JOIN servicio s ON s.id_servicio = x.id_servicio ${propias} ORDER BY x.id_cita`,
    ),
    tratamientos: await filas(
      `SELECT t.* FROM tratamiento t JOIN cita x ON x.id_cita = t.id_cita ${propias} ORDER BY t.id_tratamiento`,
    ),
    ...await saludParaMisDatos(id), // vacunas, medicamentos y condiciones informados (también los retirados)
    ...await formulasParaMisDatos(id), // fórmulas (sin la imagen de la firma) y exámenes solicitados
    suscripciones: await filas(`SELECT x.* FROM suscripcion x ${propias} ORDER BY x.id_suscripcion`),
    pagos: await filas(
      `SELECT g.* FROM pago g
        WHERE g.id_suscripcion IN (SELECT x.id_suscripcion FROM suscripcion x ${propias})
           OR g.id_cita IN (SELECT x.id_cita FROM cita x ${propias})
        ORDER BY g.id_pago`,
    ),
    calificaciones: await filas('SELECT * FROM calificacion WHERE id_usuario = $1 ORDER BY id_calificacion'),
    consentimientos: await filas(
      'SELECT tipo, version, aceptado, origen, fecha FROM consentimiento WHERE id_usuario = $1 ORDER BY id_consentimiento'),
  };
}
