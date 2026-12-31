import * as service from './salud.service.js';

const responder = (estado, fn) => async (req, res, next) => {
  try { res.status(estado).json(await fn(req)); } catch (err) { next(err); }
};

export const listar = responder(200, (req) => service.listar(req.user, req.params.id));
export const verificar = responder(200, (req) => service.verificarVacuna(req.user, req.params.id, req.params.idRegistro, req.body));

// Un controlador por tipo de registro ('vacunas', 'medicamentos' o 'condiciones').
export const crear = (tipo) => responder(201, (req) => service.crear(req.user, req.params.id, tipo, req.body));
export const corregir = (tipo) => responder(200, (req) => service.corregir(req.user, req.params.id, tipo, req.params.idRegistro, req.body));
export const retirar = (tipo) => async (req, res, next) => {
  try {
    await service.retirar(req.user, req.params.id, tipo, req.params.idRegistro);
    res.status(204).send();
  } catch (err) { next(err); }
};
