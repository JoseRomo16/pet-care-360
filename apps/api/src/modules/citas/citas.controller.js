import * as service from './citas.service.js';

export async function programar(req, res, next) {
  try { res.status(201).json(await service.programar(req.user.id, req.body)); }
  catch (e) { next(e); }
}

export async function listar(req, res, next) {
  try { res.json(await service.listar(req.user, req.query)); }
  catch (e) { next(e); }
}

export async function obtener(req, res, next) {
  try { res.json(await service.obtener(req.user, req.params.id)); }
  catch (e) { next(e); }
}

export async function cambiarEstado(req, res, next) {
  try { res.json(await service.cambiarEstado(req.user, req.params.id, req.body.estado)); }
  catch (e) { next(e); }
}

export async function reprogramar(req, res, next) {
  try { res.json(await service.reprogramar(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function enCamino(req, res, next) {
  try { res.json(await service.enCamino(req.user, req.params.id, req.body.minutos)); }
  catch (e) { next(e); }
}

export async function registrarTratamiento(req, res, next) {
  try { res.status(201).json(await service.registrarTratamiento(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function calificar(req, res, next) {
  try { res.status(201).json(await service.calificar(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function disponibilidad(req, res, next) {
  try { res.json(await service.disponibilidad(req.query)); }
  catch (e) { next(e); }
}
