// Rutas de la fórmula (spec features/14-formula-medica.md). El rol se filtra aquí; quién lee o anula cada una, en el service.
//   /formulas/mi-firma · /formulas/:id · /formulas/:id/pdf · /formulas/:id/anular
//   /citas/:id/atencion · /citas/:id/formula(/vista-previa)   (se montan en citas.routes.js)
//   /mascotas/:id/formulas                                    (se monta en mascotas.routes.js)
import { Router } from 'express';
import * as service from './formulas.service.js';
import { anularSchema, emitirSchema, firmaSchema, vistaPreviaSchema } from './formulas.solicitud.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { idParamSchema } from '../citas/citas.schema.js';

const manejar = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (err) { next(err); }
};
const enviarPdf = (res, pdf, nombre) => res
  .set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store' })
  .send(pdf);

const id = validate(idParamSchema, 'params');
const vet = requireRole('Personal');
const lector = requireRole('Cliente', 'Personal', 'Administrador');

const router = Router();
router.use(requireAuth);
router.get('/mi-firma', vet, manejar(async (req, res) => res.json(await service.miFirma(req.user))));
router.post('/mi-firma', vet, validate(firmaSchema), manejar(async (req, res) => res.json(await service.guardarFirma(req.user, req.body.imagen))));
router.delete('/mi-firma', vet, manejar(async (req, res) => { await service.quitarFirma(req.user); res.status(204).send(); }));
router.get('/:id', lector, id, manejar(async (req, res) => res.set('Cache-Control', 'no-store').json(await service.detalle(req.user, req.params.id))));
router.get('/:id/pdf', lector, id, manejar(async (req, res) => {
  const { pdf, nombre } = await service.descargar(req.user, req.params.id);
  enviarPdf(res, pdf, nombre);
}));
router.post('/:id/anular', requireRole('Personal', 'Administrador'), id, validate(anularSchema),
  manejar(async (req, res) => res.json(await service.anular(req.user, req.params.id, req.body.motivo))));
export default router;

/** Rutas bajo una cita (el router de citas ya exige sesión). */
export function rutasDeCita(citas) {
  citas.get('/:id/atencion', vet, id, manejar(async (req, res) => res.set('Cache-Control', 'no-store').json(await service.contextoAtencion(req.user, req.params.id))));
  citas.post('/:id/formula/vista-previa', vet, id, validate(vistaPreviaSchema), manejar(async (req, res) =>
    enviarPdf(res, await service.vistaPrevia(req.user, req.params.id, req.body), 'borrador-formula.pdf')));
  citas.post('/:id/formula', vet, id, validate(emitirSchema), manejar(async (req, res) => {
    const { nueva, formula } = await service.emitir(req.user, req.params.id, req.body);
    res.status(nueva ? 201 : 200).json(formula);
  }));
}

/** Ruta bajo una mascota (el router de mascotas ya exige sesión). */
export function rutasDeMascota(mascotas) {
  mascotas.get('/:id/formulas', lector, id, manejar(async (req, res) => res.json(await service.listarDeMascota(req.user, req.params.id))));
}
