import * as service from './finanzas.service.js';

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
