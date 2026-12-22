import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router'
import { apiFetch } from '../../lib/api'
import { useAuth } from '../../lib/auth-context'
import { config } from '../../lib/config'
import type { Sesion } from '../../lib/session'
import { AlertaError } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { BotonGoogle } from './BotonGoogle'

export interface PerfilGoogle { correo: string; nombres: string; apellidos: string }

type Respuesta =
  | (Sesion & { contrasena_anulada?: boolean; requiere_registro?: undefined })
  | { requiere_registro: true; perfil: PerfilGoogle }

/** «Continuar con Google» para entrar y para crear cuenta. No se muestra sin VITE_GOOGLE_CLIENT_ID. */
export function ContinuarConGoogle({ arriba = false }: { arriba?: boolean }) {
  const { abrirSesion } = useAuth()
  const navegar = useNavigate()
  const avisar = useAviso()
  const [error, setError] = useState<unknown>(null)

  const alRecibir = useCallback(async (credential: string) => {
    setError(null)
    try {
      const r = await apiFetch<Respuesta>('POST', '/auth/google', { body: { credential }, anonimo: true })
      if (r.requiere_registro) {
        // El token va en el estado de navegación (memoria), no en la URL.
        navegar('/registro/google', { state: { credential, perfil: r.perfil } })
        return
      }
      if (r.contrasena_anulada) avisar('Vinculamos tu cuenta con Google. Por seguridad, crea una contraseña nueva si la necesitas.')
      abrirSesion({ token: r.token, usuario: r.usuario })
    } catch (err) {
      setError(err)
    }
  }, [abrirSesion, avisar, navegar])

  if (!config.googleClientId) return null
  const separador = <p className="pc-google__separador"><span>o</span></p>
  return (
    <div className="pc-google">
      {!arriba && separador}
      <AlertaError error={error} />
      <BotonGoogle onCredential={alRecibir} />
      {arriba && separador}
    </div>
  )
}
