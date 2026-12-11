import type { FormEvent } from 'react'
import { LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth-context'
import { erroresPorCampo } from '../lib/api'
import { useActualizarPerfil, useYo } from '../lib/queries'
import { fechaCorta, nombreCorto } from '../lib/format'
import { AlertaError, Avatar, Boton, Campo, Consulta, Encabezado, Seccion } from '../components/ui'
import { datosDeFormulario } from '../lib/forms'
import { useAviso } from '../components/aviso-context'

export default function Perfil() {
  const yo = useYo()
  const actualizar = useActualizarPerfil()
  const { actualizarUsuario, cerrarSesion } = useAuth()
  const avisar = useAviso()
  const campos = erroresPorCampo(actualizar.error)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    actualizar.mutate(datosDeFormulario(e.currentTarget), {
      onSuccess: (u) => { actualizarUsuario(u); avisar('Cambios guardados') },
    })
  }

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mi perfil" />
      <Consulta q={yo}>
        {(u) => (
          <>
            <div className="pc-card">
              <div className="pc-card__cabeza">
                <Avatar nombre={`${nombreCorto(u.nombres)} ${u.apellidos}`} tamano="lg" />
                <div className="pc-card__cabeza-texto">
                  <div className="pc-card__titulo">{u.nombres} {u.apellidos}</div>
                  <div className="pc-card__meta">{u.correo}</div>
                  <div className="pc-card__meta">
                    {u.tipo_documento} <span className="pc-numerico">{u.numero_documento}</span>, miembro desde {fechaCorta(u.fecha_registro)}
                  </div>
                </div>
              </div>
            </div>
            <Seccion titulo="Datos de contacto">
              <form className="pc-card pc-form" onSubmit={enviar}>
                <AlertaError error={actualizar.error} titulo="No se pudo guardar" />
                <div className="pc-form__fila">
                  <Campo label="Nombres" name="nombres" defaultValue={u.nombres} maxLength={60} error={campos.nombres} />
                  <Campo label="Apellidos" name="apellidos" defaultValue={u.apellidos} maxLength={60} error={campos.apellidos} />
                </div>
                <Campo label="Celular" name="telefono" type="tel" defaultValue={u.telefono} minLength={7} maxLength={15} error={campos.telefono} />
                <Campo label="Dirección" name="direccion" defaultValue={u.direccion} maxLength={150} error={campos.direccion} />
                <Campo label="Ciudad" name="ciudad" defaultValue={u.ciudad} maxLength={60} error={campos.ciudad} />
                <p className="pc-campo__ayuda">El correo y el documento no se pueden cambiar desde la app.</p>
                <Boton type="submit" bloque cargando={actualizar.isPending}>Guardar cambios</Boton>
              </form>
            </Seccion>
            <Boton variante="secondary" icono={LogOut} className="pc-alinear-inicio" onClick={cerrarSesion}>Cerrar sesión</Boton>
          </>
        )}
      </Consulta>
    </div>
  )
}
