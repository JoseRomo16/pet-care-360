import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './api'

/**
 * Configuración pública de la API (GET /configuracion, sin sesión): la web la muestra y NUNCA repite estos valores como
 * números fijos. Ciudades de cobertura (CIUDADES_COBERTURA), anticipación mínima para reservar (CITA_ANTELACION_MIN) y
 * traslado entre visitas del mismo profesional (CITA_TRASLADO_MIN) y festivos.
 */
export interface Configuracion {
  ciudades: string[]
  cita_antelacion_min: number
  cita_traslado_min: number
  /** Días sin atención de este año y el siguiente. Opcional: una API anterior no lo envía. */
  festivos?: { fecha: string; nombre: string }[]
}

export const useConfiguracion = () =>
  useQuery({
    queryKey: ['configuracion'] as const,
    queryFn: ({ signal }) => apiFetch<Configuracion>('GET', '/configuracion', { signal, anonimo: true }),
    staleTime: 10 * 60_000,
  })

/** 120 → «2 horas»; 60 → «1 hora»; 90 → «90 minutos». */
export const textoMinutos = (min: number): string =>
  min % 60 === 0 ? `${min / 60} ${min === 60 ? 'hora' : 'horas'}` : `${min} minutos`
