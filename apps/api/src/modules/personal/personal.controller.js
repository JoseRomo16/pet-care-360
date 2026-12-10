import * as service from './personal.service.js';

export async function listar(_req, res, next) {
  try { res.json(await service.listar()); } catch (e) { next(e); }
}
export async function crear(req, res, next) {
  try { res.status(201).json(await service.crear(req.body)); } catch (e) { next(e); }
}
export async function actualizar(req, res, next) {
  try { res.json(await service.actualizar(req.params.id, req.body)); } catch (e) { next(e); }
}
