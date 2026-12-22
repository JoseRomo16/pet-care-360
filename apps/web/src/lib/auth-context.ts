import { createContext, useContext } from 'react'
import type { Sesion } from './session'
import type { Rol, Usuario } from './types'

export interface Auth {
  usuario: Usuario | null
  iniciarSesion: (correo: string, contrasena: string) => Promise<Usuario>
  /** Guarda una sesión ya emitida por la API (p. ej. «Continuar con Google»). */
  abrirSesion: (s: Sesion) => Usuario
  cerrarSesion: () => void
  actualizarUsuario: (u: Usuario) => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

/** Ruta de inicio de cada rol. */
export function inicioDeRol(rol: Rol): string {
  return rol === 'Cliente' ? '/cliente' : rol === 'Personal' ? '/personal' : '/admin'
}
