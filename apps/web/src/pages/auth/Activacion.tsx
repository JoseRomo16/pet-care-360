import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MailCheck, Send } from 'lucide-react'
import { ApiError, apiFetch } from '../../lib/api'
import { Alerta, AlertaError, Boton, BotonEnlace, Campo } from '../../components/ui'
import { AuthMarco } from './AuthMarco'

/** Pide un enlace nuevo. La respuesta es la misma exista o no la cuenta. */
export function ReenviarActivacion({ correo }: { correo: string }) {
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState<{ mensaje: string; token_dev?: string } | null>(null)

  async function reenviar() {
    setEnviando(true)
    setError(null)
    try {
      setListo(await apiFetch('POST', '/auth/reenviar-activacion', { body: { correo }, anonimo: true }))
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pc-reenvio">
      <AlertaError error={error} />
      {listo ? (
        <>
          <Alerta tipo="exito">{listo.mensaje}</Alerta>
          <EnlaceDePrueba token={listo.token_dev} />
        </>
      ) : (
        <Boton variante="secondary" bloque icono={Send} cargando={enviando} onClick={reenviar}>Reenviar enlace de activación</Boton>
      )}
    </div>
  )
}

/** Solo en desarrollo la API devuelve el token, para probar sin buzón. */
function EnlaceDePrueba({ token }: { token?: string }) {
  if (!token) return null
  return <Link className="pc-btn pc-btn--ghost pc-btn--bloque" to={`/activar?token=${token}`}>Abrir enlace de prueba</Link>
}

/** Pantalla posterior al registro. */
export function RevisaTuCorreo({ correo, enviado, token }: { correo: string; enviado: boolean; token?: string }) {
  return (
    <AuthMarco titulo="Revisa tu correo">
      <span className="pc-reenvio__icono"><MailCheck size={32} aria-hidden="true" /></span>
      {enviado ? (
        <p className="pc-texto">Enviamos un enlace de activación a <strong>{correo}</strong>. Ábrelo para terminar de crear tu cuenta. Vence en 24 horas; revisa también el correo no deseado.</p>
      ) : (
        <Alerta tipo="aviso">Creamos tu cuenta, pero no pudimos enviar el correo a {correo}. Intenta reenviarlo en unos minutos.</Alerta>
      )}
      <EnlaceDePrueba token={token} />
      <ReenviarActivacion correo={correo} />
      <p className="pc-auth__pie"><Link className="pc-auth__enlace" to="/acceso">Volver a iniciar sesión</Link></p>
    </AuthMarco>
  )
}

const SIN_TOKEN = new ApiError(0, 'ENLACE_INVALIDO', 'El enlace de activación está incompleto. Ábrelo de nuevo desde tu correo.')

/** Destino del enlace del correo. Activa con un clic: los antivirus que abren enlaces no lo consumen. */
export default function Activar() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)
  const [contrasena, setContrasena] = useState('')

  async function activar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    try {
      await apiFetch('POST', '/auth/activar', { body: { token, contrasena }, anonimo: true })
      setHecho(true)
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Activa tu cuenta">
      {hecho ? (
        <>
          <Alerta tipo="exito">Tu cuenta está activa. Ya puedes iniciar sesión.</Alerta>
          <BotonEnlace to="/acceso" bloque>Iniciar sesión</BotonEnlace>
        </>
      ) : (
        <>
          {token ? (
            <>
              <form onSubmit={activar} className="pc-form" noValidate>
                <p className="pc-texto pc-muted">Confirma que este correo es tuyo escribiendo la contraseña con la que te registraste.</p>
                <AlertaError error={error} />
                <Campo label="Contraseña" type="password" autoComplete="current-password" required
                  value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
                <Boton type="submit" bloque cargando={enviando} disabled={!contrasena}>Activar mi cuenta</Boton>
              </form>
            </>
          ) : <AlertaError error={SIN_TOKEN} />}
          <p className="pc-auth__pie">¿Ya la activaste o el enlace venció? <Link className="pc-auth__enlace" to="/acceso">Inicia sesión</Link></p>
        </>
      )}
    </AuthMarco>
  )
}
