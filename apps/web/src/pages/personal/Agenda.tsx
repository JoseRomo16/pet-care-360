import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarCheck, Car, CheckCircle2, ChevronRight, ClipboardPlus, Clock, MapPin, Navigation, RefreshCw, UserX } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import {
  useCambiarEstadoCita, useCita, useCitas, useEnCamino, useHistorialMascota, useRegistrarTratamiento,
} from '../../lib/queries'
import {
  diaDelMes, diaSemanaCorto, fechaCorta, fechaLarga, hora, horaDeInstante, horaPartes, hoyISO, mesCorto, nombreCorto, sumarDias,
} from '../../lib/format'
import { ApiError, erroresPorCampo } from '../../lib/api'
import { estadoVisible } from '../../lib/citas'
import type { Cita, CitaDetalle } from '../../lib/types'
import type { NuevoTratamiento } from '../../lib/queries'
import { esEstetica, textosAtencion } from '../../lib/atencion'
import { AlertaError, AreaTexto, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Seccion, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { SaludCompacta } from '../cliente/Salud'
import '../../styles/salud.css'

/** Búsqueda en Google Maps (la cita no trae ciudad: se acota a Colombia), igual que en la ficha. */
const urlMapa = (direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${direccion}, Colombia`)}`

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const MINUTOS_ETA = [10, 15, 20, 30, 45] as const

/** Solo una visita confirmada de hoy admite el aviso «en camino» (regla de la API). */
const puedeAvisarCamino = (c: Pick<Cita, 'estado' | 'fecha'>) => c.estado === 'Confirmada' && c.fecha === hoyISO()

/**
 * «Voy en camino»: el profesional elige en cuánto llega (control segmentado) y confirma; el cliente
 * lo ve en vivo. Después muestra la hora estimada y permite actualizarla.
 */
function EnCaminoAccion({ cita, mascota, secundario = false }: {
  cita: Pick<Cita, 'id_cita' | 'estado' | 'fecha' | 'llegada_estimada'>; mascota: string
  /** En el panel de atención el botón cede el protagonismo a «Marcar realizada». */
  secundario?: boolean
}) {
  const enCamino = useEnCamino(cita.id_cita)
  const avisar = useAviso()
  const [eligiendo, setEligiendo] = useState(false)
  const [minutos, setMinutos] = useState<number>(15)
  if (!puedeAvisarCamino(cita)) return null
  const llegada = cita.llegada_estimada

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    enCamino.mutate(minutos, {
      onSuccess: (c) => {
        setEligiendo(false)
        avisar(c.llegada_estimada ? `Avisamos que llegas hacia las ${horaDeInstante(c.llegada_estimada)}` : 'Aviso enviado')
      },
    })
  }

  if (eligiendo) {
    return (
      <form className="pc-eta" onSubmit={enviar}>
        <AlertaError error={enCamino.error} titulo="No se pudo enviar el aviso" />
        <fieldset className="pc-eta__grupo">
          <legend className="pc-eta__pregunta">¿En cuánto llegas a la casa de {mascota}?</legend>
          <div className="pc-eta__opciones">
            {MINUTOS_ETA.map((m) => (
              <label key={m} className="pc-eta__opcion">
                <input type="radio" name="minutos" value={m} checked={minutos === m} onChange={() => setMinutos(m)} />
                <span><span className="pc-numerico">{m}</span> min</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="pc-eta__botones">
          <Boton type="submit" icono={Car} cargando={enCamino.isPending}>{llegada ? 'Actualizar aviso' : 'Enviar aviso'}</Boton>
          <Boton variante="secondary" onClick={() => { setEligiendo(false); enCamino.reset() }}>Cancelar</Boton>
        </div>
      </form>
    )
  }

  if (llegada) {
    return (
      <div className="pc-eta pc-eta--enviado">
        <p className="pc-eta__estado" role="status">
          <Car size={18} aria-hidden="true" />
          <span>En camino, llegas hacia las <strong className="pc-numerico">{horaDeInstante(llegada)}</strong></span>
        </p>
        <Boton variante="secondary" pequeno icono={RefreshCw} onClick={() => setEligiendo(true)}>
          Actualizar hora<span className="pc-sr"> de llegada a la visita de {mascota}</span>
        </Boton>
      </div>
    )
  }

  return (
    <Boton icono={Car} variante={secundario ? 'secondary' : 'primary'} className="pc-eta__iniciar" onClick={() => setEligiendo(true)}>
      Voy en camino<span className="pc-sr"> a la visita de {mascota}</span>
    </Boton>
  )
}

/** Acciones a una mano de la siguiente visita: avisar que va en camino, llegar y, si falta, confirmar. */
function AccionesSiguiente({ cita }: { cita: Cita }) {
  const estado = useCambiarEstadoCita(cita.id_cita)
  const avisar = useAviso()
  // Mientras no haya avisado, «Voy en camino» es la acción principal; «Atender» pasa a secundaria.
  const avisoPendiente = puedeAvisarCamino(cita) && !cita.llegada_estimada
  return (
    <div className="pc-ruta__acciones">
      <AlertaError error={estado.error} titulo="No se pudo confirmar" />
      <EnCaminoAccion cita={cita} mascota={cita.mascota} />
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
          <BotonEnlace to={`/personal/citas/${cita.id_cita}`} icono={CheckCircle2} variante={avisoPendiente ? 'secondary' : 'primary'}>Atender</BotonEnlace>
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
          <span className="pc-fila__estado"><ChipEstado estado={estadoVisible(cita)} /></span>
        </span>
        <span className="pc-fila__fin">
          <span className="pc-fila__estado-lateral"><ChipEstado estado={estadoVisible(cita)} /></span>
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
          <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d} onClick={() => setFecha(d)}>
            {/* El nombre accesible empieza por el texto visible (WCAG 2.5.3) y añade la fecha completa. */}
            <span>{d === hoy ? 'Hoy' : diaSemanaCorto(d)}</span><strong>{diaDelMes(d)}</strong><span>{mesCorto(d)}</span>
            {d !== hoy && <span className="pc-sr">, {fechaLarga(d)}</span>}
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

/** Valida el peso como la API: > 0, ≤ 200 y hasta 2 decimales. Devuelve el número o un mensaje. */
function leerPeso(texto?: string): { valor?: number; error?: string } {
  if (!texto) return {}
  const limpio = texto.replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return { error: 'Escribe el peso en kilos, con hasta dos decimales (ej.: 12,5).' }
  const valor = Number(limpio)
  if (valor <= 0 || valor > 200) return { error: 'El peso debe ser mayor que 0 y de máximo 200 kg.' }
  return { valor }
}

function FormTratamiento({ cita, onListo }: { cita: CitaDetalle; onListo: () => void }) {
  const registrar = useRegistrarTratamiento(cita.id_cita)
  const estetica = esEstetica(cita.categoria)
  const t = textosAtencion(cita.categoria)
  const avisar = useAviso()
  const campos = erroresPorCampo(registrar.error)
  const [errorPeso, setErrorPeso] = useState<string>()
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { peso_kg: pesoTexto, ...resto } = datosDeFormulario(e.currentTarget)
    const peso = leerPeso(pesoTexto)
    setErrorPeso(peso.error)
    if (peso.error) {
      e.currentTarget.querySelector<HTMLInputElement>('[name="peso_kg"]')?.focus()
      return
    }
    registrar.mutate({ ...(resto as unknown as NuevoTratamiento), peso_kg: peso.valor },
      { onSuccess: () => { avisar(t.aviso); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={registrar.error} titulo="No se pudo registrar" />
      <Campo label={t.tipo} name="tipo_tratamiento" defaultValue={cita.servicio.slice(0, 40)} maxLength={40} error={campos.tipo_tratamiento} />
      <AreaTexto label={t.descripcion} name="descripcion" maxLength={2000} placeholder={estetica ? 'Qué se le hizo a la mascota.' : 'Qué se hizo y qué se encontró.'} error={campos.descripcion} />
      {estetica ? (
        <Campo label={t.productos} name="medicamentos" opcional maxLength={255} />
      ) : (
        <div className="pc-form__fila">
          <Campo label={t.productos} name="medicamentos" opcional maxLength={255} />
          <Campo label="Dosis" name="dosis" opcional maxLength={100} />
        </div>
      )}
      <AreaTexto label={t.recomendaciones} name="recomendaciones" opcional maxLength={2000} />
      <div className="pc-form__fila">
        <Campo label="Peso (kg)" name="peso_kg" type="number" step="0.01" min="0.01" max="200" inputMode="decimal" opcional
          ayuda="Ej.: 12,5" error={errorPeso ?? campos.peso_kg} onInput={() => errorPeso && setErrorPeso(undefined)} />
        <Campo label={t.proximo} name="proximo_control" type="date" opcional min={hoyISO()} error={campos.proximo_control} />
      </div>
      <Boton type="submit" bloque cargando={registrar.isPending}>{t.guardar}</Boton>
    </form>
  )
}

/** Lo que el profesional necesita saber de la mascota al llegar: peso y vacunas. */
function SaludEnVisita({ cita }: { cita: CitaDetalle }) {
  const q = useHistorialMascota(cita.id_mascota)
  if (q.isPending || q.error || !q.data) return null
  if (q.data.vacunas.length === 0 && q.data.pesos.length === 0 && q.data.tratamientos.length === 0) return null
  return (
    <Seccion titulo={`Salud de ${cita.mascota.nombre}`}>
      <SaludCompacta historial={q.data} nombre={cita.mascota.nombre} />
    </Seccion>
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
                <SaludEnVisita cita={c} />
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
                      <EnCaminoAccion cita={c} mascota={c.mascota.nombre} secundario />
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
                      <p className="pc-atencion__texto">{textosAtencion(c.categoria).guia}</p>
                      <Boton variante="rol" bloque icono={ClipboardPlus} onClick={() => setTratamiento(true)}>{textosAtencion(c.categoria).registrar}</Boton>
                    </>
                  )}
                  {c.estado === 'Realizada' && c.tratamiento && (
                    <p className="pc-atencion__texto">{textosAtencion(c.categoria).hecho(c.mascota.nombre)}</p>
                  )}
                  {(c.estado === 'Cancelada' || c.estado === 'No atendida') && (
                    <p className="pc-atencion__texto">Esta visita está {c.estado.toLowerCase()}: no requiere acciones.</p>
                  )}
                </div>
              </aside>
              <Dialogo abierto={tratamiento} onCerrar={() => setTratamiento(false)} titulo={textosAtencion(c.categoria).titulo(c.mascota.nombre)}>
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
