import type { FormEvent } from 'react'
import { LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth-context'
import { erroresPorCampo } from '../lib/api'
import { useActualizarPerfil, useYo } from '../lib/queries'
import { usePerfil } from '../lib/perfil'
import { fechaCorta } from '../lib/format'
import { AlertaError, Boton, Campo, Consulta, Encabezado, Seccion } from '../components/ui'
import { datosDeFormulario } from '../lib/forms'
import { useAviso } from '../components/aviso-context'
import { FotoPerfil } from '../components/FotoPerfil'
import { Firma } from '../components/Firma'
import { SelectorCiudad } from '../components/SelectorCiudad'
import { ConsentimientosPerfil } from '../components/Consentimientos'
import { BotonTema } from '../components/BotonTema'
import { InstalarApp } from '../components/InstalarApp'
import { Contrasena, FichaProfesional, PreferenciasRol, Privacidad } from '../components/AjustesPerfil'
import type { Usuario } from '../lib/types'
import '../styles/perfil.css'

function DatosContacto({ u }: { u: Usuario }) {
  const actualizar = useActualizarPerfil()
  const { actualizarUsuario } = useAuth()
  const avisar = useAviso()
  const campos = erroresPorCampo(actualizar.error)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    actualizar.mutate(datosDeFormulario(e.currentTarget), {
      onSuccess: (nuevo) => { actualizarUsuario(nuevo); avisar('Cambios guardados') },
    })
  }

  return (
    <Seccion titulo="Datos de contacto">
      <form className="pc-card pc-form" onSubmit={enviar}>
        <AlertaError error={actualizar.error} titulo="No se pudo guardar" />
        <div className="pc-form__fila">
          <Campo label="Nombres" name="nombres" autoComplete="given-name" defaultValue={u.nombres} maxLength={60} error={campos.nombres} />
          <Campo label="Apellidos" name="apellidos" autoComplete="family-name" defaultValue={u.apellidos} maxLength={60} error={campos.apellidos} />
        </div>
        <Campo label="Celular" name="telefono" type="tel" autoComplete="tel-national" inputMode="tel" defaultValue={u.telefono} maxLength={30} error={campos.telefono}
          ayuda="10 dígitos que empiezan por 3, con o sin +57." />
        <Campo label="Dirección" name="direccion" autoComplete="street-address" defaultValue={u.direccion} maxLength={150} error={campos.direccion} />
        <SelectorCiudad valor={u.ciudad} error={campos.ciudad} />
        <p className="pc-campo__ayuda">El correo y el documento no se pueden cambiar desde la app.</p>
        <Boton type="submit" bloque cargando={actualizar.isPending}>Guardar cambios</Boton>
      </form>
    </Seccion>
  )
}

export default function Perfil() {
  const yo = useYo()
  const perfil = usePerfil()
  const { cerrarSesion } = useAuth()

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mi perfil" />
      <Consulta q={yo}>
        {(u) => (
          <>
            <div className="pc-card pc-perfil__cabeza">
              <FotoPerfil />
              <div className="pc-perfil__identidad">
                <div className="pc-card__titulo">{u.nombres} {u.apellidos}</div>
                <div className="pc-card__meta">{u.correo}</div>
                <div className="pc-card__meta">
                  {u.tipo_documento} <span className="pc-numerico">{u.numero_documento}</span>, miembro desde {fechaCorta(u.fecha_registro)}
                </div>
              </div>
            </div>
            <div className="pc-perfil">
              <div className="pc-perfil__columna">
                <DatosContacto u={u} />
                <Consulta q={perfil} filas={2}>
                  {(p) => <Contrasena correo={u.correo} usaGoogle={p.usa_google} />}
                </Consulta>
              </div>
              <div className="pc-perfil__columna">
                {perfil.data?.ficha && <FichaProfesional ficha={perfil.data.ficha} />}
                {perfil.data?.ficha?.cargo === 'Médico veterinario' && <Firma />}
                {perfil.data && <PreferenciasRol preferencias={perfil.data.preferencias} />}
                <Seccion titulo="Apariencia">
                  <div className="pc-card pc-apariencia">
                    <p className="pc-perfil__detalle">Elige el tema de la app. «Sistema» sigue el ajuste de tu dispositivo.</p>
                    <BotonTema variante="segmentado" />
                  </div>
                </Seccion>
                <InstalarApp />
                <ConsentimientosPerfil />
                <Privacidad usuario={u} />
              </div>
            </div>
            <Boton variante="secondary" icono={LogOut} className="pc-alinear-inicio" onClick={cerrarSesion}>Cerrar sesión</Boton>
          </>
        )}
      </Consulta>
    </div>
  )
}
