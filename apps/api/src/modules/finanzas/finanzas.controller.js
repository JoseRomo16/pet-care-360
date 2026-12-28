import * as service from './finanzas.service.js';
import * as prof from './profesionales.js';

export async function resumen(req, res, next) {
  try { res.json(await service.resumen(req.query)); } catch (e) { next(e); }
}

export async function movimientos(req, res, next) {
  try { res.json(await service.movimientos(req.query)); } catch (e) { next(e); }
}

export async function movimientosCsv(req, res, next) {
  try {
    const { csv, nombre } = await service.movimientosCsv(req.query);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  } catch (e) { next(e); }
}

export async function planes(req, res, next) {
  try { res.json(await service.planesVendidos(req.query)); } catch (e) { next(e); }
}

export async function profesionales(req, res, next) {
  try { res.json(await prof.tablaProfesionales(req.query)); } catch (e) { next(e); }
}

export async function profesional(req, res, next) {
  try { res.json(await prof.detalleProfesional(req.params.id, req.query)); } catch (e) { next(e); }
}

export async function liquidaciones(req, res, next) {
  try { res.json(await prof.listarLiquidaciones(req.query)); } catch (e) { next(e); }
}

export async function crearLiquidacion(req, res, next) {
  try { res.status(201).json(await prof.registrarLiquidacion(req.user, req.body)); } catch (e) { next(e); }
}
