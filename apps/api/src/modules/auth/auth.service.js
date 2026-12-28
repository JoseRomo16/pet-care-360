import crypto from 'node:crypto';
import { query, withTransaction } from '../../config/db.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { signToken } from '../../utils/jwt.js';
import { AppError } from '../../utils/AppError.js';
import { logSecurityEvent } from '../../utils/logger.js';
import { env } from '../../config/env.js';
import { correoDisponible, enviarCorreo } from '../../mail/transporte.js';
import * as plantillas from '../../mail/plantillas.js';
import { contrasenaNueva, REGLAS_CONTRASENA } from '../../utils/politicaContrasena.js';
import { invalidarSesion, revocarSesiones } from '../../utils/sesiones.js';
import { verificarCredencial } from './google.js';
import { otorgar as registrarConsentimientos } from '../consentimientos/consentimientos.service.js';
import { exigirContacto } from '../../utils/datosContacto.js';
import { ciudadParaGuardar } from '../citas/cobertura.js';

const RESET_TTL_MIN = 30; // minutos de validez del enlace de recuperación
const ACTIVACION_TTL_H = 24;
const REENVIO_ESPERA_S = 60;
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

// Columnas públicas de USUARIO (nunca contrasena_hash).
const PUBLIC_COLS = `id_usuario, tipo_documento, numero_documento, nombres, apellidos,
  correo, telefono, direccion, ciudad, rol, autoriza_datos, fecha_registro, estado`;

// Para emitir token hace falta además la versión de sesión (no se expone al cliente).
const TOKEN_COLS = `${PUBLIC_COLS}, sesion_version`;

const enlace = (ruta) => `${env.appUrl}${ruta}`;
const tokenDeDesarrollo = (token) => (env.isProd ? null : token);

function exigirConsentimiento(data) {
  if (data.autoriza_datos !== true) {
    throw AppError.negocio('CONSENTIMIENTO_REQUERIDO',
      'Debe autorizar el tratamiento de datos personales (Ley 1581 de 2012)');
  }
  if (data.acepta_terminos !== true) {
    throw AppError.negocio('CONSENTIMIENTO_REQUERIDO',
      'Debe aceptar los Términos y Condiciones y haber leído la Política de Tratamiento de Datos');
  }
}

/** Busca por correo sin distinguir mayúsculas; prefiere la coincidencia exacta. */
async function porCorreo(correo) {
  const r = await query(
    `SELECT ${TOKEN_COLS}, contrasena_hash, contrasena_pendiente, correo_verificado, correo_verificado_en, google_sub
       FROM usuario WHERE lower(correo) = lower($1) ORDER BY (correo = $1) DESC LIMIT 1`,
    [correo],
  );
  return r.rows[0];
}

/** Quita los campos internos de una fila antes de responder. */
function publico(fila) {
  const { contrasena_hash, contrasena_pendiente, sesion_version, correo_verificado, correo_verificado_en, google_sub, ...usuario } = fila;
  return usuario;
}

// Las cuentas de Google no tienen contraseña utilizable (pueden crear una con «recuperar»).
const hashInutilizable = () => hashPassword(crypto.randomBytes(48).toString('base64'));

/**
 * Emite un token de activación nuevo (anula los anteriores) y envía el correo. Si la cuenta la
 * creó el administrador (contrasena_pendiente) el correo es la invitación al profesional, que
 * elige su contraseña al abrir el enlace (`&modo=crear`).
 */
export async function enviarActivacion(usuario, { invitadoPor } = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  await query('UPDATE activacion_cuenta SET usado = TRUE WHERE id_usuario = $1 AND usado = FALSE',
    [usuario.id_usuario]);
  await query(
    `INSERT INTO activacion_cuenta (id_usuario, token_hash, expira_en)
     VALUES ($1, $2, now() + ($3 || ' hours')::interval)`,
    [usuario.id_usuario, sha256(token), ACTIVACION_TTL_H],
  );
  let correo;
  if (usuario.contrasena_pendiente) {
    const cargo = (await query('SELECT cargo FROM personal WHERE id_usuario = $1', [usuario.id_usuario])).rows[0]?.cargo;
    correo = plantillas.activacionProfesional({
      nombres: usuario.nombres, cargo, invitadoPor, url: enlace(`/activar?token=${token}&modo=crear`), horas: ACTIVACION_TTL_H,
    });
  } else {
    correo = plantillas.activacion({ nombres: usuario.nombres, url: enlace(`/activar?token=${token}`), horas: ACTIVACION_TTL_H });
  }
  const enviado = await enviarCorreo(usuario.correo, correo);
  return { token, enviado };
}

const enviarBienvenida = (usuario) => enviarCorreo(usuario.correo,
  plantillas.bienvenida({ nombres: usuario.nombres, url: enlace('/acceso') }));

/**
 * Unicidad con mensaje por campo (B13). El registro público ya delata si un correo o un
 * documento existen (devuelve 409 por cualquiera de los dos y basta variar un solo dato para
 * saber cuál), así que nombrar el campo no amplía lo que se puede averiguar; la protección
 * contra enumeración masiva es el límite de intentos de /auth/register y /auth/google/registro.
 */
export async function exigirUnicos(correo, documento, exceptoId = 0, db = { query }) {
  const r = await db.query(
    `SELECT (lower(correo) = lower($1)) AS por_correo, (numero_documento = $2) AS por_documento
       FROM usuario WHERE (lower(correo) = lower($1) OR numero_documento = $2) AND id_usuario <> $3`,
    [correo, documento, exceptoId],
  );
  if (r.rows.some((f) => f.por_correo)) throw AppError.conflicto('Ya existe una cuenta con ese correo');
  if (r.rows.some((f) => f.por_documento)) throw AppError.conflicto('Ya existe una cuenta con ese documento');
}

/** Celular y documento válidos en su forma guardada (400 con el detalle por campo si no) y ciudad con el nombre oficial. */
function datosNormalizados(data) {
  return { ...data, ...exigirContacto(data), ciudad: ciudadParaGuardar(data.ciudad) };
}

/** Registro con contraseña: la cuenta queda sin activar y no se entrega sesión. */
export async function register(data) {
  exigirConsentimiento(data);
  data = datosNormalizados(data); // celular y documento con el formato oficial; ciudad con el nombre oficial
  if (!correoDisponible()) {
    throw new AppError('CORREO_NO_CONFIGURADO', 503, 'El registro no está disponible en este momento');
  }

  // Unicidad previa (además de la restricción en BD) para un mensaje claro.
  await exigirUnicos(data.correo, data.numero_documento);

  const hash = await hashPassword(data.contrasena);
  const result = await query(
    `INSERT INTO usuario
       (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
        direccion, ciudad, contrasena_hash, rol, autoriza_datos, correo_verificado)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Cliente',$10,FALSE)
     RETURNING ${PUBLIC_COLS}`,
    [data.tipo_documento, data.numero_documento, data.nombres, data.apellidos,
     data.correo, data.telefono, data.direccion, data.ciudad, hash, data.autoriza_datos],
  );
  const usuario = result.rows[0];
  await registrarConsentimientos(usuario.id_usuario, ['terminos', 'datos_personales'], 'registro');
  const { token, enviado } = await enviarActivacion(usuario);
  return { usuario, correoEnviado: enviado, tokenDev: tokenDeDesarrollo(token) };
}

/**
 * Consume el token de activación (un solo uso) y marca el correo como verificado.
 *
 * Dos modos según la cuenta:
 *  - Autorregistro: `contrasena` es la del registro (protección contra pre-secuestro: quien
 *    conoce la clave es quien registró la cuenta).
 *  - Creada por el administrador (`contrasena_pendiente`): no hay clave previa que comprobar; el
 *    dueño del buzón elige su contraseña NUEVA con el enlace. Una cuenta de este tipo solo existe
 *    porque la administración registró ese correo, y el hash guardado es aleatorio e inservible.
 */
export async function activar(token, contrasena) {
  const usuario = await withTransaction(async (client) => {
    const r = await client.query(
      `SELECT id_usuario, usado, expira_en FROM activacion_cuenta WHERE token_hash = $1 FOR UPDATE`,
      [sha256(token)],
    );
    const a = r.rows[0];
    if (!a || a.usado || new Date(a.expira_en) < new Date()) {
      logSecurityEvent('activacion_invalida', { motivo: !a ? 'inexistente' : a.usado ? 'usado' : 'vencido' });
      throw AppError.negocio('TOKEN_INVALIDO', 'El enlace de activación no es válido o ha expirado');
    }
    const c = await client.query(
      'SELECT contrasena_hash, contrasena_pendiente FROM usuario WHERE id_usuario = $1 FOR UPDATE', [a.id_usuario]);
    const cuenta = c.rows[0];
    let nuevoHash = null;
    if (cuenta?.contrasena_pendiente) {
      // La política se comprueba ANTES de consumir el enlace: si falla, puede reintentar.
      const valida = contrasenaNueva.safeParse(contrasena);
      if (!valida.success) {
        throw AppError.validation('La contraseña no cumple los requisitos', [{
          campo: 'contrasena',
          mensaje: REGLAS_CONTRASENA.filter((x) => !x.cumple(contrasena)).map((x) => x.texto).join('; ') || 'Contraseña no válida',
        }]);
      }
      nuevoHash = await hashPassword(contrasena);
    } else if (!cuenta || !(await verifyPassword(contrasena, cuenta.contrasena_hash))) {
      // Pre-secuestro: si no coincide no se activa ni se consume el enlace (el dueño puede reintentar).
      logSecurityEvent('activacion_invalida', { motivo: 'clave_incorrecta', idUsuario: a.id_usuario });
      throw AppError.negocio('TOKEN_INVALIDO', 'El enlace o la contraseña no son correctos');
    }
    await client.query('UPDATE activacion_cuenta SET usado = TRUE WHERE id_usuario = $1', [a.id_usuario]);
    const u = await client.query(
      `UPDATE usuario SET correo_verificado = TRUE, correo_verificado_en = now(),
              contrasena_hash = COALESCE($2, contrasena_hash), contrasena_pendiente = FALSE
        WHERE id_usuario = $1 RETURNING nombres, correo`,
      [a.id_usuario, nuevoHash],
    );
    logSecurityEvent('cuenta_activada', { idUsuario: a.id_usuario, contrasenaElegida: !!nuevoHash });
    return u.rows[0];
  });
  await enviarBienvenida(usuario);
  // El correo permite a la web iniciar sesión con la contraseña que la persona acaba de escribir, por el inicio de sesión de siempre
  // (nada de emitir una sesión desde aquí). No es un dato nuevo: quien tiene el enlace de ese correo ya lo conoce.
  return { correo: usuario.correo };
}

/** Reenvía la activación. No revela si la cuenta existe ni su estado. */
export async function reenviarActivacion(correo) {
  const u = await porCorreo(correo);
  if (!u || u.correo_verificado || u.estado !== 'Activo') return { tokenDev: null };
  // Espera mínima entre correos a una misma cuenta (además del límite por IP).
  const reciente = await query(
    `SELECT 1 FROM activacion_cuenta
      WHERE id_usuario = $1 AND fecha_creacion > now() - ($2 || ' seconds')::interval`,
    [u.id_usuario, env.nodeEnv === 'test' ? 0 : REENVIO_ESPERA_S],
  );
  if (reciente.rowCount > 0) return { tokenDev: null };
  const { token } = await enviarActivacion(u);
  return { tokenDev: tokenDeDesarrollo(token) };
}

export async function login({ correo, contrasena }) {
  const row = await porCorreo(correo);
  // Mismo error para "no existe" y "clave incorrecta": no revelar cuál.
  if (!row) {
    logSecurityEvent('login_fallido', { correo, motivo: 'usuario_inexistente' });
    throw AppError.noAutenticado();
  }

  const ok = await verifyPassword(contrasena, row.contrasena_hash);
  if (!ok) {
    logSecurityEvent('login_fallido', { correo, motivo: 'clave_incorrecta' });
    throw AppError.noAutenticado();
  }
  if (row.estado !== 'Activo') {
    logSecurityEvent('login_fallido', { correo, motivo: 'cuenta_inactiva' });
    throw AppError.noAutenticado('La cuenta está inactiva');
  }
  // Solo se informa tras acertar la clave: no sirve para descubrir cuentas.
  if (!row.correo_verificado) {
    logSecurityEvent('login_fallido', { correo, motivo: 'sin_activar' });
    throw new AppError('CUENTA_NO_ACTIVADA', 403, 'Tu cuenta aún no está activada. Revisa tu correo.');
  }

  const usuario = publico(row);
  return { usuario, token: signToken(row) };
}

/**
 * «Continuar con Google». Si hay cuenta, inicia sesión (vinculándola si es seguro); si no,
 * pide completar los datos antes de crearla.
 */
export async function entrarConGoogle(credential) {
  const g = await verificarCredencial(credential);
  const completar = {
    requiere_registro: true,
    perfil: { correo: g.correo, nombres: g.nombres, apellidos: g.apellidos },
  };

  let fila = (await query(
    `SELECT ${TOKEN_COLS}, correo_verificado, correo_verificado_en, google_sub
       FROM usuario WHERE google_sub = $1`,
    [g.sub],
  )).rows[0];

  let contrasenaAnulada = false;
  if (!fila) {
    fila = await porCorreo(g.correo);
    if (!fila) return completar;
    if (!g.autoritativo || (fila.google_sub && fila.google_sub !== g.sub)) {
      logSecurityEvent('google_vinculo_rechazado', { idUsuario: fila.id_usuario });
      throw AppError.conflicto('Ya existe una cuenta con este correo. Inicia sesión con tu contraseña.');
    }
    if (fila.estado !== 'Activo') throw AppError.noAutenticado('La cuenta está inactiva');
    // Cuenta sin activar: nadie la ha usado y pudo crearla un tercero con este correo.
    // Se completan los datos de nuevo y los anteriores se reemplazan.
    if (!fila.correo_verificado) {
      // Cuenta de profesional/administración pendiente: se activa con el enlace de su correo,
      // no reemplazando sus datos por un alta de cliente.
      if (fila.rol !== 'Cliente') {
        throw AppError.conflicto('Activa tu cuenta con el enlace que enviamos a tu correo.');
      }
      return completar;
    }
    // Cliente cuyo buzón nunca se comprobó: la contraseña pudo ponerla un tercero.
    contrasenaAnulada = fila.rol === 'Cliente' && !fila.correo_verificado_en;
    const hash = contrasenaAnulada ? await hashInutilizable() : null;
    await query(
      `UPDATE usuario SET google_sub = $1, correo_verificado_en = COALESCE(correo_verificado_en, now()),
              contrasena_hash = COALESCE($2, contrasena_hash)
        WHERE id_usuario = $3`,
      [g.sub, hash, fila.id_usuario],
    );
    if (contrasenaAnulada) {
      await query('UPDATE password_reset SET usado = TRUE WHERE id_usuario = $1', [fila.id_usuario]);
      // La contraseña anulada cierra también las sesiones abiertas con ella.
      fila.sesion_version = await revocarSesiones(fila.id_usuario);
    }
    logSecurityEvent('google_vinculado', { idUsuario: fila.id_usuario, contrasenaAnulada });
  }

  if (fila.estado !== 'Activo') throw AppError.noAutenticado('La cuenta está inactiva');
  const usuario = publico(fila);
  return { usuario, token: signToken(fila), ...(contrasenaAnulada && { contrasena_anulada: true }) };
}

/** Segundo paso de un usuario nuevo de Google: crea la cuenta ya activada. */
export async function registrarConGoogle({ credential, ...data }) {
  exigirConsentimiento(data);
  data = datosNormalizados(data);
  const g = await verificarCredencial(credential);

  const existente = await porCorreo(g.correo);
  const reemplazable = existente && !existente.correo_verificado
    && existente.rol === 'Cliente' && existente.estado === 'Activo' && g.autoritativo;
  if (existente && !reemplazable) throw AppError.conflicto('Ya existe una cuenta con ese correo');
  await exigirUnicos(g.correo, data.numero_documento, existente?.id_usuario ?? 0);
  const dupGoogle = await query('SELECT 1 FROM usuario WHERE google_sub = $1 AND id_usuario <> $2',
    [g.sub, existente?.id_usuario ?? 0]);
  if (dupGoogle.rowCount > 0) throw AppError.conflicto('Esa cuenta de Google ya está vinculada a otra cuenta');

  const valores = [data.tipo_documento, data.numero_documento, data.nombres, data.apellidos,
    g.correo, data.telefono, data.direccion, data.ciudad, await hashInutilizable(), g.sub];

  const result = existente
    ? await query(
      `UPDATE usuario SET tipo_documento=$1, numero_documento=$2, nombres=$3, apellidos=$4, correo=$5,
              telefono=$6, direccion=$7, ciudad=$8, contrasena_hash=$9, google_sub=$10,
              autoriza_datos=TRUE, correo_verificado=TRUE, correo_verificado_en=now()
        WHERE id_usuario=$11 AND correo_verificado = FALSE RETURNING ${TOKEN_COLS}`,
      [...valores, existente.id_usuario],
    )
    : await query(
      `INSERT INTO usuario
         (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, direccion,
          ciudad, contrasena_hash, google_sub, rol, autoriza_datos, correo_verificado, correo_verificado_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Cliente',TRUE,TRUE,now())
       RETURNING ${TOKEN_COLS}`,
      valores,
    );
  const fila = result.rows[0];
  const usuario = fila && publico(fila);
  if (!usuario) throw AppError.conflicto('La cuenta cambió mientras completabas tus datos. Inténtalo de nuevo.');
  await registrarConsentimientos(usuario.id_usuario, ['terminos', 'datos_personales'], 'google');
  if (existente) {
    await query('UPDATE activacion_cuenta SET usado = TRUE WHERE id_usuario = $1', [usuario.id_usuario]);
    await query('UPDATE password_reset SET usado = TRUE WHERE id_usuario = $1', [usuario.id_usuario]);
  }
  await enviarBienvenida(usuario);
  return { usuario, token: signToken(fila) };
}

export async function getById(id) {
  const result = await query(`SELECT ${PUBLIC_COLS} FROM usuario WHERE id_usuario = $1`, [id]);
  if (result.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return result.rows[0];
}

/**
 * Solicita recuperación: genera un token de un solo uso, guarda solo su hash y su
 * caducidad, y lo envía por correo. Responde igual exista o no la cuenta. Devuelve el
 * token en claro SOLO fuera de producción, para probar sin buzón.
 */
export async function solicitarReset(correo) {
  const u = await porCorreo(correo);
  if (!u || u.estado !== 'Activo') {
    logSecurityEvent('reset_solicitado', { correo, resultado: 'sin_cuenta' });
    return { tokenDev: null };
  }
  const token = crypto.randomBytes(32).toString('hex'); // 64 hex = secreto en claro
  await query(
    `INSERT INTO password_reset (id_usuario, token_hash, expira_en)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval)`,
    [u.id_usuario, sha256(token), RESET_TTL_MIN],
  );
  logSecurityEvent('reset_solicitado', { idUsuario: u.id_usuario, resultado: 'emitido' });
  await enviarCorreo(u.correo, plantillas.restablecimiento({
    nombres: u.nombres, url: enlace(`/restablecer?token=${token}`), minutos: RESET_TTL_MIN,
  }));
  return { tokenDev: tokenDeDesarrollo(token) };
}

/**
 * Restablece la contraseña a partir de un token válido (no usado, no vencido).
 * El token se consume (usado=true) de forma atómica junto con el cambio de clave.
 */
export async function restablecer(token, nuevaContrasena) {
  const tokenHash = sha256(token);
  const resultado = await withTransaction(async (client) => {
    const r = await client.query(
      `SELECT id_reset, id_usuario, usado, expira_en
         FROM password_reset WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const reset = r.rows[0];
    if (!reset || reset.usado || new Date(reset.expira_en) < new Date()) {
      logSecurityEvent('reset_invalido', { motivo: !reset ? 'inexistente' : reset.usado ? 'usado' : 'vencido' });
      throw AppError.negocio('TOKEN_INVALIDO', 'El enlace de recuperación no es válido o ha expirado');
    }
    const hash = await hashPassword(nuevaContrasena);
    // Recibir el enlace demuestra el control del buzón: activa la cuenta si faltaba.
    const previo = await client.query(
      'SELECT nombres, correo, correo_verificado FROM usuario WHERE id_usuario = $1 FOR UPDATE',
      [reset.id_usuario],
    );
    await client.query(
      `UPDATE usuario SET contrasena_hash = $1, correo_verificado = TRUE, contrasena_pendiente = FALSE,
              correo_verificado_en = COALESCE(correo_verificado_en, now()),
              sesion_version = sesion_version + 1
        WHERE id_usuario = $2`,
      [hash, reset.id_usuario],
    );
    await client.query('UPDATE activacion_cuenta SET usado = TRUE WHERE id_usuario = $1', [reset.id_usuario]);
    await client.query(`UPDATE password_reset SET usado = TRUE WHERE id_reset = $1`, [reset.id_reset]);
    // Invalida cualquier otro token pendiente del mismo usuario.
    await client.query(
      `UPDATE password_reset SET usado = TRUE WHERE id_usuario = $1 AND usado = FALSE`,
      [reset.id_usuario],
    );
    logSecurityEvent('reset_completado', { idUsuario: reset.id_usuario });
    return { idUsuario: reset.id_usuario, activada: previo.rows[0].correo_verificado ? null : previo.rows[0] };
  });
  invalidarSesion(resultado.idUsuario); // las sesiones abiertas con la clave anterior dejan de valer
  if (resultado.activada) await enviarBienvenida(resultado.activada);
}

/** Actualiza los datos de contacto del usuario autenticado. */
export async function actualizarPerfil(id, entrada) {
  // Solo se valida el formato del celular si la persona lo CAMBIA: las cuentas con datos anteriores siguen pudiendo
  // editar su nombre, su dirección o su ciudad sin tocar lo que ya tenían guardado.
  const data = { ...entrada };
  if (data.telefono !== undefined) {
    const actual = await query('SELECT telefono FROM usuario WHERE id_usuario = $1', [id]);
    data.telefono = exigirContacto({ telefono: data.telefono }, actual.rows[0] ?? {}).telefono;
  }
  if (data.ciudad !== undefined) data.ciudad = ciudadParaGuardar(data.ciudad);
  const campos = Object.keys(data);
  const sets = campos.map((c, i) => `${c} = $${i + 1}`);
  const r = await query(
    `UPDATE usuario SET ${sets.join(', ')} WHERE id_usuario = $${campos.length + 1} RETURNING ${PUBLIC_COLS}`,
    [...campos.map((c) => data[c]), id],
  );
  if (r.rowCount === 0) throw AppError.noEncontrado('Usuario no encontrado');
  return r.rows[0];
}
