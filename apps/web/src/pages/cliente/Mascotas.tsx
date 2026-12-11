import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarDays, CalendarPlus, ChevronRight, ClipboardList, Pencil, PawPrint, Plus } from 'lucide-react'
import { useCitas, useDarDeBajaMascota, useGuardarMascota, useMascota, useMascotas, type MascotaEntrada } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { edad, fechaCorta, hora } from '../../lib/format'
import type { Cita, Mascota } from '../../lib/types'
import {
  AlertaError, AreaTexto, Avatar, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Datos, Dialogo, Encabezado, EventoTiempo,
  LineaTiempo, Seccion, Selector, Vacio,
} from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { proximas } from '../../lib/citas'
import { FilaCitaCliente } from './Citas'

const ESPECIE: Record<Mascota['especie'], string> = { Canino: 'Perro', Felino: 'Gato', Otro: 'Otra especie' }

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
                  <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{m.nombre}</span>
                    <span className="pc-fila__meta">
                      <span>{m.raza ?? ESPECIE[m.especie]}</span>
                      {edad(m.fecha_nacimiento) && <span>{edad(m.fecha_nacimiento)}</span>}
                    </span>
                  </span>
                  <span className="pc-fila__fin">
                    {m.estado !== 'Activa' && <ChipEstado estado={m.estado} />}
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Consulta>
    </div>
  )
}

const TONO_HISTORIAL: Record<Cita['estado'], 'exito' | 'aviso' | 'peligro' | 'neutro'> = {
  Realizada: 'exito', 'No atendida': 'aviso', Cancelada: 'peligro', Programada: 'neutro', Confirmada: 'neutro',
}

/** Cabecera del perfil: avatar de la especie junto al nombre, como una ficha de salud. */
function CabeceraMascota({ m }: { m: Mascota }) {
  useEffect(() => { document.title = `${m.nombre} · PetCare 360°` }, [m.nombre])
  const sobre = [ESPECIE[m.especie], m.raza, edad(m.fecha_nacimiento)].filter(Boolean).join(', ')
  return (
    <header className="pc-encabezado">
      <Link className="pc-volver" to="/cliente/mascotas"><ArrowLeft size={18} aria-hidden="true" />Mis mascotas</Link>
      <div className="pc-perfil-mascota">
        <Avatar tamano="lg"><IconoEspecie especie={m.especie} size={28} /></Avatar>
        <div className="pc-perfil-mascota__texto">
          <h1 className="pc-encabezado__titulo">{m.nombre}</h1>
          <p className="pc-encabezado__sub">{sobre}</p>
        </div>
        {m.estado !== 'Activa' && <ChipEstado estado={m.estado} />}
      </div>
    </header>
  )
}

export function DetalleMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  const citas = useCitas({ id_mascota: id })
  const [bajaAbierta, setBajaAbierta] = useState(false)
  const baja = useDarDeBajaMascota()
  const navegar = useNavigate()
  const avisar = useAviso()

  return (
    <div className="pc-pantalla">
      <Consulta q={q} volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>
        {(m) => (
          <>
            <CabeceraMascota m={m} />
            <div className="pc-acciones">
              {m.estado === 'Activa' && (
                <BotonEnlace to={`/cliente/agendar?mascota=${id}`} icono={CalendarPlus}>Programar cita</BotonEnlace>
              )}
              <BotonEnlace to={`/cliente/mascotas/${id}/editar`} variante="secondary" icono={Pencil}>Editar</BotonEnlace>
            </div>

            <div className="pc-mascota-cuerpo">
              <div className="pc-mascota-cuerpo__proximas">
                <Seccion titulo="Próximas visitas">
                  <Consulta q={citas} filas={1}>
                    {(cs) => {
                      const prox = proximas(cs)
                      return prox.length > 0
                        ? <ul className="pc-lista">{prox.map((c) => <FilaCitaCliente key={c.id_cita} cita={c} conMascota={false} />)}</ul>
                        : <Vacio icono={CalendarDays} nivel="h3" titulo={`${m.nombre} no tiene visitas próximas`} />
                    }}
                  </Consulta>
                </Seccion>
              </div>

              <div className="pc-mascota-cuerpo__ficha">
                <Seccion titulo="Ficha">
                  <div className="pc-tarjeta pc-datos-en-linea">
                    <Datos items={[
                      { etiqueta: 'Sexo', valor: m.sexo === 'M' ? 'Macho' : 'Hembra' },
                      { etiqueta: 'Nacimiento', valor: m.fecha_nacimiento ? fechaCorta(m.fecha_nacimiento) : 'Sin registrar' },
                      { etiqueta: 'Peso', valor: m.peso_kg ? `${Number(m.peso_kg).toLocaleString('es-CO')} kg` : 'Sin registrar' },
                      { etiqueta: 'Color', valor: m.color ?? 'Sin registrar' },
                      { etiqueta: 'Esterilizado', valor: m.esterilizado ? 'Sí' : 'No' },
                      { etiqueta: 'Estado', valor: <ChipEstado estado={m.estado} /> },
                    ]} />
                    <div className="pc-ficha-condiciones">
                      <span className="pc-ficha-condiciones__etiqueta">Condiciones médicas</span>
                      <p className="pc-texto">{m.condiciones_medicas ?? 'Ninguna registrada'}</p>
                    </div>
                  </div>
                  {m.estado === 'Activa' && (
                    <Boton variante="peligro" className="pc-alinear-inicio" onClick={() => setBajaAbierta(true)}>
                      Dar de baja a {m.nombre}
                    </Boton>
                  )}
                </Seccion>
              </div>

              <div className="pc-mascota-cuerpo__historial">
                <Seccion titulo="Historial de salud">
                  <Consulta q={citas} filas={2}>
                    {(cs) => {
                      const ids = new Set(proximas(cs).map((c) => c.id_cita))
                      const hist = cs.filter((c) => !ids.has(c.id_cita))
                        .sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))
                      if (hist.length === 0) {
                        return <Vacio icono={ClipboardList} nivel="h3" titulo="Sin historial todavía"
                          texto={`Aquí verás las visitas realizadas de ${m.nombre} y sus tratamientos.`} />
                      }
                      return (
                        <div className="pc-tarjeta">
                          <LineaTiempo etiqueta={`Historial de ${m.nombre}`}>
                            {hist.map((c) => (
                              <EventoTiempo key={c.id_cita} fecha={c.fecha} tono={TONO_HISTORIAL[c.estado]}
                                titulo={<Link className="pc-historial__enlace" to={`/cliente/citas/${c.id_cita}`}>{c.servicio}</Link>}
                                detalle={`Con ${c.personal}`}
                                meta={<span className="pc-numerico">{hora(c.hora_inicio)}</span>}>
                                {c.estado !== 'Realizada' && <ChipEstado estado={c.estado} />}
                              </EventoTiempo>
                            ))}
                          </LineaTiempo>
                        </div>
                      )
                    }}
                  </Consulta>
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
      <Selector label="Especie" name="especie" defaultValue={inicial?.especie ?? 'Canino'}>
        <option value="Canino">Perro</option><option value="Felino">Gato</option><option value="Otro">Otra</option>
      </Selector>
      <Selector label="Sexo" name="sexo" defaultValue={inicial?.sexo ?? 'H'}>
        <option value="H">Hembra</option><option value="M">Macho</option>
      </Selector>
      <Campo label="Raza" name="raza" opcional defaultValue={inicial?.raza ?? ''} maxLength={40} />
      <Campo label="Color" name="color" opcional defaultValue={inicial?.color ?? ''} maxLength={30} />
      <Campo label="Fecha de nacimiento" name="fecha_nacimiento" type="date" opcional defaultValue={inicial?.fecha_nacimiento ?? ''} error={campos.fecha_nacimiento} />
      <Campo label="Peso (kg)" name="peso_kg" inputMode="decimal" opcional defaultValue={inicial?.peso_kg ? String(Number(inicial.peso_kg)) : ''}
        pattern="[0-9]+([.,][0-9]{1,2})?" ayuda="Ej.: 12,5" error={campos.peso_kg} />
      <Selector label="¿Está esterilizado?" name="esterilizado" defaultValue={inicial?.esterilizado ? 'si' : 'no'}>
        <option value="no">No</option><option value="si">Sí</option>
      </Selector>
      <AreaTexto label="Condiciones médicas" name="condiciones_medicas" opcional maxLength={1000}
        ayuda="Alergias, enfermedades o cuidados especiales que deba conocer el profesional." defaultValue={inicial?.condiciones_medicas ?? ''} />
      <div className="pc-barra-accion">
        <Boton type="submit" bloque cargando={guardar.isPending}>{id ? 'Guardar cambios' : 'Registrar mascota'}</Boton>
      </div>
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
