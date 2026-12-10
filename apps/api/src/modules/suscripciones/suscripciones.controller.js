import * as service from './suscripciones.service.js';

export async function contratar(req, res, next) {
  try {
    const result = await service.contratar(req.user.id, req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
}

export async function listar(req, res, next) {
  try {
    res.json(await service.listarDeUsuario(req.user.id));
  } catch (err) { next(err); }
}
