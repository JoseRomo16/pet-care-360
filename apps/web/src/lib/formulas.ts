import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiPdf } from './api'
import { claves } from './queries'

// Fórmula veterinaria: tipos, consultas, descarga del PDF, firma y borrador de la atención en el dispositivo.

export interface FormulaResumen {
  id_formula: number
  consecutivo: string
  id_cita: number
  /** Instante ISO. */
  emitida_en: string
  estado: 'Vigente' | 'Anulada'
  profesional: string
  /** La administración ve el resumen, no el documento. */
  puede_descargar: boolean
  /** Quien la emitió; la administración solo si esa persona está desactivada. */
  puede_anular: boolean
  anulada_en?: string | null
  motivo_anulacion?: string | null
}

export type Duracion = { tipo: 'dias'; dias: number } | { tipo: 'hasta_control' } | { tipo: 'indefinida' }

export interface MedicamentoFormula {
  nombre: string
  nombre_comercial?: string
  forma: string
  concentracion?: string
  via: string
  cantidad: { valor: number; unidad: string }
  /** AAAA-MM-DD. Sin él, el día de la emisión. */
  inicio?: string
  etapas: { dosis: string; frecuencia: string; duracion: Duracion }[]
  indicaciones?: string
  reemplazo?: string
}

/** Lo que se envía a la vista previa y a la emisión (la API pone propietario, mascota, profesional y fechas). */
export interface RecetaEnvio {
  clave: string
  alergias_revisadas: boolean
  sin_control_especial: boolean
  peso_kg?: number
  motivo_sin_peso?: string
  alergias_adicionales?: string[]
  medicamentos: MedicamentoFormula[]
  diagnostico?: string
  antecedentes?: string
  pronostico?: string
  examenes_solicitados?: { nombre: string; nota?: string }[]
  recomendaciones?: string
  nota_compra?: string
  proximo_control?: string
}

/** Lo que el veterinario ve antes de empezar (GET /citas/:id/atencion). */
export interface ContextoAtencion {
  id_cita: number
  id_mascota: number
  fecha_hoy: string
  puede_formular: boolean
  motivo_no_disponible: string | null
  tiene_firma: boolean
  tiene_tarjeta: boolean
  formula_vigente: FormulaResumen | null
  tiene_registro: boolean
  peso_kg: number | null
  /** El registrado en esta visita, si lo hay. */
  peso_visita_kg: number | null
  alergias: { descripcion: string; origen: 'cliente' | 'veterinario' }[]
  /** Texto libre antiguo de la ficha. */
  condiciones_medicas: string | null
  enfermedades: string[]
  medicamentos: { nombre: string; dosis: string | null; frecuencia: string | null; desde: string | null; hasta: string | null; origen: 'cliente' | 'veterinario' }[]
  vacunas_por_verificar: number
  formulas_anteriores: { id_formula: number; consecutivo: string; emitida_en: string; medicamentos: MedicamentoFormula[] }[]
}

export const clavesFormula = {
  atencion: (idCita: number) => ['atencion', idCita] as const,
  deMascota: (idMascota: number) => ['formulas', idMascota] as const,
  firma: ['mi-firma'] as const,
}

export const useContextoAtencion = (idCita: number, enabled = true) =>
  useQuery({
    queryKey: clavesFormula.atencion(idCita),
    queryFn: ({ signal }) => apiFetch<ContextoAtencion>('GET', `/citas/${idCita}/atencion`, { signal }),
    enabled,
    retry: false,
  })

export const useFormulasMascota = (idMascota: number, enabled = true) =>
  useQuery({
    queryKey: clavesFormula.deMascota(idMascota),
    queryFn: ({ signal }) => apiFetch<FormulaResumen[]>('GET', `/mascotas/${idMascota}/formulas`, { signal }),
    enabled: enabled && idMascota > 0,
    retry: false,
  })

/** Tras emitir o anular cambian la atención, las fórmulas, «qué toma ahora», la visita y el historial. */
function useRefrescarFormulas() {
  const qc = useQueryClient()
  return () => {
    for (const queryKey of [['atencion'], ['formulas'], ['salud'], ['historial'], ['cita'], claves.mascotas]) void qc.invalidateQueries({ queryKey })
  }
}

// Al emitir y al anular se pinta la respuesta del servidor de una vez; la recarga que sigue trae lo demás.
export function useEmitirFormula(idCita: number, idMascota: number) {
  const qc = useQueryClient()
  const refrescar = useRefrescarFormulas()
  return useMutation({
    mutationFn: (receta: RecetaEnvio) => apiFetch<FormulaResumen>('POST', `/citas/${idCita}/formula`, { body: receta }),
    onSuccess: (f) => {
      qc.setQueryData<FormulaResumen[]>(clavesFormula.deMascota(idMascota), (l) => [f, ...(l ?? []).filter((x) => x.id_formula !== f.id_formula)])
      qc.setQueryData<ContextoAtencion>(clavesFormula.atencion(idCita), (c) => c && { ...c, puede_formular: false, formula_vigente: f })
    },
    onSettled: refrescar,
  })
}

export function useAnularFormula() {
  const qc = useQueryClient()
  const refrescar = useRefrescarFormulas()
  return useMutation({
    mutationFn: (v: { id: number; motivo: string }) => apiFetch<FormulaResumen>('POST', `/formulas/${v.id}/anular`, { body: { motivo: v.motivo } }),
    onSuccess: (f) => {
      qc.setQueriesData<FormulaResumen[]>({ queryKey: ['formulas'] }, (l) => l?.map((x) => (x.id_formula === f.id_formula ? f : x)))
      qc.setQueriesData<ContextoAtencion>({ queryKey: ['atencion'] }, (c) => (c && c.formula_vigente?.id_formula === f.id_formula
        ? { ...c, formula_vigente: null, puede_formular: !c.motivo_no_disponible } : c))
    },
    onSettled: refrescar,
  })
}

/** Guarda un PDF en el dispositivo (enlace temporal: el archivo se pide con la sesión, no con una URL copiable). */
export function guardarArchivo(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const useDescargarFormula = () =>
  useMutation({
    mutationFn: async (f: Pick<FormulaResumen, 'id_formula' | 'consecutivo'>) =>
      guardarArchivo(await apiPdf(`/formulas/${f.id_formula}/pdf`), `formula-${f.consecutivo}.pdf`),
  })

export const useVistaPrevia = (idCita: number) =>
  useMutation({
    mutationFn: async (receta: RecetaEnvio) =>
      guardarArchivo(await apiPdf(`/citas/${idCita}/formula/vista-previa`, receta), 'borrador-formula.pdf'),
  })

export interface MiFirma { tiene_firma: boolean; imagen: string | null; actualizada_en: string | null }

/** 403: no es veterinario (quien llama oculta la sección). */
export const useMiFirma = (enabled = true) =>
  useQuery({
    queryKey: clavesFormula.firma,
    queryFn: ({ signal }) => apiFetch<MiFirma>('GET', '/formulas/mi-firma', { signal }),
    enabled,
    retry: false,
  })

export function useGuardarFirma() {
  const qc = useQueryClient()
  return useMutation({
    /** `imagen`: PNG o JPEG en base64 o data URL; `null` la quita. */
    mutationFn: (imagen: string | null) => imagen === null
      ? apiFetch<void>('DELETE', '/formulas/mi-firma')
      : apiFetch<void>('POST', '/formulas/mi-firma', { body: { imagen } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: clavesFormula.firma })
      void qc.invalidateQueries({ queryKey: ['atencion'] })
    },
  })
}
