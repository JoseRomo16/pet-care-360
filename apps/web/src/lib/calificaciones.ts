import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './api'

export interface ResumenProfesional {
  id_personal: number
  profesional: string
  cargo: string
  total: number
  promedio: number | null
}

export interface CalificacionAdmin {
  id_calificacion: number
  id_cita: number
  puntaje: number
  comentario: string | null
  fecha: string
  id_personal: number
  profesional: string
  servicio: string
  mascota: string
  cliente: string
}

export interface CalificacionesAdmin {
  total: number
  promedio: number | null
  profesionales: ResumenProfesional[]
  calificaciones: CalificacionAdmin[]
}

export const useCalificacionesAdmin = () =>
  useQuery({
    queryKey: ['calificaciones'],
    queryFn: ({ signal }) => apiFetch<CalificacionesAdmin>('GET', '/personal/calificaciones', { signal }),
  })
