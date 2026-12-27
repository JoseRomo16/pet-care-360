import * as service from './personal.service.js';
import { getById } from '../auth/auth.service.js';

// Nombre de quien invita (va en el correo al profesional).
const adminDe = (req) => getById(req.user.id).catch(() => undefined);

export async function listar(_req, res, next) {
  try { res.json(await service.listar()); } catch (e) { next(e); }
}
export async function crear(req, res, next) {
  try { res.status(201).json(await service.crear(req.body, await adminDe(req))); } catch (e) { next(e); }
}
export async function actualizar(req, res, next) {
  try { res.json(await service.actualizar(req.params.id, req.body)); } catch (e) { next(e); }
}
export async function reenviarActivacion(req, res, next) {
  try { res.json(await service.reenviarActivacion(req.params.id, await adminDe(req))); } catch (e) { next(e); }
}
export async function enviarRestablecimiento(req, res, next) {
  try { res.json(await service.enviarRestablecimiento(req.params.id)); } catch (e) { next(e); }
}
export async function calificaciones(_req, res, next) {
  try { res.json(await service.calificaciones()); } catch (e) { next(e); }
}
