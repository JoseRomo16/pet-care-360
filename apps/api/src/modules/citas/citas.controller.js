import * as service from './citas.service.js';
import { historialDelProfesional } from './historial.js';

export async function programar(req, res, next) {
  try { res.status(201).json(await service.programar(req.user, req.body)); }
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
  try { res.json(await service.cambiarEstado(req.user, req.params.id, req.body.estado, { nota: req.body.nota, motivo: req.body.motivo })); }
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

export async function historial(req, res, next) {
  try { res.status(200).json(await historialDelProfesional(req.user, req.query)); }
  catch (e) { next(e); }
}

export async function calificar(req, res, next) {
  try { res.status(201).json(await service.calificar(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function disponibilidad(req, res, next) {
  try { res.json(await service.disponibilidad(req.user, req.query)); }
  catch (e) { next(e); }
}

export function politicas(_req, res) {
  res.json(service.politicas());
}

export async function corregirNoAtendida(req, res, next) {
  try { res.json(await service.corregirNoAtendida(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function extenderPlan(req, res, next) {
  try { res.json(await service.extenderPlan(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function noPuedoAtender(req, res, next) {
  try { res.json(await service.noPuedoAtender(req.user, req.params.id, req.body)); }
  catch (e) { next(e); }
}

export async function retirarAvisoNoPuedo(req, res, next) {
  try { res.json(await service.retirarAvisoNoPuedo(req.user, req.params.id)); }
  catch (e) { next(e); }
}

export async function profesionalesParaCambio(req, res, next) {
  try { res.json(await service.profesionalesParaCambio(req.user, req.params.id)); }
  catch (e) { next(e); }
}

export async function cambiarProfesional(req, res, next) {
  try { res.json(await service.cambiarProfesional(req.user, req.params.id, req.body.id_personal)); }
  catch (e) { next(e); }
}
