import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { apiFetch, erroresPorCampo } from '../../lib/api'
import type { Sesion } from '../../lib/session'
import { AlertaError, Boton } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { AuthMarco } from './AuthMarco'
import { CamposContacto, CamposIdentidad, Consentimientos, REGLAS_PROPIETARIO, sinConsentimiento } from './CamposPropietario'
import type { PerfilGoogle } from './ContinuarConGoogle'
import { validar } from './validacion'

/** Segundo paso de «Continuar con Google»: datos que Google no entrega y consentimiento. */
export default function RegistroGoogle() {
  const { usuario, abrirSesion } = useAuth()
  const google = useLocation().state as { credential: string; perfil: PerfilGoogle } | null
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [terminos, setTerminos] = useState(false)
  const [consiente, setConsiente] = useState(false)
  const [mayor, setMayor] = useState(false)
  if (usuario) return <Navigate to={inicioDeRol(usuario.rol)} replace />
  if (!google) return <Navigate to="/registro" replace />
  const campos = erroresPorCampo(error)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const local = validar(e.currentTarget, REGLAS_PROPIETARIO, sinConsentimiento(terminos, consiente, mayor))
    setError(local)
    if (local) return
    setEnviando(true)
    try {
      const body = { ...datosDeFormulario(e.currentTarget), autoriza_datos: consiente, acepta_terminos: terminos, declara_mayor_edad: mayor, credential: google!.credential }
      abrirSesion(await apiFetch<Sesion>('POST', '/auth/google/registro', { body, anonimo: true }))
    } catch (err) {
      setError(err)
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Completa tus datos" compacto>
      <p className="pc-texto pc-muted">Vas a crear tu cuenta con <strong>{google.perfil.correo}</strong>. Solo faltan estos datos.</p>
      <form className="pc-form" onSubmit={enviar} noValidate>
        <AlertaError error={error} titulo="Revisa los datos" />
        <CamposIdentidad errores={campos} nombres={google.perfil.nombres} apellidos={google.perfil.apellidos} />
        <CamposContacto errores={campos} />
        <Consentimientos terminos={terminos} datos={consiente} mayor={mayor} onTerminos={setTerminos} onDatos={setConsiente} onMayor={setMayor} errores={campos} />
        <Boton type="submit" bloque cargando={enviando}>Crear cuenta</Boton>
      </form>
      <p className="pc-auth__pie"><Link className="pc-auth__enlace" to="/registro">Usar otro método</Link></p>
    </AuthMarco>
  )
}
