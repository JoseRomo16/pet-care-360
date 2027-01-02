// Datos de la configuración de la cuenta (/perfil en api-contract.md).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { useAuth } from './auth-context'
import { guardarSesion, leerSesion } from './session'
import type { Cargo, MedioPago } from './types'

export interface Preferencias {
  correo_recordatorio_cita?: boolean
  correo_control_salud?: boolean
  correo_agenda?: boolean
  medio_pago_preferido?: MedioPago | null
}

export interface ResumenPerfil {
  /** Cuenta vinculada a Google: puede no tener contraseña propia. */
  usa_google: boolean
  /** Solo las que aplican al rol (el Administrador no tiene). */
  preferencias: Preferencias
  ficha: {
    cargo: Cargo
    tarjeta_profesional: string | null
    zona_cobertura: string | null
    estado: 'Disponible' | 'Inactivo'
    empresa: string | null
  } | null
}

interface Foto { foto: string | null }

const clavePerfil = (id?: number) => ['perfil', id] as const
const claveFoto = (id?: number) => ['perfil', id, 'foto'] as const

export function usePerfil(activo = true) {
  const id = useAuth().usuario?.id_usuario
  return useQuery({
    queryKey: clavePerfil(id),
    queryFn: ({ signal }) => apiFetch<ResumenPerfil>('GET', '/perfil', { signal }),
    enabled: !!id && activo,
  })
}

/** Foto propia como data URL (la API exige token, así que un <img src> directo no sirve). */
export function useFoto() {
  const id = useAuth().usuario?.id_usuario
  return useQuery({
    queryKey: claveFoto(id),
    queryFn: ({ signal }) => apiFetch<Foto>('GET', '/perfil/foto', { signal }),
    enabled: !!id,
    staleTime: 5 * 60_000,
  })
}

export function useGuardarFoto() {
  const qc = useQueryClient()
  const id = useAuth().usuario?.id_usuario
  return useMutation({
    mutationFn: (imagen: string) => apiFetch<Foto>('POST', '/perfil/foto', { body: { imagen } }),
    onSuccess: (f) => qc.setQueryData(claveFoto(id), f),
  })
}

export function useQuitarFoto() {
  const qc = useQueryClient()
  const id = useAuth().usuario?.id_usuario
  return useMutation({
    mutationFn: () => apiFetch<void>('DELETE', '/perfil/foto'),
    onSuccess: () => qc.setQueryData(claveFoto(id), { foto: null }),
  })
}

export function useGuardarPreferencias() {
  const qc = useQueryClient()
  const id = useAuth().usuario?.id_usuario
  return useMutation({
    mutationFn: (body: Preferencias) => apiFetch<Preferencias>('PATCH', '/perfil/preferencias', { body }),
    onSuccess: (preferencias) =>
      qc.setQueryData(clavePerfil(id), (p: ResumenPerfil | undefined) => p && { ...p, preferencias }),
  })
}

/** Cambia la contraseña. La API cierra las demás sesiones y devuelve un token nuevo para esta. */
export function useCambiarContrasena() {
  return useMutation({
    mutationFn: (body: { actual: string; nueva: string }) => apiFetch<{ token: string }>('POST', '/perfil/contrasena', { body }),
    onSuccess: ({ token }) => {
      const sesion = leerSesion()
      if (sesion) guardarSesion({ ...sesion, token })
    },
  })
}

/** Enlace al correo propio para crear o recuperar la contraseña. */
export const useEnviarEnlaceContrasena = () =>
  useMutation({ mutationFn: (correo: string) => apiFetch('POST', '/auth/forgot-password', { body: { correo } }) })

export const useDescargarDatos = () =>
  useMutation({ mutationFn: () => apiFetch<unknown>('GET', '/perfil/mis-datos') })
