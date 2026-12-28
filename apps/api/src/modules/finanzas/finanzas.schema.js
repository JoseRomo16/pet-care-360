import { z } from 'zod';

const fecha = z.string().date();
const entero = (max) => z.coerce.number().int().min(1).max(max);

/** Periodo: `desde` y `hasta` (inclusivos). Sin ellos, el mes en curso hasta hoy. El rango (≤ 366 días) lo valida el servicio. */
export const periodoSchema = z.object({
  desde: fecha.optional(),
  hasta: fecha.optional(),
}).strict();

const filtrosMovimientos = {
  tipo: z.enum(['pago', 'devolucion']).optional(),
  origen: z.enum(['plan', 'cita']).optional(),
  medio_pago: z.enum(['Tarjeta', 'PSE', 'Efectivo', 'Otro']).optional(),
  estado: z.enum(['Aprobado', 'Reembolsado', 'Pendiente', 'Rechazado', 'Procesada']).optional(),
};

export const movimientosSchema = z.object({
  ...periodoSchema.shape,
  ...filtrosMovimientos,
  page: entero(100000).default(1),
  limit: entero(100).default(50),
}).strict();

export const movimientosCsvSchema = z.object({
  ...periodoSchema.shape,
  ...filtrosMovimientos,
}).strict();

export const planesSchema = z.object({
  estado: z.enum(['Vigente', 'Agotado', 'Vencido', 'Cancelada']).optional(),
  id_plan: entero(2147483647).optional(),
  vence_en_dias: z.coerce.number().int().min(0).max(366).optional(),
  page: entero(100000).default(1),
  limit: entero(100).default(50),
}).strict();

// ── Profesionales y pagos registrados ─────────────────────────────────────────────────────────────
export const idPersonalParamSchema = z.object({ id: entero(2147483647) }).strict();

export const detalleProfesionalSchema = z.object({
  ...periodoSchema.shape,
  page: entero(100000).default(1),
  limit: entero(100).default(50),
}).strict();

export const liquidacionesSchema = z.object({
  id_personal: entero(2147483647).optional(),
  page: entero(100000).default(1),
  limit: entero(100).default(50),
}).strict();

const dineroEntero2 = z.number().min(0).max(999999999).refine((v) => Math.round(v * 100) / 100 === v, 'Máximo 2 decimales');
export const crearLiquidacionSchema = z.object({
  id_personal: z.number().int().min(1).max(2147483647),
  desde: fecha,
  hasta: fecha,
  medio_pago: z.enum(['Transferencia', 'Efectivo', 'Otro']),
  nota: z.string().trim().max(500).optional(),
  total_esperado: dineroEntero2,
}).strict();
