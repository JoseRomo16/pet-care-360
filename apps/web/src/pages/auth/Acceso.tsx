import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { LogIn } from 'lucide-react'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { Alerta, AlertaError, Boton, Campo } from '../../components/ui'
import { borrarAvisoAcceso, leerAvisoAcceso } from '../../lib/session'
import { ApiError, erroresPorCampo } from '../../lib/api'
import { AuthMarco } from './AuthMarco'
import { ContinuarConGoogle } from './ContinuarConGoogle'
import { ReenviarActivacion } from './ReenviarActivacion'
import { correo, requerido, validar } from './validacion'

export default function Acceso() {
  const { usuario, iniciarSesion } = useAuth()
  const navegar = useNavigate()
  const desde = (useLocation().state as { desde?: string } | null)?.desde
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [correoEscrito, setCorreoEscrito] = useState('')
  const [aviso] = useState(leerAvisoAcceso)
  useEffect(() => { borrarAvisoAcceso() }, [])

  if (usuario) return <Navigate to={inicioDeRol(usuario.rol)} replace />

  const campos = erroresPorCampo(error)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const local = validar(e.currentTarget, { correo, contrasena: requerido('Escribe tu contraseña.') })
    setError(local)
    if (local) return
    setEnviando(true)
    setCorreoEscrito(String(f.get('correo')).trim())
    try {
      const u = await iniciarSesion(String(f.get('correo')).trim(), String(f.get('contrasena')))
      const inicio = inicioDeRol(u.rol)
      navegar(desde?.startsWith(inicio) ? desde : inicio, { replace: true })
    } catch (err) {
      setError(err)
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Inicia sesión">
      <form className="pc-form" onSubmit={enviar} noValidate>
        {aviso && !error && <Alerta tipo="aviso">{aviso}</Alerta>}
        <AlertaError error={error} />
        {error instanceof ApiError && error.code === 'CUENTA_NO_ACTIVADA' && <ReenviarActivacion correo={correoEscrito} />}
        <Campo label="Correo electrónico" name="correo" type="email" autoComplete="email" inputMode="email" error={campos.correo} />
        <Campo label="Contraseña" name="contrasena" type="password" autoComplete="current-password" error={campos.contrasena} />
        <Link className="pc-auth__enlace pc-auth__enlace--inicio" to="/recuperar">¿Olvidaste tu contraseña?</Link>
        <Boton type="submit" bloque cargando={enviando} icono={LogIn}>Iniciar sesión</Boton>
      </form>
      <ContinuarConGoogle />
      <p className="pc-auth__pie">¿Aún no tienes cuenta? <Link className="pc-auth__enlace" to="/registro">Crea tu cuenta</Link></p>
    </AuthMarco>
  )
}
