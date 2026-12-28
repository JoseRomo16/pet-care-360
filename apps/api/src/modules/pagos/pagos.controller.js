import * as service from './pagos.service.js';
import { referenciaSchema } from './pagos.schema.js';
import { AppError } from '../../utils/AppError.js';

const ref = (req) => {
  const r = referenciaSchema.safeParse(req.params.referencia);
  if (!r.success) throw AppError.noEncontrado('Pago no encontrado');
  return r.data;
};

export const checkout = async (req, res, next) => {
  try { res.status(201).json(await service.crearCheckout(req.user.id, req.body)); } catch (e) { next(e); }
};
export const checkoutCita = async (req, res, next) => {
  try { res.status(201).json(await service.crearCheckoutCita(req.user, req.body)); } catch (e) { next(e); }
};
export const listar = async (req, res, next) => {
  try { res.json(await service.listar(req.user.id)); } catch (e) { next(e); }
};
export const obtener = async (req, res, next) => {
  try {
    const idTx = typeof req.query.id === 'string' && /^[\w-]{1,80}$/.test(req.query.id) ? req.query.id : undefined;
    res.json(await service.obtener(req.user.id, ref(req), idTx));
  } catch (e) { next(e); }
};
export const reanudar = async (req, res, next) => {
  try { res.json(await service.reanudarCheckout(req.user.id, ref(req))); } catch (e) { next(e); }
};
export const simular = async (req, res, next) => {
  try { res.json(await service.simular(req.user.id, ref(req), req.body.resultado)); } catch (e) { next(e); }
};
/** Wompi espera HTTP 200 cuando el evento es válido; con firma inválida responde 401 (error uniforme). */
export const webhookWompi = async (req, res, next) => {
  try {
    const resultado = await service.procesarWebhookWompi(req.body, req.headers);
    res.status(200).json({ recibido: true, resultado });
  } catch (e) { next(e); }
};
