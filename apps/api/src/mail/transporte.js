// Envío de correo. SMTP (nodemailer) si está configurado; en desarrollo sin SMTP, el
// mensaje se escribe en apps/api/.mail-outbox/; en pruebas solo se guarda en memoria.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logSecurityEvent } from '../utils/logger.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.mail-outbox');

/** Correos "enviados" durante las pruebas (NODE_ENV=test nunca sale a la red). */
export const enviadosEnPruebas = [];

let smtp;
function transporte() {
  const { host, port, secure, user, pass } = env.smtp;
  smtp ??= nodemailer.createTransport({
    host,
    port,
    secure,
    // En producción nunca se degrada a texto plano: sin STARTTLS el envío falla (en local, Mailpit no lo ofrece).
    requireTLS: env.isProd && !secure,
    auth: user ? { user, pass } : undefined,
    // Serverless: se espera el envío antes de responder, así que no puede colgarse.
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
  return smtp;
}

/** En producción hacen falta SMTP y APP_URL; fuera siempre hay dónde dejar el correo. */
export function correoDisponible() {
  return !env.isProd || Boolean(env.smtp.host && env.appUrl);
}

/** «Nombre» <correo> del buzón de soporte, o '' si no está configurado. */
export function direccionSoporte() {
  const { correo, nombre } = env.soporte;
  return correo ? `"${nombre.replace(/["\\]/g, '')}" <${correo}>` : '';
}

/**
 * Envía un correo ya compuesto. Nunca lanza: el fallo se registra y se devuelve false,
 * para no romper el flujo ni revelar por el error si una cuenta existe.
 * `replyTo` opcional; sin él se usa el buzón de soporte (si está configurado).
 */
export async function enviarCorreo(para, { asunto, html, texto, replyTo }) {
  const mensaje = { from: env.mailFrom, to: para, subject: asunto, html, text: texto };
  // «Responder a»: el indicado (p. ej. el cliente, en los avisos de soporte) o, por defecto, el buzón de soporte.
  const responder = replyTo ?? direccionSoporte();
  if (responder) mensaje.replyTo = responder;
  try {
    if (env.nodeEnv === 'test') {
      enviadosEnPruebas.push(mensaje);
    } else if (env.smtp.host) {
      await transporte().sendMail(mensaje);
    } else if (!env.isProd) {
      await mkdir(carpeta, { recursive: true });
      const base = path.join(carpeta, `${new Date().toISOString().replace(/[:.]/g, '-')}_${para.replace(/[^\w.@-]/g, '_')}`);
      await writeFile(`${base}.html`, html, 'utf8');
      await writeFile(`${base}.txt`, `Para: ${para}\nAsunto: ${asunto}\n\n${texto}`, 'utf8');
      console.log(`[correo] sin SMTP: guardado en ${base}.html`);
    } else {
      throw new Error('SMTP no configurado');
    }
    return true;
  } catch (err) {
    logSecurityEvent('correo_fallido', { asunto, error: err.code ?? err.message });
    return false;
  }
}
