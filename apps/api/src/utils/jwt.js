import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/** Firma un token con el usuario como sujeto, su rol y la versión de sesión (`sv`) vigente. */
export function signToken(usuario) {
  return jwt.sign(
    { sub: usuario.id_usuario, rol: usuario.rol, sv: usuario.sesion_version ?? 0 },
    env.jwtSecret,
    { expiresIn: env.jwtExpires },
  );
}

/** Verifica y decodifica; lanza si es inválido o expiró. */
export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}
