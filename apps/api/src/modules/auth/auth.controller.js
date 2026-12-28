import * as service from './auth.service.js';
import { env } from '../../config/env.js';

// El envío de correo se espera antes de responder (serverless). Sin un mínimo, la demora
// delataría qué correos tienen cuenta.
const MINIMO_MS = env.isProd ? 2500 : 0;
async function conDuracionMinima(promesa) {
  const [resultado] = await Promise.all([promesa, new Promise((r) => setTimeout(r, MINIMO_MS))]);
  return resultado;
}

export async function register(req, res, next) {
  try {
    const { usuario, correoEnviado, tokenDev } = await service.register(req.body);
    const body = {
      usuario,
      requiere_activacion: true,
      correo_enviado: correoEnviado,
      mensaje: 'Te enviamos un correo para activar tu cuenta.',
    };
    if (tokenDev) body.token_dev = tokenDev; // solo fuera de producción, para pruebas
    res.status(201).json(body);
  } catch (err) { next(err); }
}

export async function activar(req, res, next) {
  try {
    const { correo } = await service.activar(req.body.token, req.body.contrasena);
    res.status(200).json({ mensaje: 'Cuenta activada. Ya puedes iniciar sesión.', correo });
  } catch (err) { next(err); }
}

export async function reenviarActivacion(req, res, next) {
  try {
    const { tokenDev } = await conDuracionMinima(service.reenviarActivacion(req.body.correo));
    // Respuesta uniforme: no revela si el correo existe ni si ya está activado.
    const body = { mensaje: 'Si hay una cuenta pendiente de activar con ese correo, te enviaremos un enlace nuevo.' };
    if (tokenDev) body.token_dev = tokenDev;
    res.status(200).json(body);
  } catch (err) { next(err); }
}

export async function google(req, res, next) {
  try {
    res.status(200).json(await service.entrarConGoogle(req.body.credential));
  } catch (err) { next(err); }
}

export async function googleRegistro(req, res, next) {
  try {
    res.status(201).json(await service.registrarConGoogle(req.body));
  } catch (err) { next(err); }
}

export async function login(req, res, next) {
  try {
    const result = await service.login(req.body);
    res.status(200).json(result);
  } catch (err) { next(err); }
}

export async function me(req, res, next) {
  try {
    const usuario = await service.getById(req.user.id);
    res.status(200).json(usuario);
  } catch (err) { next(err); }
}

export async function forgotPassword(req, res, next) {
  try {
    const { tokenDev } = await conDuracionMinima(service.solicitarReset(req.body.correo));
    // Respuesta uniforme: no revela si el correo existe.
    const body = { mensaje: 'Si el correo está registrado, se enviará un enlace de recuperación.' };
    if (tokenDev) body.token_dev = tokenDev; // solo fuera de producción, para pruebas
    res.status(200).json(body);
  } catch (err) { next(err); }
}

export async function resetPassword(req, res, next) {
  try {
    await service.restablecer(req.body.token, req.body.contrasena);
    res.status(200).json({ mensaje: 'Contraseña actualizada correctamente' });
  } catch (err) { next(err); }
}

export async function actualizarPerfil(req, res, next) {
  try {
    res.status(200).json(await service.actualizarPerfil(req.user.id, req.body));
  } catch (err) { next(err); }
}
