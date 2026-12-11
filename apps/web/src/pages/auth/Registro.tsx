import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { AlertCircle } from 'lucide-react'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { erroresPorCampo } from '../../lib/api'
import { AlertaError, Boton, Campo, Selector } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { AuthMarco } from './AuthMarco'
import { celular, contrasenaNueva, correo, longitud, requerido, validar } from './validacion'

export default function Registro() {
  const { usuario, registrarse } = useAuth()
  const navegar = useNavigate()
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [consiente, setConsiente] = useState(false)
  if (usuario) return <Navigate to={inicioDeRol(usuario.rol)} replace />
  const campos = erroresPorCampo(error)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const local = validar(e.currentTarget, {
      nombres: requerido('Escribe tus nombres.'),
      apellidos: requerido('Escribe tus apellidos.'),
      numero_documento: longitud('Escribe tu número de documento.', 5, 20, 'documento'),
      correo,
      telefono: celular,
      direccion: requerido('Escribe la dirección donde atenderemos a tu mascota.'),
      ciudad: requerido('Escribe tu ciudad.'),
      contrasena: contrasenaNueva,
    }, { autoriza_datos: consiente ? undefined : 'Necesitamos tu autorización para crear la cuenta.' })
    setError(local)
    if (local) return
    setEnviando(true)
    try {
      await registrarse({ ...datosDeFormulario(e.currentTarget), autoriza_datos: consiente })
      navegar('/cliente', { replace: true })
    } catch (err) {
      setError(err)
      setEnviando(false)
    }
  }

  return (
    <AuthMarco titulo="Crea tu cuenta" compacto>
      <form className="pc-form" onSubmit={enviar} noValidate>
        <AlertaError error={error} titulo="Revisa los datos" />
        <div className="pc-form__fila">
          <Campo label="Nombres" name="nombres" autoComplete="given-name" error={campos.nombres} />
          <Campo label="Apellidos" name="apellidos" autoComplete="family-name" error={campos.apellidos} />
        </div>
        <div className="pc-form__fila">
          <Selector label="Tipo de documento" name="tipo_documento" defaultValue="CC">
            <option value="CC">Cédula de ciudadanía</option>
            <option value="CE">Cédula de extranjería</option>
            <option value="TI">Tarjeta de identidad</option>
            <option value="PAS">Pasaporte</option>
          </Selector>
          <Campo label="Número de documento" name="numero_documento" inputMode="numeric" minLength={5} maxLength={20} error={campos.numero_documento} />
        </div>
        <Campo label="Correo electrónico" name="correo" type="email" autoComplete="email" inputMode="email" error={campos.correo} />
        <Campo label="Celular" name="telefono" type="tel" autoComplete="tel" minLength={7} maxLength={15} error={campos.telefono} />
        <Campo label="Dirección" name="direccion" autoComplete="street-address" ayuda="Aquí llegará el profesional a atender a tu mascota." error={campos.direccion} />
        <Campo label="Ciudad" name="ciudad" autoComplete="address-level2" error={campos.ciudad} />
        <Campo label="Contraseña" name="contrasena" type="password" autoComplete="new-password" minLength={8} maxLength={72}
          ayuda="Mínimo 8 caracteres, con al menos una letra y un número." error={campos.contrasena} />
        <div className="pc-campo">
          <label className="pc-check">
            <input type="checkbox" name="autoriza_datos" checked={consiente} onChange={(e) => setConsiente(e.target.checked)}
              aria-invalid={!!campos.autoriza_datos || undefined} aria-describedby={campos.autoriza_datos ? 'consentimiento-e' : undefined} />
            <span className="pc-check__texto">
              Autorizo el tratamiento de mis datos personales según la Ley 1581 de 2012, para gestionar mis
              mascotas, citas y pagos en PetCare 360°.
            </span>
          </label>
          {campos.autoriza_datos && (
            <p className="pc-campo__error" id="consentimiento-e"><AlertCircle size={16} aria-hidden="true" />{campos.autoriza_datos}</p>
          )}
        </div>
        <Boton type="submit" bloque cargando={enviando}>Crear cuenta</Boton>
      </form>
      <p className="pc-auth__pie">¿Ya tienes cuenta? <Link className="pc-auth__enlace" to="/acceso">Inicia sesión</Link></p>
    </AuthMarco>
  )
}
