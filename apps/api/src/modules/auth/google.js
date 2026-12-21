// Verificación del ID token de Google Identity Services.
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { logSecurityEvent } from '../../utils/logger.js';

const EMISORES = new Set(['accounts.google.com', 'https://accounts.google.com']);

let cliente;

/**
 * Devuelve los datos confiables del token: firma, audiencia, emisor, vigencia y correo
 * verificado. `autoritativo` indica que Google administra ese buzón (Gmail o Workspace);
 * solo entonces se vincula con una cuenta que ya existe.
 */
export async function verificarCredencial(credential) {
  if (!env.googleClientId) {
    throw new AppError('GOOGLE_NO_CONFIGURADO', 503, 'El inicio de sesión con Google no está disponible en este momento');
  }
  cliente ??= new OAuth2Client();
  let p;
  try {
    const ticket = await cliente.verifyIdToken({ idToken: credential, audience: env.googleClientId });
    p = ticket.getPayload();
  } catch (err) {
    logSecurityEvent('google_token_invalido', { error: err.message?.slice(0, 80) });
    p = null;
  }
  if (!p || !EMISORES.has(p.iss) || p.aud !== env.googleClientId || p.email_verified !== true || !p.sub || !p.email) {
    throw new AppError('GOOGLE_TOKEN_INVALIDO', 401, 'No pudimos validar tu cuenta de Google. Inténtalo de nuevo.');
  }
  const correo = p.email.toLowerCase();
  const nombres = (p.given_name ?? p.name ?? '').slice(0, 60);
  return {
    sub: p.sub,
    correo,
    nombres,
    apellidos: (p.family_name ?? '').slice(0, 60),
    autoritativo: correo.endsWith('@gmail.com') || Boolean(p.hd),
  };
}
