import * as service from './catalogo.service.js';

// Planes
export async function listarPlanes(_req, res, next) {
  try { res.json(await service.listarPlanes()); } catch (e) { next(e); }
}
export async function obtenerPlan(req, res, next) {
  try { res.json(await service.obtenerPlan(req.params.id)); } catch (e) { next(e); }
}
export async function crearPlan(req, res, next) {
  try { res.status(201).json(await service.crearPlan(req.body)); } catch (e) { next(e); }
}
export async function actualizarPlan(req, res, next) {
  try { res.json(await service.actualizarPlan(req.params.id, req.body)); } catch (e) { next(e); }
}

// Servicios
export async function listarServicios(_req, res, next) {
  try { res.json(await service.listarServicios()); } catch (e) { next(e); }
}
export async function crearServicio(req, res, next) {
  try { res.status(201).json(await service.crearServicio(req.body)); } catch (e) { next(e); }
}
export async function actualizarServicio(req, res, next) {
  try { res.json(await service.actualizarServicio(req.params.id, req.body)); } catch (e) { next(e); }
}
