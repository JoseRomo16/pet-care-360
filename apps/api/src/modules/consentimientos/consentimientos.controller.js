import * as service from './consentimientos.service.js';

export async function estado(req, res, next) {
  try { res.json(await service.estado(req.user.id)); } catch (err) { next(err); }
}

export async function otorgar(req, res, next) {
  try {
    await service.otorgar(req.user.id, req.body.tipos, req.body.origen);
    res.status(201).json(await service.estado(req.user.id));
  } catch (err) { next(err); }
}

export async function retirar(req, res, next) {
  try {
    await service.retirar(req.user.id, req.params.tipo);
    res.json(await service.estado(req.user.id));
  } catch (err) { next(err); }
}
