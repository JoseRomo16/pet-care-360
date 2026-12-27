import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { apiFetch, erroresPorCampo } from '../../lib/api'
import { AlertaError, Boton, Campo } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { AuthMarco } from './AuthMarco'
import { RevisaTuCorreo } from './Activacion'
import { CamposContacto, CamposIdentidad, Consentimientos, REGLAS_PROPIETARIO, sinConsentimiento } from './CamposPropietario'
import { ContinuarConGoogle } from './ContinuarConGoogle'
import { contrasenaNueva, correo, validar } from './validacion'

interface Registrado { usuario: { correo: string }; correo_enviado: boolean; token_dev?: string }

export default function Registro() {
  const { usuario } = useAuth()
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [terminos, setTerminos] = useState(false)
  const [consiente, setConsiente] = useState(false)
  const [mayor, setMayor] = useState(false)
  const [clave, setClave] = useState('')
  const [registrado, setRegistrado] = useState<Registrado | null>(null)
  if (usuario) return <Navigate to={inicioDeRol(usuario.rol)} replace />
  if (registrado) {
    return <RevisaTuCorreo correo={registrado.usuario.correo} enviado={registrado.correo_enviado} token={registrado.token_dev} />
  }
  const campos = erroresPorCampo(error)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const local = validar(e.currentTarget, { ...REGLAS_PROPIETARIO, correo, contrasena: contrasenaNueva },
      sinConsentimiento(terminos, consiente, mayor))
    setError(local)
    if (local) return
    setEnviando(true)
    try {
      const body = { ...datosDeFormulario(e.currentTarget), autoriza_datos: consiente, acepta_terminos: terminos, declara_mayor_edad: mayor }
      setRegistrado(await apiFetch<Registrado>('POST', '/auth/register', { body, anonimo: true }))
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Crea tu cuenta" compacto>
      <ContinuarConGoogle arriba />
      <form className="pc-form" onSubmit={enviar} noValidate>
        <AlertaError error={error} titulo="Revisa los datos" />
        <CamposIdentidad errores={campos} />
        <Campo label="Correo electrónico" name="correo" type="email" autoComplete="email" inputMode="email" error={campos.correo} />
        <CamposContacto errores={campos} />
        <Campo label="Contraseña" name="contrasena" type="password" autoComplete="new-password"
          value={clave} onChange={(e) => setClave(e.target.value)} requisitos={clave} error={campos.contrasena} />
        <Consentimientos terminos={terminos} datos={consiente} mayor={mayor} onTerminos={setTerminos} onDatos={setConsiente} onMayor={setMayor} errores={campos} />
        <Boton type="submit" bloque cargando={enviando}>Crear cuenta</Boton>
      </form>
      <p className="pc-auth__pie">¿Ya tienes cuenta? <Link className="pc-auth__enlace" to="/acceso">Inicia sesión</Link></p>
    </AuthMarco>
  )
}
