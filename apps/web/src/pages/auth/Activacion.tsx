import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { MailCheck } from 'lucide-react'
import { ApiError, apiFetch, erroresPorCampo } from '../../lib/api'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { Alerta, AlertaError, Boton, BotonEnlace, Campo } from '../../components/ui'
import { contrasenaCumple } from '../../lib/contrasena'
import { AuthMarco } from './AuthMarco'
import { EnlaceDePrueba, ReenviarActivacion } from './ReenviarActivacion'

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
  const { iniciarSesion } = useAuth()
  const navegar = useNavigate()
  const token = params.get('token') ?? ''
  // «crear»: cuenta de profesional creada por la administración; elige su contraseña aquí.
  const crear = params.get('modo') === 'crear'
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)
  const [contrasena, setContrasena] = useState('')

  async function activar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    try {
      const r = await apiFetch<{ correo?: string }>('POST', '/auth/activar', { body: { token, contrasena }, anonimo: true })
      // La persona acaba de escribir su contraseña: entra con ella por el inicio de sesión de siempre, sin pedírsela otra vez (QA P3-1).
      // Si algo falla, queda el aviso de «cuenta activa» y el botón para iniciar sesión.
      if (r.correo) {
        try {
          const u = await iniciarSesion(r.correo, contrasena)
          navegar(inicioDeRol(u.rol), { replace: true })
          return
        } catch { /* sigue al aviso de abajo */ }
      }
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
                <p className="pc-texto pc-muted">
                  {crear ? 'La administración te creó una cuenta. Elige la contraseña con la que vas a entrar.'
                    : 'Confirma que este correo es tuyo escribiendo la contraseña con la que te registraste.'}
                </p>
                <AlertaError error={error} />
                {crear ? (
                  <Campo label="Nueva contraseña" name="contrasena" type="password" autoComplete="new-password" required
                    value={contrasena} onChange={(e) => setContrasena(e.target.value)} requisitos={contrasena}
                    error={erroresPorCampo(error).contrasena} />
                ) : (
                  <Campo label="Contraseña" type="password" autoComplete="current-password" required
                    value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
                )}
                <Boton type="submit" bloque cargando={enviando} disabled={crear ? !contrasenaCumple(contrasena) : !contrasena}>
                  {crear ? 'Activar y guardar contraseña' : 'Activar mi cuenta'}
                </Boton>
              </form>
            </>
          ) : <AlertaError error={SIN_TOKEN} />}
          <p className="pc-auth__pie">¿Ya la activaste o el enlace venció? <Link className="pc-auth__enlace" to="/acceso">Inicia sesión</Link></p>
        </>
      )}
    </AuthMarco>
  )
}
