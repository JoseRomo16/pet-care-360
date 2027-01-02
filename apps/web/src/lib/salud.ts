import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { claves } from './queries'
import { fechaCorta, mesCorto } from './format'
import type { CitaDetalle, OrigenSalud, PrecisionFecha, SaludMascota, VacunaRegistro } from './types'

// Datos de salud anteriores a PetCare: consultas, cambios y textos compartidos por la ficha del cliente y la visita del profesional.

export type TipoRegistro = 'vacunas' | 'medicamentos' | 'condiciones'

export const useSalud = (id: number, enabled = true) =>
  useQuery({
    queryKey: claves.salud(id),
    queryFn: ({ signal }) => apiFetch<SaludMascota>('GET', `/mascotas/${id}/salud`, { signal }),
    enabled: enabled && id > 0,
  })

/** También si falla: un «ya cambió» o «ya se verificó» significa que lo que está en pantalla es viejo. */
function useRefrescar(id: number) {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: claves.salud(id) })
    void qc.invalidateQueries({ queryKey: claves.historial(id) })
    void qc.invalidateQueries({ queryKey: ['vacunas-pendientes'] })
  }
}

/** Crea o, con `registro` (id y versión vista), corrige. */
export function useGuardarRegistro(id: number, tipo: TipoRegistro, registro?: { id: number; version: number }) {
  const refrescar = useRefrescar(id)
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => registro
      ? apiFetch('PATCH', `/mascotas/${id}/${tipo}/${registro.id}`, { body: { ...body, version: registro.version } })
      : apiFetch('POST', `/mascotas/${id}/${tipo}`, { body }),
    onSettled: refrescar,
  })
}

export function useRetirarRegistro(id: number) {
  const refrescar = useRefrescar(id)
  return useMutation({
    mutationFn: (r: { tipo: TipoRegistro; id: number }) => apiFetch<void>('DELETE', `/mascotas/${id}/${r.tipo}/${r.id}`),
    onSettled: refrescar,
  })
}

export function useVerificarVacuna(id: number) {
  const refrescar = useRefrescar(id)
  return useMutation({
    mutationFn: (v: Pick<VacunaRegistro, 'id_vacuna' | 'version'>) =>
      apiFetch<VacunaRegistro>('POST', `/mascotas/${id}/vacunas/${v.id_vacuna}/verificar`, { body: { version: v.version } }),
    onSettled: refrescar,
  })
}

/** «18 mar 2025», «mar 2025» si solo se sabe el mes, o «Sin fecha». */
export function fechaConPrecision(fecha: string | null, precision: PrecisionFecha): string {
  if (!fecha) return 'Sin fecha'
  return precision === 'mes' ? `${mesCorto(fecha)} ${fecha.slice(0, 4)}` : fechaCorta(fecha)
}

const fmtDiaBogota = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })

/** Quién lo dijo, siempre a la vista. `paraElDueno`: lo lee el propietario («por ti») o el profesional. */
export function textoOrigen(d: {
  origen: 'petcare' | OrigenSalud; profesional: string | null; verificada_por?: string | null; verificada_en?: string | null
}, paraElDueno: boolean): string {
  if (d.origen === 'petcare') return `Aplicada por ${d.profesional}`
  if (d.origen === 'veterinario') return `Registrado por ${d.profesional}`
  if (d.verificada_por && d.verificada_en) return `Verificado por ${d.verificada_por} el ${fechaCorta(fmtDiaBogota.format(new Date(d.verificada_en)))}`
  return paraElDueno ? 'Informado por ti' : 'Informado por el propietario'
}

/** El profesional abre la historia al confirmar la visita (la API responde 404 antes, si se canceló o pasados 30 días). */
export const puedeVerHistoria = (c: Pick<CitaDetalle, 'estado'>) => c.estado !== 'Programada' && c.estado !== 'Cancelada'

/** Las alergias registradas y lo escrito en la ficha (texto libre). Con texto en la ficha nunca se dice «ninguna», como en el PDF. */
export function textoAlergias(registradas: string, ficha?: string | null, ninguna = 'Ninguna registrada'): string {
  const libre = ficha?.trim()
  return [registradas, libre && `En la ficha: ${libre}`].filter(Boolean).join('. ') || ninguna
}
