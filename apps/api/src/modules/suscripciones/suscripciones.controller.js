import * as service from './suscripciones.service.js';

export async function listar(req, res, next) {
  try {
    res.json(await service.listarDeUsuario(req.user.id));
  } catch (err) { next(err); }
}
