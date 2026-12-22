import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'

export type TipoConsentimiento = 'terminos' | 'datos_personales' | 'datos_mascota'

export interface EstadoConsentimiento {
  tipo: TipoConsentimiento
  version_vigente: string
  aceptado: boolean
  version_aceptada: string | null
  fecha: string | null
  /** Aceptado y en la versión vigente. */
  vigente: boolean
}

export interface ResumenConsentimientos {
  consentimientos: EstadoConsentimiento[]
  /** Obligatorios que faltan o cambiaron de versión: bloquean el uso de la app. */
  pendientes: TipoConsentimiento[]
}

const clave = ['consentimientos'] as const

export const useConsentimientos = (habilitado = true) =>
  useQuery({
    queryKey: clave,
    queryFn: ({ signal }) => apiFetch<ResumenConsentimientos>('GET', '/consentimientos', { signal }),
    enabled: habilitado,
  })

export function useOtorgarConsentimientos() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { tipos: TipoConsentimiento[]; origen: 'reaceptacion' | 'mascota' | 'perfil' }) =>
      apiFetch<ResumenConsentimientos>('POST', '/consentimientos', { body: v }),
    onSuccess: (r) => qc.setQueryData(clave, r),
  })
}

export function useRetirarConsentimiento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (tipo: 'datos_mascota') => apiFetch<ResumenConsentimientos>('DELETE', `/consentimientos/${tipo}`),
    onSuccess: (r) => qc.setQueryData(clave, r),
  })
}
