import { useState, type FormEvent } from 'react'
import { Download, Mail } from 'lucide-react'
import { erroresPorCampo } from '../lib/api'
import { useCambiarContrasena, useDescargarDatos, useEnviarEnlaceContrasena, useGuardarPreferencias, type Preferencias, type ResumenPerfil } from '../lib/perfil'
import type { MedioPago, Usuario } from '../lib/types'
import { fechaCorta } from '../lib/format'
import { Alerta, AlertaError, Boton, Campo, Datos, Seccion, Selector } from './ui'
import { useAviso } from './aviso-context'
import { EnlacesLegales } from './EnlacesLegales'

export function Contrasena({ correo, usaGoogle }: { correo: string; usaGoogle: boolean }) {
  const cambiar = useCambiarContrasena()
  const enlace = useEnviarEnlaceContrasena()
  const avisar = useAviso()
  const [repetida, setRepetida] = useState<string>()
  const [nueva, setNueva] = useState('')
  const campos = erroresPorCampo(cambiar.error)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const d = new FormData(form)
    const nuevaClave = String(d.get('nueva'))
    if (nuevaClave !== d.get('confirmacion')) { setRepetida('Las contraseñas no coinciden'); return }
    setRepetida(undefined)
    cambiar.mutate({ actual: String(d.get('actual')), nueva: nuevaClave }, {
      onSuccess: () => { form.reset(); setNueva(''); avisar('Contraseña actualizada') },
    })
  }

  return (
    <Seccion titulo="Seguridad">
      <form className="pc-card pc-form" onSubmit={enviar}>
        <AlertaError error={cambiar.error} titulo="No se pudo cambiar la contraseña" />
        {usaGoogle && (
          <>
            <p className="pc-campo__ayuda">
              Tu cuenta está vinculada a Google. Si aún no tienes contraseña, te enviamos un enlace a tu correo para crearla.
            </p>
            <AlertaError error={enlace.error} titulo="No se pudo enviar el enlace" />
            {enlace.isSuccess
              ? <Alerta tipo="exito">Enviamos el enlace a {correo}. Vence en 30 minutos.</Alerta>
              : <Boton variante="secondary" icono={Mail} cargando={enlace.isPending} onClick={() => enlace.mutate(correo)}>Enviarme el enlace</Boton>}
          </>
        )}
        {/* Ayuda a los gestores de contraseñas a asociar la cuenta. */}
        <input type="email" autoComplete="username" value={correo} readOnly hidden />
        <Campo label="Contraseña actual" name="actual" type="password" autoComplete="current-password" error={campos.actual} />
        <Campo label="Nueva contraseña" name="nueva" type="password" autoComplete="new-password"
          value={nueva} onChange={(e) => setNueva(e.target.value)} requisitos={nueva} error={campos.nueva} />
        <Campo label="Repite la nueva contraseña" name="confirmacion" type="password" autoComplete="new-password" error={repetida} />
        <Boton type="submit" bloque cargando={cambiar.isPending}>Cambiar contraseña</Boton>
      </form>
    </Seccion>
  )
}

type Aviso = 'correo_recordatorio_cita' | 'correo_control_salud' | 'correo_agenda'

const AVISOS: { clave: Aviso; texto: string; detalle: string }[] = [
  { clave: 'correo_recordatorio_cita', texto: 'Recordatorios de citas', detalle: 'Antes de cada visita programada.' },
  { clave: 'correo_control_salud', texto: 'Controles y vacunas', detalle: 'Cuando se acerque un próximo control de tu mascota.' },
  { clave: 'correo_agenda', texto: 'Cambios en mi agenda', detalle: 'Citas nuevas o canceladas que te asignen.' },
]

// «Efectivo» no se ofrece: la app no cobra así (QA P3-8). La API lo sigue aceptando por si alguien ya lo tenía guardado.
const MEDIOS: { valor: MedioPago; texto: string }[] = [
  { valor: 'Tarjeta', texto: 'Tarjeta débito o crédito' },
  { valor: 'PSE', texto: 'PSE' },
  { valor: 'Otro', texto: 'Otro medio' },
]

/** Preferencias del rol: se guardan al cambiarlas. */
export function PreferenciasRol({ preferencias }: { preferencias: Preferencias }) {
  const guardar = useGuardarPreferencias()
  const avisar = useAviso()
  const cambiar = (body: Preferencias) => guardar.mutate(body, { onSuccess: () => avisar('Preferencia guardada') })
  // Mientras se guarda, se muestra el valor elegido.
  const valores = { ...preferencias, ...(guardar.isPending ? guardar.variables : {}) }
  const avisos = AVISOS.filter((a) => preferencias[a.clave] !== undefined)

  return (
    <>
      <AlertaError error={guardar.error} titulo="No se pudo guardar la preferencia" />
      {preferencias.medio_pago_preferido !== undefined && (
        <Seccion titulo="Pagos">
          <div className="pc-card">
            <Selector label="Medio de pago preferido" opcional value={MEDIOS.some((m) => m.valor === valores.medio_pago_preferido) ? valores.medio_pago_preferido! : ''}
              ayuda="Aparecerá elegido cuando contrates un plan."
              onChange={(e) => cambiar({ medio_pago_preferido: (e.target.value || null) as MedioPago | null })}>
              <option value="">Sin preferencia</option>
              {MEDIOS.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
            </Selector>
          </div>
        </Seccion>
      )}
      {avisos.length > 0 && (
        <Seccion titulo="Avisos por correo">
          <div className="pc-card">
            {avisos.map((a) => (
              <label key={a.clave} className="pc-check">
                <input type="checkbox" checked={!!valores[a.clave]} onChange={(e) => cambiar({ [a.clave]: e.target.checked })} />
                <span className="pc-check__texto">
                  <strong>{a.texto}</strong>
                  <span className="pc-perfil__detalle">{a.detalle}</span>
                </span>
              </label>
            ))}
            <p className="pc-campo__ayuda">
              Te los enviamos por correo según lo que elijas aquí; puedes cambiarlo cuando quieras.
              Los correos sobre tu cuenta (activación y recuperación) no se pueden desactivar.
            </p>
          </div>
        </Seccion>
      )}
    </>
  )
}

export function FichaProfesional({ ficha }: { ficha: NonNullable<ResumenPerfil['ficha']> }) {
  return (
    <Seccion titulo="Mi ficha profesional">
      <div className="pc-card">
        <Datos items={[
          { etiqueta: 'Cargo', valor: ficha.cargo },
          ...(ficha.tarjeta_profesional ? [{ etiqueta: 'Tarjeta profesional', valor: ficha.tarjeta_profesional }] : []),
          { etiqueta: 'Zona de cobertura', valor: ficha.zona_cobertura ?? 'Sin asignar' },
          { etiqueta: 'Empresa', valor: ficha.empresa ?? 'Independiente' },
          { etiqueta: 'Estado', valor: ficha.estado },
        ]} />
        <p className="pc-campo__ayuda">Para corregir estos datos, habla con la administración.</p>
      </div>
    </Seccion>
  )
}

export function Privacidad({ usuario }: { usuario: Usuario }) {
  const descargar = useDescargarDatos()

  function bajar() {
    descargar.mutate(undefined, {
      onSuccess: (datos) => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }))
        const a = document.createElement('a')
        a.href = url
        a.download = 'mis-datos-petcare360.json'
        a.click()
        URL.revokeObjectURL(url)
      },
    })
  }

  return (
    <Seccion titulo="Privacidad">
      <div className="pc-card">
        <p className="pc-texto">
          Autorizaste el tratamiento de tus datos personales (Ley 1581 de 2012) al crear tu cuenta
          el {fechaCorta(usuario.fecha_registro)}. Puedes descargar una copia de lo que guardamos sobre ti, con el historial de tus autorizaciones.
        </p>
        <AlertaError error={descargar.error} titulo="No se pudo generar la copia" />
        <Boton variante="secondary" icono={Download} cargando={descargar.isPending} onClick={bajar}>Descargar mis datos</Boton>
        <EnlacesLegales className="pc-legal-enlaces--inicio" />
      </div>
    </Seccion>
  )
}
