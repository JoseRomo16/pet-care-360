import * as service from './auth.service.js';

export async function register(req, res, next) {
  try {
    const result = await service.register(req.body);
    res.status(201).json(result);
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
    const { tokenDev } = await service.solicitarReset(req.body.correo);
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
