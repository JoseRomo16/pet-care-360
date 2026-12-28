// Correos de soporte: el aviso al equipo cuando un cliente pide ayuda y la respuesta al cliente.
import { env } from '../config/env.js';
import { enviarCorreo, direccionSoporte } from './transporte.js';

/** Los encabezados de correo no admiten saltos de línea: se limpian los datos del cliente. */
const linea = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();

/**
 * Aviso al buzón de soporte. «Responder a» es el cliente: contestar desde Gmail le escribe a él.
 * Devuelve false si no hay buzón de soporte configurado o si el envío falla.
 */
export async function avisarASoporte({ asunto, html, texto, clienteCorreo, clienteNombre }) {
  if (!env.soporte.correo) return false;
  return enviarCorreo(env.soporte.correo, { asunto: linea(asunto), html, texto, replyTo: direccionCliente(clienteCorreo, clienteNombre) });
}

/** «Nombre» <correo> del cliente para el «responder a» de un aviso a soporte (sin saltos de línea ni comillas sueltas). */
export function direccionCliente(clienteCorreo, clienteNombre) {
  return clienteNombre
    ? `"${linea(clienteNombre).replace(/["\\]/g, '')}" <${linea(clienteCorreo)}>`
    : linea(clienteCorreo);
}

/** Respuesta al cliente: «responder a» es el buzón de soporte, para que su contestación llegue ahí. */
export function responderACliente(clienteCorreo, { asunto, html, texto }) {
  return enviarCorreo(clienteCorreo, { asunto: linea(asunto), html, texto, replyTo: direccionSoporte() || undefined });
}
