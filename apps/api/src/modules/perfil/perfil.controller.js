import * as service from './perfil.service.js';

// Todo opera sobre el usuario del token: no hay rutas para leer o cambiar el perfil de otro.
const manejar = (fn, status = 200) => async (req, res, next) => {
  try {
    const body = await fn(req);
    res.set('Cache-Control', 'no-store');
    if (body === undefined) return res.status(204).end();
    return res.status(status).json(body);
  } catch (err) { return next(err); }
};

export const resumen = manejar((req) => service.resumen(req.user.id));
export const getFoto = manejar((req) => service.getFoto(req.user.id));
export const guardarFoto = manejar((req) => service.guardarFoto(req.user.id, req.body.imagen));
export const quitarFoto = manejar((req) => service.quitarFoto(req.user.id));
export const preferencias = manejar((req) => service.guardarPreferencias(req.user.id, req.body));
export const cambiarContrasena = manejar((req) => service.cambiarContrasena(req.user.id, req.body));
export const misDatos = manejar((req) => service.misDatos(req.user.id));
