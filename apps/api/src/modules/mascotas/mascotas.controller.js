import * as service from './mascotas.service.js';

export async function crear(req, res, next) {
  try {
    const mascota = await service.crear(req.user.id, req.body);
    res.status(201).json(mascota);
  } catch (err) { next(err); }
}

export async function listar(req, res, next) {
  try {
    const mascotas = await service.listarDeUsuario(req.user.id);
    res.status(200).json(mascotas);
  } catch (err) { next(err); }
}

export async function obtener(req, res, next) {
  try {
    const mascota = await service.obtenerPropia(req.user.id, req.params.id);
    res.status(200).json(mascota);
  } catch (err) { next(err); }
}

export async function actualizar(req, res, next) {
  try {
    const mascota = await service.actualizar(req.user.id, req.params.id, req.body);
    res.status(200).json(mascota);
  } catch (err) { next(err); }
}

export async function darDeBaja(req, res, next) {
  try {
    await service.darDeBaja(req.user.id, req.params.id);
    res.status(204).send();
  } catch (err) { next(err); }
}

export async function vacunasPendientes(req, res, next) {
  try {
    res.status(200).json(await service.vacunasPendientes(req.user.id));
  } catch (err) { next(err); }
}

export async function historial(req, res, next) {
  try {
    res.status(200).json(await service.historial(req.user, req.params.id));
  } catch (err) { next(err); }
}

export async function buscar(req, res, next) {
  try { res.status(200).json(await service.buscarParaAdmin(req.query.q)); }
  catch (err) { next(err); }
}
