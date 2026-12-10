import { verifyToken } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';

/**
 * Exige un JWT válido. Carga req.user = { id, rol }.
 */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError('NO_AUTENTICADO', 401, 'Token de acceso ausente'));
  }
  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, rol: payload.rol };
    return next();
  } catch {
    return next(new AppError('NO_AUTENTICADO', 401, 'Token inválido o expirado'));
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
