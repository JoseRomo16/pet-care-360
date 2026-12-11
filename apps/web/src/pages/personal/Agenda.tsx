import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarCheck, CheckCircle2, ChevronRight, ClipboardPlus, Clock, MapPin, Navigation, UserX } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useCambiarEstadoCita, useCita, useCitas, useRegistrarTratamiento } from '../../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaCorta, fechaLarga, hora, horaPartes, hoyISO, mesCorto, nombreCorto, sumarDias } from '../../lib/format'
import { ApiError, erroresPorCampo } from '../../lib/api'
import type { Cita, CitaDetalle } from '../../lib/types'
import { AlertaError, AreaTexto, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'

/** Búsqueda en Google Maps (la cita no trae ciudad: se acota a Colombia), igual que en la ficha. */
const urlMapa = (direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${direccion}, Colombia`)}`

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Acciones a una mano de la siguiente visita: llegar y, si falta, confirmar. El resto se hace en la visita. */
function AccionesSiguiente({ cita }: { cita: Cita }) {
  const estado = useCambiarEstadoCita(cita.id_cita)
  const avisar = useAviso()
  return (
    <div className="pc-ruta__acciones">
      <AlertaError error={estado.error} titulo="No se pudo confirmar" />
      <div className="pc-ruta__botones">
        {cita.direccion_atencion && (
          <a className="pc-btn pc-btn--secondary" href={urlMapa(cita.direccion_atencion)} target="_blank" rel="noopener noreferrer">
            <Navigation size={18} aria-hidden="true" />Cómo llegar<span className="pc-sr"> a la visita de {cita.mascota} (abre Google Maps en otra pestaña)</span>
          </a>
        )}
        {cita.estado === 'Programada' ? (
          <Boton icono={CalendarCheck} cargando={estado.isPending}
            onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Visita confirmada') })}>
            Confirmar<span className="pc-sr"> la visita de {cita.mascota}</span>
          </Boton>
        ) : (
          <BotonEnlace to={`/personal/citas/${cita.id_cita}`} icono={CheckCircle2}>Atender</BotonEnlace>
        )}
      </div>
    </div>
  )
}

/** Parada de la ruta: la hora manda (grande, tabular); la siguiente se tiñe y trae sus acciones. */
function Parada({ cita, siguiente }: { cita: Cita; siguiente: boolean }) {
  const { valor, sufijo } = horaPartes(cita.hora_inicio)
  const cerrada = cita.estado !== 'Programada' && cita.estado !== 'Confirmada'
  const clases = ['pc-ruta__parada', siguiente && 'pc-ruta__parada--siguiente', cerrada && 'pc-ruta__parada--cerrada'].filter(Boolean).join(' ')
  return (
    <li className={clases} aria-current={siguiente ? 'step' : undefined}>
      <Link to={`/personal/citas/${cita.id_cita}`} className="pc-fila pc-ruta__enlace">
        <span className="pc-ruta__hora">{valor}<small>{sufijo}</small></span>
        <span className="pc-fila__cuerpo">
          {siguiente && <span className="pc-ruta__siguiente">Siguiente</span>}
          <span className="pc-fila__titulo">{cita.servicio} para {cita.mascota}</span>
          <span className="pc-fila__meta pc-ruta__meta">
            <span><IconoEspecie especie={cita.especie} size={15} />{cita.especie}</span>
            <span><Clock size={15} aria-hidden="true" />Hasta {hora(cita.hora_fin)}</span>
            <span><MapPin size={15} aria-hidden="true" />{cita.direccion_atencion}</span>
          </span>
          <span className="pc-fila__estado"><ChipEstado estado={cita.estado} /></span>
        </span>
        <span className="pc-fila__fin">
          <span className="pc-fila__estado-lateral"><ChipEstado estado={cita.estado} /></span>
          <ChevronRight size={20} aria-hidden="true" />
        </span>
      </Link>
      {siguiente && <AccionesSiguiente cita={cita} />}
    </li>
  )
}

/** Resumen del día en texto llano: cuántas visitas y qué falta. */
function resumenDelDia(cs: Cita[], esHoy: boolean): string {
  const cuenta = (e: Cita['estado']) => cs.filter((c) => c.estado === e).length
  const partes = [`${plural(cs.length, 'visita', 'visitas')}${esHoy ? ' hoy' : ''}`]
  const porConfirmar = cuenta('Programada')
  const confirmadas = cuenta('Confirmada')
  const realizadas = cuenta('Realizada')
  if (porConfirmar) partes.push(`${porConfirmar} por confirmar`)
  if (confirmadas) partes.push(plural(confirmadas, 'confirmada', 'confirmadas'))
  if (realizadas) partes.push(plural(realizadas, 'realizada', 'realizadas'))
  return partes.join(', ')
}

/** Agenda del día (manual, pantalla 17): la ruta ordenada por hora, con la siguiente visita marcada. */
export default function Agenda() {
  const { usuario } = useAuth()
  const hoy = hoyISO()
  const [fecha, setFecha] = useState(hoy)
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => sumarDias(hoy, i - 1)), [hoy])
  const q = useCitas({ fecha })
  const tira = useRef<HTMLDivElement>(null)

  // El día elegido siempre queda a la vista en la tira (móvil estrecho).
  useEffect(() => {
    tira.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [fecha])

  const nombre = nombreCorto(usuario?.nombres ?? '')
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Agenda" sub={`${nombre ? `Hola, ${nombre}. ` : ''}Tus visitas de ${fechaLarga(fecha)}.`} />
      <div ref={tira} className="pc-dias" role="group" aria-label="Día de la agenda">
        {dias.map((d) => (
          <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d} aria-label={fechaLarga(d)} onClick={() => setFecha(d)}>
            <span>{d === hoy ? 'Hoy' : diaSemanaCorto(d)}</span><strong>{diaDelMes(d)}</strong><span>{mesCorto(d)}</span>
          </button>
        ))}
      </div>
      <Consulta q={q}>
        {(datos) => {
          if (datos.length === 0) {
            return <Vacio icono={CalendarCheck} titulo="Sin visitas este día" texto="Cuando un cliente agende contigo, la visita aparecerá aquí." />
          }
          const cs = [...datos].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
          // La siguiente es la primera visita abierta; en días pasados no hay «siguiente».
          const siguiente = fecha >= hoy ? cs.find((c) => c.estado === 'Programada' || c.estado === 'Confirmada') : undefined
          return (
            <section className="pc-ruta" aria-labelledby="ruta-resumen">
              <h2 id="ruta-resumen" className="pc-ruta__resumen">{resumenDelDia(cs, fecha === hoy)}</h2>
              <ol className="pc-lista pc-ruta__lista">
                {cs.map((c) => <Parada key={c.id_cita} cita={c} siguiente={c.id_cita === siguiente?.id_cita} />)}
              </ol>
            </section>
          )
        }}
      </Consulta>
    </div>
  )
}

function FormTratamiento({ cita, onListo }: { cita: CitaDetalle; onListo: () => void }) {
  const registrar = useRegistrarTratamiento(cita.id_cita)
  const avisar = useAviso()
  const campos = erroresPorCampo(registrar.error)
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    registrar.mutate(datosDeFormulario(e.currentTarget) as never, { onSuccess: () => { avisar('Tratamiento registrado'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={registrar.error} titulo="No se pudo registrar" />
      <Campo label="Tipo de tratamiento" name="tipo_tratamiento" defaultValue={cita.servicio.slice(0, 40)} maxLength={40} error={campos.tipo_tratamiento} />
      <AreaTexto label="Descripción" name="descripcion" maxLength={2000} placeholder="Qué se hizo y qué se encontró." error={campos.descripcion} />
      <div className="pc-form__fila">
        <Campo label="Medicamentos" name="medicamentos" opcional maxLength={255} />
        <Campo label="Dosis" name="dosis" opcional maxLength={100} />
      </div>
      <AreaTexto label="Recomendaciones para el propietario" name="recomendaciones" opcional maxLength={2000} />
      <Campo label="Próximo control" name="proximo_control" type="date" opcional min={hoyISO()} error={campos.proximo_control} />
      <Boton type="submit" bloque cargando={registrar.isPending}>Guardar tratamiento</Boton>
    </form>
  )
}

/** Atención de una visita (CU-03): confirmar → realizada → tratamiento; o no atendida. */
export function AtencionCita() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const estado = useCambiarEstadoCita(id)
  const avisar = useAviso()
  const [tratamiento, setTratamiento] = useState(false)
  const [ausente, setAusente] = useState(false)
  const volver = { to: '/personal', texto: 'Volver a la agenda' }

  return (
    <div className="pc-pantalla">
      {/* El encabezado (con su salida) se pinta también mientras carga o si falla. */}
      <Encabezado titulo={q.data?.servicio ?? (q.error instanceof ApiError && q.error.status === 404 ? 'Visita no encontrada' : 'Visita')} volver={volver} />
      <Consulta q={q}>
        {(c) => {
          const antesDeLaFecha = c.fecha > hoyISO()
          // Con acciones pendientes, la tarjeta baja a una barra fija al alcance del pulgar (móvil).
          const conAcciones = c.estado === 'Programada' || c.estado === 'Confirmada' || (c.estado === 'Realizada' && !c.tratamiento)
          return (
            <div className="pc-detalle pc-detalle--atencion">
              <div className="pc-detalle__principal">
                <FichaCita cita={c} />
              </div>
              <aside className={`pc-detalle__lateral pc-atencion${conAcciones ? ' pc-atencion--fija' : ''}`} aria-labelledby="atencion-titulo">
                <div className="pc-tarjeta pc-atencion__tarjeta">
                  <h2 id="atencion-titulo" className="pc-atencion__titulo">Atención</h2>
                  <AlertaError error={estado.error} />
                  {c.estado === 'Programada' && (
                    <>
                      <p className="pc-atencion__texto">La visita espera tu confirmación.</p>
                      <Boton variante="rol" bloque icono={CalendarCheck} cargando={estado.isPending}
                        onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Visita confirmada') })}>Confirmar visita</Boton>
                    </>
                  )}
                  {c.estado === 'Confirmada' && (
                    <>
                      {antesDeLaFecha && (
                        <p id="ayuda-realizada" className="pc-atencion__texto">Podrás marcarla como realizada a partir del día de la visita ({fechaCorta(c.fecha)}).</p>
                      )}
                      <div className="pc-atencion__botones">
                        <Boton variante="rol" icono={CheckCircle2} cargando={estado.isPending} disabled={antesDeLaFecha} aria-describedby={antesDeLaFecha ? 'ayuda-realizada' : undefined}
                          onClick={() => estado.mutate('Realizada', { onSuccess: () => { avisar('Visita marcada como realizada'); setTratamiento(true) } })}>
                          Marcar realizada
                        </Boton>
                        <Boton variante="secondary" icono={UserX} onClick={() => setAusente(true)}>No atendida</Boton>
                      </div>
                    </>
                  )}
                  {c.estado === 'Realizada' && !c.tratamiento && (
                    <>
                      <p className="pc-atencion__texto">Deja constancia de lo que hiciste y de las recomendaciones para el propietario.</p>
                      <Boton variante="rol" bloque icono={ClipboardPlus} onClick={() => setTratamiento(true)}>Registrar tratamiento</Boton>
                    </>
                  )}
                  {c.estado === 'Realizada' && c.tratamiento && (
                    <p className="pc-atencion__texto">Visita atendida. El tratamiento ya quedó en el historial de {c.mascota.nombre}.</p>
                  )}
                  {(c.estado === 'Cancelada' || c.estado === 'No atendida') && (
                    <p className="pc-atencion__texto">Esta visita está {c.estado.toLowerCase()}: no requiere acciones.</p>
                  )}
                </div>
              </aside>
              <Dialogo abierto={tratamiento} onCerrar={() => setTratamiento(false)} titulo={`Tratamiento de ${c.mascota.nombre}`}>
                <FormTratamiento cita={c} onListo={() => setTratamiento(false)} />
              </Dialogo>
              <Dialogo abierto={ausente} onCerrar={() => setAusente(false)} titulo="¿Marcar como no atendida?">
                <p className="pc-texto">Úsalo si nadie recibió la visita en la dirección indicada.</p>
                <div className="pc-dialogo__acciones">
                  <Boton variante="secondary" onClick={() => setAusente(false)}>Volver</Boton>
                  <Boton variante="destructive" cargando={estado.isPending}
                    onClick={() => estado.mutate('No atendida', { onSuccess: () => { setAusente(false); avisar('Visita marcada como no atendida') } })}>
                    Marcar no atendida
                  </Boton>
                </div>
              </Dialogo>
            </div>
          )
        }}
      </Consulta>
    </div>
  )
}
