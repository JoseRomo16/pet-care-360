import { useState, type FormEvent } from 'react'
import { Pencil, Search, UserPlus, Users } from 'lucide-react'
import { useGuardarPersonal, usePersonal, type PersonalEntrada } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { iniciales } from '../../lib/format'
import type { Cargo, Personal } from '../../lib/types'
import { AlertaError, Boton, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Selector, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'

const CARGOS: Cargo[] = ['Médico veterinario', 'Auxiliar', 'Estilista', 'Entrenador', 'Cuidador']

function FormPersonal({ p, onListo }: { p?: Personal; onListo: () => void }) {
  const guardar = useGuardarPersonal(p?.id_personal)
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  const [cargo, setCargo] = useState<Cargo>(p?.cargo ?? 'Médico veterinario')
  const [conCuenta, setConCuenta] = useState(true)
  const [consiente, setConsiente] = useState(false)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    const body: PersonalEntrada = p
      ? { telefono: d.telefono, zona_cobertura: d.zona_cobertura, cargo, tarjeta_profesional: d.tarjeta_profesional, estado: d.estado as Personal['estado'] }
      : {
          numero_documento: d.numero_documento, nombres: d.nombres, apellidos: d.apellidos, cargo, correo: d.correo,
          telefono: d.telefono, zona_cobertura: d.zona_cobertura, tarjeta_profesional: d.tarjeta_profesional,
          cuenta: conCuenta ? { contrasena: d.contrasena, direccion: d.direccion, ciudad: d.ciudad, autoriza_datos: consiente } : undefined,
        }
    Object.keys(body).forEach((k) => body[k as keyof PersonalEntrada] === undefined && delete body[k as keyof PersonalEntrada])
    guardar.mutate(body, { onSuccess: () => { avisar(p ? 'Cambios guardados' : 'Profesional creado'); onListo() } })
  }

  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      {!p && (
        <>
          <div className="pc-form__fila">
            <Campo label="Nombres" name="nombres" maxLength={60} error={campos.nombres} />
            <Campo label="Apellidos" name="apellidos" maxLength={60} error={campos.apellidos} />
          </div>
          <Campo label="Número de documento" name="numero_documento" inputMode="numeric" minLength={5} maxLength={20} error={campos.numero_documento} />
          <Campo label="Correo" name="correo" type="email" maxLength={100} error={campos.correo} />
        </>
      )}
      <Selector label="Cargo" value={cargo} onChange={(e) => setCargo(e.target.value as Cargo)}>
        {CARGOS.map((c) => <option key={c}>{c}</option>)}
      </Selector>
      <Campo label="Tarjeta profesional" name="tarjeta_profesional" opcional={cargo !== 'Médico veterinario'}
        defaultValue={p?.tarjeta_profesional ?? ''} maxLength={20} error={campos.tarjeta_profesional}
        ayuda={cargo === 'Médico veterinario' ? 'Obligatoria para médicos veterinarios.' : undefined} />
      <div className="pc-form__fila">
        <Campo label="Celular" name="telefono" type="tel" defaultValue={p?.telefono} minLength={7} maxLength={15} error={campos.telefono} />
        <Campo label="Zona de cobertura" name="zona_cobertura" opcional defaultValue={p?.zona_cobertura ?? ''} maxLength={60} />
      </div>
      {p ? (
        <Selector label="Estado" name="estado" defaultValue={p.estado}
          ayuda="Inactivo: deja de recibir citas y su cuenta no puede iniciar sesión.">
          <option>Disponible</option><option>Inactivo</option>
        </Selector>
      ) : (
        <>
          <label className="pc-check">
            <input type="checkbox" checked={conCuenta} onChange={(e) => setConCuenta(e.target.checked)} />
            <span className="pc-check__texto">Crear su cuenta de acceso para que vea su agenda en la app.</span>
          </label>
          {conCuenta && (
            <>
              <Campo label="Contraseña inicial" name="contrasena" type="password" autoComplete="new-password" minLength={8} maxLength={72}
                ayuda="Compártela por un canal seguro. Mínimo 8 caracteres, con letras y números." error={campos['cuenta.contrasena']} />
              <div className="pc-form__fila">
                <Campo label="Dirección" name="direccion" maxLength={150} />
                <Campo label="Ciudad" name="ciudad" maxLength={60} />
              </div>
              <label className="pc-check">
                <input type="checkbox" checked={consiente} onChange={(e) => setConsiente(e.target.checked)} required />
                <span className="pc-check__texto">El profesional autorizó el tratamiento de sus datos personales (Ley 1581 de 2012).</span>
              </label>
            </>
          )}
        </>
      )}
      <Boton type="submit" cargando={guardar.isPending}>{p ? 'Guardar cambios' : 'Crear profesional'}</Boton>
    </form>
  )
}

export default function PersonalAdmin() {
  const q = usePersonal()
  const [busqueda, setBusqueda] = useState('')
  const [edicion, setEdicion] = useState<{ p?: Personal } | null>(null)
  const filtro = busqueda.trim().toLowerCase()

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Personal" acciones={<Boton icono={UserPlus} onClick={() => setEdicion({})}>Nuevo</Boton>} />
      <div className="pc-campo" style={{ position: 'relative' }}>
        <label className="pc-sr" htmlFor="buscar-personal">Buscar por nombre o cargo</label>
        <Search size={18} aria-hidden="true" style={{ position: 'absolute', left: 12, top: 13, color: 'var(--pc-color-text-muted)' }} />
        <input id="buscar-personal" className="pc-campo__control" type="search" placeholder="Buscar por nombre o cargo"
          style={{ paddingLeft: 40 }} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>
      <Consulta q={q}>
        {(ps) => {
          const lista = ps.filter((p) => `${p.nombres} ${p.apellidos} ${p.cargo}`.toLowerCase().includes(filtro))
          if (lista.length === 0) return <Vacio icono={Users} titulo={ps.length ? 'Nadie coincide con la búsqueda' : 'Aún no hay profesionales'} />
          return (
            <ul className="pc-lista">
              {lista.map((p) => (
                <li key={p.id_personal} className="pc-fila">
                  <span className="pc-avatar pc-avatar--persona" aria-hidden="true">{iniciales(`${p.nombres} ${p.apellidos}`)}</span>
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{p.nombres} {p.apellidos}</span>
                    <span className="pc-fila__meta">
                      <span>{p.cargo}</span>{p.zona_cobertura && <span>{p.zona_cobertura}</span>}
                      <span>{p.tiene_cuenta ? 'Con acceso a la app' : 'Sin cuenta'}</span>
                    </span>
                  </span>
                  <span className="pc-fila__fin">
                    <ChipEstado estado={p.estado} />
                    <button type="button" className="pc-icon-btn" aria-label={`Editar a ${p.nombres} ${p.apellidos}`} onClick={() => setEdicion({ p })}>
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )
        }}
      </Consulta>
      <Dialogo abierto={!!edicion} onCerrar={() => setEdicion(null)}
        titulo={edicion?.p ? `${edicion.p.nombres} ${edicion.p.apellidos}` : 'Nuevo profesional'}>
        {edicion && <FormPersonal p={edicion.p} onListo={() => setEdicion(null)} />}
      </Dialogo>
    </div>
  )
}
