import type { MedicamentoFormula } from '../../lib/formulas'
import { ApiError } from '../../lib/api'

// Lo que no es pantalla en la atención por pasos: medicamentos de la fórmula (validación y envío). La app ordena lo que escribe
// el profesional: nunca calcula ni sugiere dosis.

export type TipoDuracion = 'dias' | 'hasta_control' | 'indefinida'
export interface Etapa { id: string; dosis: string; frecuencia: string; tipo: TipoDuracion; dias: string }
export interface Medicamento {
  id: string; nombre: string; nombre_comercial: string; concentracion: string; forma: string; via: string
  cantidad: string; unidad: string; inicio: string; indicaciones: string; reemplazo: string; etapas: Etapa[]
}

/** Identificador único, también donde `crypto.randomUUID` no existe (página sin HTTPS). */
export function nuevaClave(): string {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export const etapaVacia = (): Etapa => ({ id: nuevaClave(), dosis: '', frecuencia: '', tipo: 'dias', dias: '' })
export const medicamentoVacio = (): Medicamento => ({
  id: nuevaClave(), nombre: '', nombre_comercial: '', concentracion: '', forma: '', via: '', cantidad: '', unidad: '',
  inicio: '', indicaciones: '', reemplazo: '', etapas: [etapaVacia()],
})

/** Repetir de una fórmula anterior: se copia lo escrito; la fecha de inicio es la de hoy. */
export const desdeAnterior = (m: MedicamentoFormula): Medicamento => ({
  ...medicamentoVacio(),
  nombre: m.nombre, nombre_comercial: m.nombre_comercial ?? '', concentracion: m.concentracion ?? '', forma: m.forma, via: m.via,
  cantidad: String(m.cantidad.valor).replace('.', ','), unidad: m.cantidad.unidad, indicaciones: m.indicaciones ?? '', reemplazo: m.reemplazo ?? '',
  etapas: m.etapas.map((e) => ({
    id: nuevaClave(), dosis: e.dosis, frecuencia: e.frecuencia, tipo: e.duracion.tipo, dias: e.duracion.tipo === 'dias' ? String(e.duracion.dias) : '',
  })),
})

const numero = (t: string) => Number(t.trim().replace(',', '.'))
const opcional = (t: string) => t.trim() || undefined

/** Lo que falta o está mal, por `name` de campo («medicamentos.0.dosis»…). */
export function erroresDeMedicamentos(lista: Medicamento[]): Record<string, string> {
  const e: Record<string, string> = {}
  lista.forEach((m, i) => {
    const p = `medicamentos.${i}`
    if (m.nombre.trim().length < 2) e[`${p}.nombre`] = 'Escribe el nombre.'
    if (!m.forma.trim()) e[`${p}.forma`] = 'Escribe la forma (tableta, jarabe…).'
    if (!m.via.trim()) e[`${p}.via`] = 'Escribe la vía.'
    if (!(numero(m.cantidad) > 0)) e[`${p}.cantidad`] = 'Escribe cuánto se entrega.'
    if (!m.unidad.trim()) e[`${p}.unidad`] = 'Escribe la unidad.'
    m.etapas.forEach((x, k) => {
      const q = `${p}.etapas.${k}`
      if (!x.dosis.trim()) e[`${q}.dosis`] = 'Escribe la dosis.'
      if (!x.frecuencia.trim()) e[`${q}.frecuencia`] = 'Escribe cada cuánto.'
      if (x.tipo === 'dias' && !(Number.isInteger(numero(x.dias)) && numero(x.dias) > 0)) e[`${q}.dias`] = 'Escribe el número de días.'
    })
  })
  return e
}

export const aEnvio = (lista: Medicamento[]): MedicamentoFormula[] => lista.map((m) => ({
  nombre: m.nombre.trim(),
  nombre_comercial: opcional(m.nombre_comercial),
  concentracion: opcional(m.concentracion),
  forma: m.forma.trim(),
  via: m.via.trim(),
  cantidad: { valor: numero(m.cantidad), unidad: m.unidad.trim() },
  inicio: m.inicio || undefined,
  indicaciones: opcional(m.indicaciones),
  reemplazo: opcional(m.reemplazo),
  etapas: m.etapas.map((e) => ({
    dosis: e.dosis.trim(), frecuencia: e.frecuencia.trim(),
    duracion: e.tipo === 'dias' ? { tipo: 'dias' as const, dias: numero(e.dias) } : { tipo: e.tipo },
  })),
}))

export function duracionEnTexto(e: Etapa): string {
  if (e.tipo === 'hasta_control') return 'hasta el control'
  if (e.tipo === 'indefinida') return 'por tiempo indefinido'
  return `${e.dias || '…'} ${e.dias === '1' ? 'día' : 'días'}`
}

/** ¿El contexto de la atención se negó de forma esperada? (no es veterinario, o ya no hay plazo): se usa el registro corto. */
export const sinAtencionPorPasos = (error: unknown) => error instanceof ApiError && [403, 404, 422].includes(error.status)
