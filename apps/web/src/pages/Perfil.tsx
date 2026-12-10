import type { FormEvent } from 'react'
import { LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth-context'
import { erroresPorCampo } from '../lib/api'
import { useActualizarPerfil, useYo } from '../lib/queries'
import { fechaCorta, iniciales } from '../lib/format'
import { AlertaError, Boton, Campo, Consulta, Encabezado, Seccion } from '../components/ui'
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--pc-space-4)' }}>
              <span className="pc-avatar pc-avatar--persona pc-avatar--lg" aria-hidden="true">{iniciales(`${u.nombres} ${u.apellidos}`)}</span>
              <div>
                <div className="pc-tarjeta__titulo">{u.nombres} {u.apellidos}</div>
                <div className="pc-muted">{u.correo}</div>
                <div className="pc-muted" style={{ font: 'var(--pc-text-body-sm)' }}>
                  {u.tipo_documento} {u.numero_documento}, miembro desde {fechaCorta(u.fecha_registro)}
                </div>
              </div>
            </div>
            <Seccion titulo="Datos de contacto">
              <form className="pc-form" onSubmit={enviar}>
                <AlertaError error={actualizar.error} titulo="No se pudo guardar" />
                <div className="pc-form__fila">
                  <Campo label="Nombres" name="nombres" defaultValue={u.nombres} maxLength={60} error={campos.nombres} />
                  <Campo label="Apellidos" name="apellidos" defaultValue={u.apellidos} maxLength={60} error={campos.apellidos} />
                </div>
                <Campo label="Celular" name="telefono" type="tel" defaultValue={u.telefono} minLength={7} maxLength={15} error={campos.telefono} />
                <Campo label="Dirección" name="direccion" defaultValue={u.direccion} maxLength={150} error={campos.direccion} />
                <Campo label="Ciudad" name="ciudad" defaultValue={u.ciudad} maxLength={60} error={campos.ciudad} />
                <p className="pc-campo__ayuda">El correo y el documento no se pueden cambiar desde la app.</p>
                <Boton type="submit" cargando={actualizar.isPending}>Guardar cambios</Boton>
              </form>
            </Seccion>
            <Boton variante="secondary" icono={LogOut} onClick={cerrarSesion}>Cerrar sesión</Boton>
          </>
        )}
      </Consulta>
    </div>
  )
}
