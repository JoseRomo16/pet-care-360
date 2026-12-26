import * as service from './catalogo.service.js';

// `?todos=true` solo tiene efecto para el Administrador (incluye inactivos; spec 07 §4).
const verTodos = (req) => req.user?.rol === 'Administrador' && req.query.todos === 'true';

// Planes
export async function listarPlanes(req, res, next) {
  try { res.json(await service.listarPlanes({ soloActivos: !verTodos(req) })); } catch (e) { next(e); }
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
export async function listarServicios(req, res, next) {
  try { res.json(await service.listarServicios({ soloActivos: !verTodos(req) })); } catch (e) { next(e); }
}
export async function crearServicio(req, res, next) {
  try { res.status(201).json(await service.crearServicio(req.body)); } catch (e) { next(e); }
}
export async function actualizarServicio(req, res, next) {
  try { res.json(await service.actualizarServicio(req.params.id, req.body)); } catch (e) { next(e); }
}

// Público: sin datos personales, cacheable 5 min por el navegador/CDN.
export async function catalogoPublico(_req, res, next) {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await service.catalogoPublico());
  } catch (e) { next(e); }
}
