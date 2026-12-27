import { verifyToken } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';
import { estadoDeSesion } from '../utils/sesiones.js';

/**
 * Exige un JWT válido y vigente. Carga req.user = { id, rol } con el rol de la BASE DE DATOS
 * (no el del token): un cambio de rol se nota en cuanto vence la caché (ver utils/sesiones.js).
 * Rechaza (401 SESION_REVOCADA) los tokens de una versión anterior —cambio o restablecimiento
 * de contraseña, desactivación— y a los usuarios inactivos.
 */
export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError('NO_AUTENTICADO', 401, 'Token de acceso ausente'));
  }
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    return next(new AppError('NO_AUTENTICADO', 401, 'Token inválido o expirado'));
  }
  try {
    const estado = await estadoDeSesion(payload.sub);
    if (!estado || estado.estado !== 'Activo' || (payload.sv ?? 0) !== estado.sesion_version) {
      return next(new AppError('SESION_REVOCADA', 401, 'Tu sesión ya no es válida. Inicia sesión de nuevo.'));
    }
    req.user = { id: payload.sub, rol: estado.rol };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Exige que el usuario autenticado tenga uno de los roles dados.
 * Usar siempre después de requireAuth.
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('NO_AUTENTICADO', 401, 'No autenticado'));
    }
    if (!roles.includes(req.user.rol)) {
      return next(new AppError('SIN_PERMISO', 403, 'Rol sin permiso para esta acción'));
    }
    return next();
  };
}
