import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ApiError, apiFetch, erroresPorCampo } from '../../lib/api'
import { Alerta, AlertaError, Boton, Campo } from '../../components/ui'
import { AuthMarco } from './AuthMarco'
import { contrasenaNueva, correo as reglaCorreo, validar } from './validacion'

export function Recuperar() {
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState<{ token?: string } | null>(null)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const local = validar(e.currentTarget, { correo: reglaCorreo })
    setError(local)
    if (local) return
    setEnviando(true)
    try {
      const correo = String(new FormData(e.currentTarget).get('correo')).trim()
      const r = await apiFetch<{ token_dev?: string }>('POST', '/auth/forgot-password', { body: { correo }, anonimo: true })
      setListo({ token: r.token_dev })
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Recupera tu contraseña">
      {listo ? (
        <>
          <Alerta tipo="exito">
            Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña. Vence en 30 minutos.
          </Alerta>
          {/* Solo en desarrollo la API devuelve el token, para probar sin buzón. */}
          {listo.token && (
            <Link className="pc-btn pc-btn--secondary" to={`/restablecer?token=${listo.token}`}>Abrir enlace de prueba</Link>
          )}
        </>
      ) : (
        <form className="pc-form" onSubmit={enviar} noValidate>
          <p className="pc-texto pc-muted">Escribe el correo de tu cuenta y te enviaremos un enlace para restablecerla.</p>
          <AlertaError error={error} />
          <Campo label="Correo electrónico" name="correo" type="email" autoComplete="email" inputMode="email" error={erroresPorCampo(error).correo} />
          <Boton type="submit" bloque cargando={enviando}>Enviar enlace</Boton>
        </form>
      )}
      <p className="pc-auth__pie"><Link className="pc-auth__enlace" to="/acceso">Volver a iniciar sesión</Link></p>
    </AuthMarco>
  )
}

const ENLACE_INVALIDO = new ApiError(0, 'ENLACE_INVALIDO', 'El enlace no es válido. Solicita uno nuevo desde «¿Olvidaste tu contraseña?».')

export function Restablecer() {
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const token = params.get('token') ?? ''
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)
  const [clave, setClave] = useState('')

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const local = validar(e.currentTarget, {
      contrasena: contrasenaNueva,
      confirmacion: (v, datos) => (!v ? 'Repite la contraseña.' : v !== datos.get('contrasena') ? 'Las contraseñas no coinciden.' : undefined),
    })
    setError(local)
    if (local) return
    setEnviando(true)
    try {
      await apiFetch('POST', '/auth/reset-password', { body: { token, contrasena: f.get('contrasena') }, anonimo: true })
      setHecho(true)
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  const campos = erroresPorCampo(error)
  return (
    <AuthMarco titulo="Crea una nueva contraseña">
      {hecho ? (
        <>
          <Alerta tipo="exito">Contraseña actualizada. Ya puedes iniciar sesión.</Alerta>
          <Boton bloque onClick={() => navegar('/acceso')}>Iniciar sesión</Boton>
        </>
      ) : !token ? (
        <AlertaError error={ENLACE_INVALIDO} />
      ) : (
        <form className="pc-form" onSubmit={enviar} noValidate>
          <AlertaError error={error} />
          <Campo label="Nueva contraseña" name="contrasena" type="password" autoComplete="new-password"
            value={clave} onChange={(e) => setClave(e.target.value)} requisitos={clave} error={campos.contrasena} />
          <Campo label="Confirma la contraseña" name="confirmacion" type="password" autoComplete="new-password" maxLength={72} error={campos.confirmacion} />
          <Boton type="submit" bloque cargando={enviando}>Guardar contraseña</Boton>
        </form>
      )}
    </AuthMarco>
  )
}
