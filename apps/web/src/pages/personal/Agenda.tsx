import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarCheck, CheckCircle2, ChevronRight, ClipboardPlus, MapPin, UserX } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useCambiarEstadoCita, useCita, useCitas, useRegistrarTratamiento } from '../../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaCorta, fechaLarga, horaPartes, hoyISO, mesCorto, nombreCorto, sumarDias } from '../../lib/format'
import { ApiError, erroresPorCampo } from '../../lib/api'
import type { Cita, CitaDetalle } from '../../lib/types'
import { AlertaError, AreaTexto, Boton, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Seccion, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { Visita } from '../../components/Visita'

/** Fila de la agenda: la hora manda (tabular) y la dirección se lee sin abrir la visita. */
function FilaAgenda({ cita, siguiente }: { cita: Cita; siguiente: boolean }) {
  const { valor, sufijo } = horaPartes(cita.hora_inicio)
  const cerrada = cita.estado !== 'Programada' && cita.estado !== 'Confirmada'
  const clases = ['pc-fila', 'pc-agenda__fila', siguiente && 'pc-agenda__fila--siguiente', cerrada && 'pc-agenda__fila--cerrada'].filter(Boolean).join(' ')
  return (
    <li>
      <Link to={`/personal/citas/${cita.id_cita}`} className={clases}
        aria-current={siguiente ? 'step' : undefined}>
        <span className="pc-agenda__hora">{valor}<small>{sufijo}</small></span>
        <span className="pc-fila__cuerpo">
          {siguiente && <span className="pc-agenda__marca">Siguiente</span>}
          <span className="pc-fila__titulo">{cita.servicio} para {cita.mascota}</span>
          <span className="pc-fila__meta">
            <span><IconoEspecie especie={cita.especie} size={15} />{cita.especie}</span>
            <span><MapPin size={15} aria-hidden="true" />{cita.direccion_atencion}</span>
          </span>
        </span>
        <span className="pc-fila__fin">
          <ChipEstado estado={cita.estado} />
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </li>
  )
}

/** Agenda del día (manual, pantalla 17): la siguiente visita arriba y el resto en orden. */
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
          const activas = cs.filter((c) => c.estado === 'Programada' || c.estado === 'Confirmada')
          const siguiente = activas[0]
          return (
            <>
              {siguiente && (
                <Visita to={`/personal/citas/${siguiente.id_cita}`} fecha={siguiente.fecha} horaInicio={siguiente.hora_inicio}
                  titulo={`${siguiente.servicio} para ${siguiente.mascota}`} detalle={siguiente.especie}
                  direccion={siguiente.direccion_atencion} accion="Abrir la visita" />
              )}
              {/* Si la única visita del día ya está arriba, la lista sería un duplicado. */}
              {!(cs.length === 1 && siguiente) && <Seccion titulo={`${cs.length} ${cs.length === 1 ? 'visita' : 'visitas'}, ${activas.length === 0 ? 'ninguna pendiente' : `${activas.length} ${activas.length === 1 ? 'pendiente' : 'pendientes'}`}`}>
                <ul className="pc-lista">
                  {cs.map((c) => <FilaAgenda key={c.id_cita} cita={c} siguiente={c.id_cita === siguiente?.id_cita} />)}
                </ul>
              </Seccion>}
            </>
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
          return (
            <div className="pc-detalle">
              <div className="pc-detalle__principal">
                <FichaCita cita={c} />
              </div>
              <aside className="pc-detalle__lateral" aria-label="Atención de la visita">
                <div className="pc-tarjeta pc-atencion">
                  <h2 className="pc-tarjeta__titulo">Atención</h2>
                  <AlertaError error={estado.error} />
                  {c.estado === 'Programada' && (
                    <>
                      <Boton variante="rol" bloque icono={CalendarCheck} cargando={estado.isPending}
                        onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Visita confirmada') })}>Confirmar visita</Boton>
                    </>
                  )}
                  {c.estado === 'Confirmada' && (
                    <>
                      {antesDeLaFecha && (
                        <p id="ayuda-realizada" className="pc-texto pc-muted">Podrás marcarla como realizada a partir del día de la visita ({fechaCorta(c.fecha)}).</p>
                      )}
                      <Boton variante="rol" bloque icono={CheckCircle2} cargando={estado.isPending} disabled={antesDeLaFecha} aria-describedby={antesDeLaFecha ? 'ayuda-realizada' : undefined}
                        onClick={() => estado.mutate('Realizada', { onSuccess: () => { avisar('Visita marcada como realizada'); setTratamiento(true) } })}>
                        Marcar como realizada
                      </Boton>
                      <Boton variante="secondary" bloque icono={UserX} onClick={() => setAusente(true)}>Marcar no atendida</Boton>
                    </>
                  )}
                  {c.estado === 'Realizada' && !c.tratamiento && (
                    <>
                      <p className="pc-texto pc-muted">Deja constancia de lo que hiciste y de las recomendaciones para el propietario.</p>
                      <Boton variante="rol" bloque icono={ClipboardPlus} onClick={() => setTratamiento(true)}>Registrar tratamiento</Boton>
                    </>
                  )}
                  {c.estado === 'Realizada' && c.tratamiento && (
                    <p className="pc-texto pc-muted">Visita atendida. El tratamiento ya quedó en el historial de {c.mascota.nombre}.</p>
                  )}
                  {(c.estado === 'Cancelada' || c.estado === 'No atendida') && (
                    <p className="pc-texto pc-muted">Esta visita está {c.estado.toLowerCase()}: no requiere acciones.</p>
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
