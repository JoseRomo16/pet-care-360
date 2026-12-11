import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CalendarDays, CalendarPlus, ChevronRight, ClipboardList, Pencil, PawPrint, Plus } from 'lucide-react'
import { useCitas, useDarDeBajaMascota, useGuardarMascota, useMascota, useMascotas, type MascotaEntrada } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { edad, fechaCorta } from '../../lib/format'
import type { Mascota } from '../../lib/types'
import {
  AlertaError, AreaTexto, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Pestanas, Seccion, Selector, Vacio,
} from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { FilaCita, IconoEspecie } from '../../components/Filas'
import { proximas } from '../../lib/citas'

export function ListaMascotas() {
  const q = useMascotas()
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mis mascotas" acciones={<BotonEnlace to="/cliente/mascotas/nueva" icono={Plus}>Registrar mascota</BotonEnlace>} />
      <Consulta q={q}>
        {(ms) => ms.length === 0 ? (
          <Vacio icono={PawPrint} titulo="Aún no has registrado mascotas"
            texto="Registra a tu perro, gato u otra mascota para agendar citas y ver su historial."
            accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
        ) : (
          <ul className="pc-lista">
            {ms.map((m) => (
              <li key={m.id_mascota}>
                <Link to={`/cliente/mascotas/${m.id_mascota}`} className="pc-fila">
                  <span className="pc-avatar"><IconoEspecie especie={m.especie} /></span>
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{m.nombre}</span>
                    <span className="pc-fila__meta">
                      <span>{m.raza ?? m.especie}</span>
                      {edad(m.fecha_nacimiento) && <span>{edad(m.fecha_nacimiento)}</span>}
                    </span>
                  </span>
                  <span className="pc-fila__fin"><ChevronRight size={18} aria-hidden="true" /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Consulta>
    </div>
  )
}

type PestanaMascota = 'proximas' | 'historial'
const PESTANAS_MASCOTA: { valor: PestanaMascota; texto: string }[] = [
  { valor: 'proximas', texto: 'Próximas' },
  { valor: 'historial', texto: 'Historial' },
]

export function DetalleMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  const citas = useCitas({ id_mascota: id })
  const [tab, setTab] = useState<PestanaMascota>('proximas')
  const [bajaAbierta, setBajaAbierta] = useState(false)
  const baja = useDarDeBajaMascota()
  const navegar = useNavigate()
  const avisar = useAviso()

  return (
    <div className="pc-pantalla">
      <Consulta q={q} volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>
        {(m) => (
          <>
            <Encabezado titulo={m.nombre} volver={{ to: '/cliente/mascotas', texto: 'Mis mascotas' }}
              sub={[m.especie, m.raza, edad(m.fecha_nacimiento)].filter(Boolean).join(', ')}
              acciones={<BotonEnlace to={`/cliente/mascotas/${id}/editar`} variante="secondary" icono={Pencil}>Editar</BotonEnlace>} />
            {m.estado === 'Activa' && (
              <BotonEnlace to={`/cliente/agendar?mascota=${id}`} icono={CalendarPlus} bloque>Programar cita para {m.nombre}</BotonEnlace>
            )}
            <div className="pc-detalle">
              <div className="pc-detalle__principal">
                <Seccion titulo="Visitas">
                  <Pestanas etiqueta={`Visitas de ${m.nombre}`} opciones={PESTANAS_MASCOTA} valor={tab} onCambiar={setTab}>
                    <Consulta q={citas}>
                      {(cs) => {
                        const prox = proximas(cs)
                        const ids = new Set(prox.map((c) => c.id_cita))
                        const hist = cs.filter((c) => !ids.has(c.id_cita))
                          .sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))
                        const lista = tab === 'proximas' ? prox : hist
                        if (lista.length > 0) {
                          return <ul className="pc-lista">{lista.map((c) => <FilaCita key={c.id_cita} cita={c} conMascota={false} to={`/cliente/citas/${c.id_cita}`} />)}</ul>
                        }
                        return tab === 'proximas'
                          ? <Vacio icono={CalendarDays} nivel="h3" titulo={`${m.nombre} no tiene visitas próximas`} />
                          : <Vacio icono={ClipboardList} nivel="h3" titulo="Sin historial todavía"
                              texto={`Aquí verás las visitas realizadas de ${m.nombre} y sus tratamientos.`} />
                      }}
                    </Consulta>
                  </Pestanas>
                </Seccion>
              </div>
              <div className="pc-detalle__lateral">
                <Seccion titulo="Ficha">
                  <div className="pc-tarjeta">
                    <dl className="pc-datos">
                      <dt>Sexo</dt><dd>{m.sexo === 'M' ? 'Macho' : 'Hembra'}</dd>
                      <dt>Nacimiento</dt><dd>{m.fecha_nacimiento ? fechaCorta(m.fecha_nacimiento) : 'Sin registrar'}</dd>
                      <dt>Peso</dt><dd>{m.peso_kg ? <span className="pc-numerico">{Number(m.peso_kg).toLocaleString('es-CO')} kg</span> : 'Sin registrar'}</dd>
                      <dt>Color</dt><dd>{m.color ?? 'Sin registrar'}</dd>
                      <dt>Esterilizado</dt><dd>{m.esterilizado ? 'Sí' : 'No'}</dd>
                      <dt>Condiciones</dt><dd>{m.condiciones_medicas ?? 'Ninguna registrada'}</dd>
                      <dt>Estado</dt><dd><ChipEstado estado={m.estado} /></dd>
                    </dl>
                    {m.estado === 'Activa' && (
                      <Boton variante="ghost" className="pc-mascota__baja" onClick={() => setBajaAbierta(true)}>
                        Dar de baja a {m.nombre}
                      </Boton>
                    )}
                  </div>
                </Seccion>
              </div>
            </div>
            <Dialogo abierto={bajaAbierta} onCerrar={() => setBajaAbierta(false)} titulo={`¿Dar de baja a ${m.nombre}?`}>
              <p className="pc-texto">Ya no aparecerá para agendar citas. Su historial se conserva.</p>
              <AlertaError error={baja.error} />
              <div className="pc-dialogo__acciones">
                <Boton variante="secondary" onClick={() => setBajaAbierta(false)}>Conservar</Boton>
                <Boton variante="destructive" cargando={baja.isPending} onClick={() => baja.mutate(id, {
                  onSuccess: () => { avisar(`${m.nombre} fue dado de baja`); navegar('/cliente/mascotas') },
                })}>Dar de baja</Boton>
              </div>
            </Dialogo>
          </>
        )}
      </Consulta>
    </div>
  )
}

function FormMascota({ inicial, id }: { inicial?: Mascota; id?: number }) {
  const guardar = useGuardarMascota(id)
  const navegar = useNavigate()
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    const body: MascotaEntrada = {
      nombre: d.nombre, especie: d.especie as Mascota['especie'], sexo: d.sexo as Mascota['sexo'],
      raza: d.raza, color: d.color, fecha_nacimiento: d.fecha_nacimiento, condiciones_medicas: d.condiciones_medicas,
      peso_kg: d.peso_kg ? Number(d.peso_kg.replace(',', '.')) : undefined,
      esterilizado: d.esterilizado === 'si',
    }
    // En edición se envían solo los campos con valor (PATCH parcial).
    Object.keys(body).forEach((k) => body[k as keyof MascotaEntrada] === undefined && delete body[k as keyof MascotaEntrada])
    guardar.mutate(body, {
      onSuccess: (m) => { avisar(id ? 'Cambios guardados' : `${m.nombre} quedó registrado`); navegar(`/cliente/mascotas/${m.id_mascota}`, { replace: true }) },
    })
  }

  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Campo label="Nombre" name="nombre" defaultValue={inicial?.nombre} maxLength={40} error={campos.nombre} />
      <div className="pc-form__fila">
        <Selector label="Especie" name="especie" defaultValue={inicial?.especie ?? 'Canino'}>
          <option value="Canino">Perro</option><option value="Felino">Gato</option><option value="Otro">Otra</option>
        </Selector>
        <Selector label="Sexo" name="sexo" defaultValue={inicial?.sexo ?? 'H'}>
          <option value="H">Hembra</option><option value="M">Macho</option>
        </Selector>
      </div>
      <div className="pc-form__fila">
        <Campo label="Raza" name="raza" opcional defaultValue={inicial?.raza ?? ''} maxLength={40} />
        <Campo label="Color" name="color" opcional defaultValue={inicial?.color ?? ''} maxLength={30} />
      </div>
      <div className="pc-form__fila">
        <Campo label="Fecha de nacimiento" name="fecha_nacimiento" type="date" opcional defaultValue={inicial?.fecha_nacimiento ?? ''} error={campos.fecha_nacimiento} />
        <Campo label="Peso (kg)" name="peso_kg" inputMode="decimal" opcional defaultValue={inicial?.peso_kg ? String(Number(inicial.peso_kg)) : ''}
          pattern="[0-9]+([.,][0-9]{1,2})?" error={campos.peso_kg} />
      </div>
      <Selector label="¿Está esterilizado?" name="esterilizado" defaultValue={inicial?.esterilizado ? 'si' : 'no'}>
        <option value="no">No</option><option value="si">Sí</option>
      </Selector>
      <AreaTexto label="Condiciones médicas" name="condiciones_medicas" opcional maxLength={1000}
        ayuda="Alergias, enfermedades o cuidados especiales que deba conocer el profesional." defaultValue={inicial?.condiciones_medicas ?? ''} />
      <Boton type="submit" bloque cargando={guardar.isPending}>{id ? 'Guardar cambios' : 'Registrar mascota'}</Boton>
    </form>
  )
}

export function NuevaMascota() {
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Registrar mascota" volver={{ to: '/cliente/mascotas', texto: 'Mis mascotas' }} />
      <FormMascota />
    </div>
  )
}

export function EditarMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Editar mascota" volver={{ to: `/cliente/mascotas/${id}`, texto: 'Volver' }} />
      <Consulta q={q} volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>{(m) => <FormMascota inicial={m} id={id} />}</Consulta>
    </div>
  )
}
