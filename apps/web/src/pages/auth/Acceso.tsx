import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { LogIn } from 'lucide-react'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { AlertaError, Boton, Campo } from '../../components/ui'
import { AuthMarco } from './AuthMarco'

export default function Acceso() {
  const { usuario, iniciarSesion } = useAuth()
  const navegar = useNavigate()
  const desde = (useLocation().state as { desde?: string } | null)?.desde
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)

  if (usuario) return <Navigate to={inicioDeRol(usuario.rol)} replace />

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError(null)
    setEnviando(true)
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
      <form className="pc-form" onSubmit={enviar} noValidate={false}>
        <AlertaError error={error} />
        <Campo label="Correo electrónico" name="correo" type="email" autoComplete="email" inputMode="email" />
        <Campo label="Contraseña" name="contrasena" type="password" autoComplete="current-password" />
        <Link to="/recuperar" style={{ justifySelf: 'start', fontWeight: 700 }}>¿Olvidaste tu contraseña?</Link>
        <Boton type="submit" bloque cargando={enviando} icono={LogIn}>Iniciar sesión</Boton>
      </form>
      <p className="pc-auth__pie">¿Aún no tienes cuenta? <Link to="/registro" style={{ fontWeight: 700 }}>Crea tu cuenta</Link></p>
    </AuthMarco>
  )
}
