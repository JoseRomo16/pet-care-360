import { borrarBorradores, borrarBorradoresVencidos } from './borrador'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { guardarSesion, leerSesion, suscribirSesion, type Sesion } from './session'
import type { Usuario } from './types'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [sesion, setSesion] = useState<Sesion | null>(() => leerSesion())

  // La sesión puede cerrarse desde fuera (401 en cualquier petición) o en otra pestaña.
  useEffect(() => suscribirSesion(setSesion), [])
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => { if (e.key?.startsWith('petcare360')) setSesion(leerSesion()) }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  const abrir = useCallback((s: Sesion) => {
    qc.clear()
    borrarBorradoresVencidos()
    guardarSesion(s)
    return s.usuario
  }, [qc])

  const iniciarSesion = useCallback(async (correo: string, contrasena: string) =>
    abrir(await apiFetch<Sesion>('POST', '/auth/login', { body: { correo, contrasena }, anonimo: true })), [abrir])

  const cerrarSesion = useCallback(() => {
    borrarBorradores() // tienen datos de salud: no quedan en el dispositivo
    guardarSesion(null)
    qc.clear()
  }, [qc])

  const actualizarUsuario = useCallback((usuario: Usuario) => {
    const actual = leerSesion()
    if (actual) guardarSesion({ ...actual, usuario })
  }, [])

  const valor = useMemo(
    () => ({ usuario: sesion?.usuario ?? null, iniciarSesion, abrirSesion: abrir, cerrarSesion, actualizarUsuario }),
    [sesion, iniciarSesion, abrir, cerrarSesion, actualizarUsuario],
  )
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
