import * as service from './auth.service.js';

export async function register(req, res, next) {
  try {
    const result = await service.register(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
}

export async function login(req, res, next) {
  try {
    const result = await service.login(req.body);
    res.status(200).json(result);
  } catch (err) { next(err); }
}

export async function me(req, res, next) {
  try {
    const usuario = await service.getById(req.user.id);
    res.status(200).json(usuario);
  } catch (err) { next(err); }
}
