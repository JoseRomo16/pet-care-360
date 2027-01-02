import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router'
import { CalendarCheck, CalendarX, Car, CheckCircle2, ChevronRight, ClipboardPlus, Clock, Ellipsis, FilePlus2, MapPin, Navigation, RefreshCw, UserX } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import {
  useCambiarEstadoCita, useCita, useCitas, useEnCamino, useHistorialMascota, useNoPuedoAtender, usePoliticas, useRegistrarTratamiento,
  useRetirarAviso,
} from '../../lib/queries'
import {
  diaDelMes, diaSemanaCorto, fechaFila, fechaLarga, hora, horaDeInstante, horaPartes, hoyISO, mesCorto, NOMBRE_ESPECIE, nombreCorto, sumarDias,
} from '../../lib/format'
import { useAhora } from '../../lib/useAhora'
import { leerPeso, PESO_MAXIMO_KG, useConfirmarPeso } from '../../lib/peso'
import { ApiError, erroresPorCampo } from '../../lib/api'
import { estadoVisible, lugarDeVisita, textoInstante, urlMapa, visitaYaEmpezo } from '../../lib/citas'
import type { Cita, CitaDetalle } from '../../lib/types'
import type { NuevoTratamiento } from '../../lib/queries'
import { esEstetica, textosAtencion } from '../../lib/atencion'
import { Alerta, AlertaError, AreaTexto, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Seccion, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { OTRA_VACUNA, nombreDeVacuna } from '../../lib/vacunas'
import { CampoVacuna } from './CampoVacuna'
import { DatosInformados } from './DatosInformados'
import { puedeVerHistoria } from '../../lib/salud'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { AlertaSalud, FichaCita } from '../../components/DetalleCita'
import { SaludCompacta } from '../cliente/Salud'
import '../../styles/salud.css'
import { useContextoAtencion, useFormulasMascota } from '../../lib/formulas'
import { usePerfil } from '../../lib/perfil'
import { Atencion } from './Atencion'
import { sinAtencionPorPasos } from './medicamentos'

/** Días que muestra la tira: los mismos 14 que el cliente puede elegir al agendar (más ayer, para cerrar lo pendiente). */
const DIAS_AGENDA = 14

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const MINUTOS_ETA = [10, 15, 20, 30, 45] as const

/** Solo una visita confirmada de hoy admite el aviso «en camino» (regla de la API). */
const puedeAvisarCamino = (c: Pick<Cita, 'estado' | 'fecha'>) => c.estado === 'Confirmada' && c.fecha === hoyISO()

type CitaEnCamino = Pick<Cita, 'id_cita' | 'estado' | 'fecha' | 'llegada_estimada'>

/** En cuánto llega (control segmentado) y confirmación: en línea en la Agenda, en un diálogo dentro de la visita. */
function FormEnCamino({ cita, mascota, onCancelar, onEnviado }: {
  cita: CitaEnCamino; mascota: string; onCancelar: () => void; onEnviado: () => void
}) {
  const enCamino = useEnCamino(cita.id_cita)
  const avisar = useAviso()
  const [minutos, setMinutos] = useState<number>(15)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    enCamino.mutate(minutos, {
      onSuccess: (c) => {
        onEnviado()
        avisar(c.llegada_estimada ? `Avisamos que llegas hacia las ${horaDeInstante(c.llegada_estimada)}` : 'Aviso enviado')
      },
    })
  }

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
        <Boton type="submit" icono={Car} cargando={enCamino.isPending}>{cita.llegada_estimada ? 'Actualizar aviso' : 'Enviar aviso'}</Boton>
        <Boton variante="secondary" onClick={onCancelar}>Cancelar</Boton>
      </div>
    </form>
  )
}

/**
 * «Voy en camino» en la Agenda: el profesional avisa y el cliente lo ve en vivo. Después muestra la hora estimada y permite
 * actualizarla.
 */
function EnCaminoAccion({ cita, mascota }: { cita: CitaEnCamino; mascota: string }) {
  const [eligiendo, setEligiendo] = useState(false)
  if (!puedeAvisarCamino(cita)) return null
  const llegada = cita.llegada_estimada

  if (eligiendo) return <FormEnCamino cita={cita} mascota={mascota} onCancelar={() => setEligiendo(false)} onEnviado={() => setEligiendo(false)} />

  if (llegada) {
    return (
      <div className="pc-eta pc-eta--enviado">
        <p className="pc-eta__estado" role="status">
          <Car size={18} aria-hidden="true" />
          <span>En camino, llegas hacia las <strong className="pc-numerico">{horaDeInstante(llegada)}</strong></span>
        </p>
        <Boton variante="secondary" icono={RefreshCw} onClick={() => setEligiendo(true)}>
          Actualizar hora<span className="pc-sr"> de llegada a la visita de {mascota}</span>
        </Boton>
      </div>
    )
  }

  return (
    <Boton icono={Car} className="pc-eta__iniciar" onClick={() => setEligiendo(true)}>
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
          <a className="pc-btn pc-btn--secondary" href={urlMapa(cita)} target="_blank" rel="noopener noreferrer">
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
            <span><IconoEspecie especie={cita.especie} size={15} />{NOMBRE_ESPECIE[cita.especie]}</span>
            <span><Clock size={15} aria-hidden="true" />Hasta {hora(cita.hora_fin)}</span>
            <span><MapPin size={15} aria-hidden="true" />{lugarDeVisita(cita)}</span>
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

/** Fila compacta de una visita (con su fecha) para las listas «Por confirmar» y «Próximas». */
function FilaVisita({ cita }: { cita: Cita }) {
  return (
    <li>
      <Link to={`/personal/citas/${cita.id_cita}`} className="pc-fila">
        <span className="pc-cita-fecha">
          <span className="pc-cita-fecha__sem">{fechaFila(cita.fecha).split(' ')[0]}</span>
          <span className="pc-cita-fecha__dia">{diaDelMes(cita.fecha)}</span>
          <span className="pc-cita-fecha__mes">{mesCorto(cita.fecha)}</span>
        </span>
        <span className="pc-fila__cuerpo">
          <span className="pc-fila__titulo">{cita.servicio} para {cita.mascota}</span>
          <span className="pc-fila__meta">
            <span className="pc-numerico">{hora(cita.hora_inicio)}</span>
            <span><IconoEspecie especie={cita.especie} size={15} />{NOMBRE_ESPECIE[cita.especie]}</span>
          </span>
          <span className="pc-fila__estado"><ChipEstado estado={estadoVisible(cita)} /></span>
        </span>
        <span className="pc-fila__fin">
          <span className="pc-fila__estado-lateral"><ChipEstado estado={estadoVisible(cita)} /></span>
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </li>
  )
}

const porFechaYHora = (a: Cita, b: Cita) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio)

/** Agenda (manual, pantalla 17): la ruta del día, 14 días a la vista y las listas «Por confirmar» y «Próximas». */
export default function Agenda() {
  const { usuario } = useAuth()
  const hoy = hoyISO()
  const [fecha, setFecha] = useState(hoy)
  const dias = useMemo(() => Array.from({ length: DIAS_AGENDA + 1 }, (_, i) => sumarDias(hoy, i - 1)), [hoy])
  // Una sola consulta cubre la tira (marcas), la ruta del día y «Próximas»; «Por confirmar» no mira la fecha.
  const rango = useCitas({ desde: dias[0], hasta: dias[dias.length - 1] })
  const sinConfirmar = useCitas({ estado: 'Programada' })
  const tira = useRef<HTMLDivElement>(null)

  // El día elegido siempre queda a la vista en la tira (móvil estrecho).
  useEffect(() => {
    tira.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [fecha])

  const abiertas = (rango.data ?? []).filter((c) => c.estado === 'Programada' || c.estado === 'Confirmada')
  const visitasPorDia = new Map<string, number>()
  abiertas.forEach((c) => visitasPorDia.set(c.fecha, (visitasPorDia.get(c.fecha) ?? 0) + 1))
  // Lo del día elegido ya está en la ruta de arriba y las Programadas en «Por confirmar»: las listas no repiten.
  const proximas = abiertas.filter((c) => c.estado === 'Confirmada' && c.fecha >= hoy && c.fecha !== fecha).sort(porFechaYHora)
  const porConfirmar = (sinConfirmar.data ?? []).filter((c) => c.fecha !== fecha).sort(porFechaYHora)

  const nombre = nombreCorto(usuario?.nombres ?? '')
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Agenda" sub={`${nombre ? `Hola, ${nombre}. ` : ''}Tus visitas de ${fechaLarga(fecha)}.`} />
      <div ref={tira} className="pc-dias" role="group" aria-label="Día de la agenda">
        {dias.map((d) => {
          const n = visitasPorDia.get(d) ?? 0
          return (
            <button key={d} type="button" className={`pc-dia${n > 0 ? ' pc-dia--con-visitas' : ''}`} aria-pressed={fecha === d} onClick={() => setFecha(d)}>
              {/* El nombre accesible empieza por el texto visible (WCAG 2.5.3) y añade la fecha completa y las visitas. */}
              <span>{d === hoy ? 'Hoy' : diaSemanaCorto(d)}</span><strong>{diaDelMes(d)}</strong><span>{mesCorto(d)}</span>
              {n > 0 && <span className="pc-dia__marca" aria-hidden="true" />}
              <span className="pc-sr">{d !== hoy && <>, {fechaLarga(d)}</>}{n > 0 ? `, ${plural(n, 'visita', 'visitas')}` : ''}</span>
            </button>
          )
        })}
      </div>
      <Consulta q={rango}>
        {(datos) => {
          const delDia = datos.filter((c) => c.fecha === fecha)
          if (delDia.length === 0) {
            return <Vacio icono={CalendarCheck} titulo="Sin visitas este día" texto="Cuando un cliente agende contigo, la visita aparecerá aquí." />
          }
          const cs = [...delDia].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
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
      {/* Toda visita futura asignada se alcanza desde aquí en un toque, sin importar el día. */}
      {porConfirmar.length > 0 && (
        <Seccion titulo={`Por confirmar (${porConfirmar.length})`}>
          <ul className="pc-lista">{porConfirmar.map((c) => <FilaVisita key={c.id_cita} cita={c} />)}</ul>
        </Seccion>
      )}
      {proximas.length > 0 && (
        <Seccion titulo={`Confirmadas · próximos ${DIAS_AGENDA} días`}>
          <ul className="pc-lista">{proximas.map((c) => <FilaVisita key={c.id_cita} cita={c} />)}</ul>
        </Seccion>
      )}
    </div>
  )
}

function FormTratamiento({ cita, onListo }: { cita: CitaDetalle; onListo: () => void }) {
  const registrar = useRegistrarTratamiento(cita.id_cita)
  const estetica = esEstetica(cita.categoria)
  const t = textosAtencion(cita.categoria)
  const avisar = useAviso()
  const campos = erroresPorCampo(registrar.error)
  const [errorPeso, setErrorPeso] = useState<string>()
  const confirmarPeso = useConfirmarPeso()
  // En una vacunación la vacuna se elige de una lista (QA P2-9); en lo demás, el tipo sigue siendo un texto.
  const esVacuna = /vacun/i.test(cita.servicio)
  const [vacuna, setVacuna] = useState<string>()
  const [otraVacuna, setOtraVacuna] = useState('')
  const [errorVacuna, setErrorVacuna] = useState<string>()
  // El control va después de la visita y, si esta se registra tarde, nunca en una fecha que ya pasó.
  const [diaSiguiente, hoy] = [sumarDias(cita.fecha, 1), hoyISO()]
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { peso_kg: pesoTexto, ...resto } = datosDeFormulario(e.currentTarget)
    const tipoVacuna = esVacuna ? nombreDeVacuna(vacuna ?? '', otraVacuna) : undefined
    if (esVacuna && !tipoVacuna) {
      setErrorVacuna(vacuna === OTRA_VACUNA ? 'Escribe el nombre de la vacuna.' : 'Elige la vacuna.')
      return
    }
    setErrorVacuna(undefined)
    const peso = leerPeso(pesoTexto)
    // Un peso imposible bloquea; uno poco común se guarda al enviarlo por segunda vez.
    const avisoPeso = peso.error ?? (peso.valor !== undefined ? confirmarPeso(peso.valor, cita.mascota.especie) : undefined)
    setErrorPeso(avisoPeso)
    if (avisoPeso) {
      e.currentTarget.querySelector<HTMLInputElement>('[name="peso_kg"]')?.focus()
      return
    }
    registrar.mutate({ ...(resto as unknown as NuevoTratamiento), ...(tipoVacuna ? { tipo_tratamiento: tipoVacuna } : {}), peso_kg: peso.valor },
      { onSuccess: () => { avisar(t.aviso); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      {/* La condición médica sigue a la vista mientras se registra lo que se hizo. */}
      <AlertaSalud mascota={cita.mascota} variante="lateral" />
      <AlertaError error={registrar.error} titulo="No se pudo registrar" />
      {esVacuna ? (
        <CampoVacuna idMascota={cita.id_mascota} nombreMascota={cita.mascota.nombre} especie={cita.mascota.especie} valor={vacuna} otra={otraVacuna}
          onValor={(v) => { setVacuna(v); setErrorVacuna(undefined) }} onOtra={setOtraVacuna} error={errorVacuna ?? campos.tipo_tratamiento} />
      ) : (
        <Campo label={t.tipo} name="tipo_tratamiento" defaultValue={cita.servicio.slice(0, 40)} maxLength={40} error={campos.tipo_tratamiento} />
      )}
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
        <Campo label="Peso (kg)" name="peso_kg" type="number" step="0.01" min="0.01" max={PESO_MAXIMO_KG} inputMode="decimal" opcional
          ayuda="Ej.: 12,5" error={errorPeso ?? campos.peso_kg} onInput={() => errorPeso && setErrorPeso(undefined)} />
        <Campo label={t.proximo} name="proximo_control" type="date" opcional min={diaSiguiente > hoy ? diaSiguiente : hoy} error={campos.proximo_control} />
      </div>
      <Boton type="submit" bloque cargando={registrar.isPending}>{t.guardar}</Boton>
    </form>
  )
}

/** Lo que el profesional necesita saber de la mascota al llegar: peso y vacunas. */
function SaludEnVisita({ cita }: { cita: CitaDetalle }) {
  const q = useHistorialMascota(cita.id_mascota, puedeVerHistoria(cita))
  if (q.isPending || q.error || !q.data) return null
  if (q.data.vacunas.length === 0 && q.data.vacunas_sin_fecha.length === 0 && q.data.pesos.length === 0 && q.data.tratamientos.length === 0) return null
  return (
    <Seccion titulo={`Salud de ${cita.mascota.nombre}`}>
      <SaludCompacta historial={q.data} nombre={cita.mascota.nombre} />
    </Seccion>
  )
}

/**
 * Diálogo de «No atendida»: pide llamar al cliente primero y exige la nota de lo ocurrido. La API decide desde cuándo y con
 * qué reglas; aquí solo se explica. Se monta al abrir, así cada apertura empieza con la nota vacía.
 */
function FormNoAtendida({ cita, activa, espera, cargando, error, onVolver, onConfirmar }: {
  cita: CitaDetalle; activa: boolean; espera: number; cargando: boolean; error: unknown
  onVolver: () => void; onConfirmar: (nota: string) => void
}) {
  const [nota, setNota] = useState('')
  const campos = erroresPorCampo(error)
  return (
    <form className="pc-form" onSubmit={(e) => { e.preventDefault(); onConfirmar(nota.trim()) }}>
      {activa ? (
        <>
          <p className="pc-texto">
            Antes de marcarla, <strong>llama al cliente</strong>
            {cita.cliente?.telefono && <> al <a className="pc-numerico" href={`tel:${cita.cliente.telefono.replace(/[^\d+]/g, '')}`}>{cita.cliente.telefono}</a></>}.
            Úsalo solo si llegaste a la dirección, esperaste {espera} minutos y nadie recibió la visita.
          </p>
          <Alerta tipo="aviso">
            <p>Quedará registrada como «cliente ausente»: según los Términos no se devuelve el pago y, si usaba un plan, el uso se descuenta.</p>
          </Alerta>
        </>
      ) : (
        <p className="pc-texto">Úsalo si nadie recibió la visita en la dirección indicada.</p>
      )}
      <AreaTexto label="¿Qué pasó?" name="nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} contador
        opcional={!activa} ayuda={activa ? 'Por ejemplo: a quién llamaste, a qué hora y qué respondieron.' : undefined} error={campos.nota} />
      <AlertaError error={error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" variante="destructive" cargando={cargando} disabled={activa && nota.trim() === ''}>Marcar no atendida</Boton>
      </div>
    </form>
  )
}

/**
 * «No puedo atenderla» (QA P2-3): avisa a la administración con un motivo. No cambia el estado ni avisa al cliente: la
 * administración decide si pasa la visita a otro profesional o la cancela. Se monta al abrir (cada apertura empieza vacía).
 */
function FormNoPuedo({ cita, formula, cargando, error, onVolver, onEnviar }: {
  cita: CitaDetalle; formula?: string; cargando: boolean; error: unknown; onVolver: () => void; onEnviar: (motivo: string) => void
}) {
  const [motivo, setMotivo] = useState('')
  const campos = erroresPorCampo(error)
  return (
    <form className="pc-form" onSubmit={(e) => { e.preventDefault(); onEnviar(motivo.trim()) }}>
      <p className="pc-texto">
        Avisamos a la administración para que reasigne la visita de <strong>{cita.mascota.nombre}</strong>.
        {' '}El cliente no recibe ningún aviso hasta que la administración decida; mientras tanto la visita sigue a tu nombre.
      </p>
      {formula && (
        <Alerta tipo="aviso">
          <p>Primero anula la fórmula <span className="pc-numerico">{formula}</span>, en «Fórmula». Mientras siga vigente, la administración no puede cambiar el profesional, reprogramar ni cancelar esta visita.</p>
        </Alerta>
      )}
      <AreaTexto label="¿Por qué no puedes atenderla?" name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
        maxLength={500} contador ayuda="Lo lee la administración. Mínimo 5 letras." error={campos.motivo} />
      <AlertaError error={error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" cargando={cargando} disabled={motivo.trim().length < 5}>Avisar a la administración</Boton>
      </div>
    </form>
  )
}

/**
 * Qué le dice la pantalla al profesional que ya avisó «no puedo atenderla», según el estado de la visita y si ya empezó. Programada:
 * confirmarla retira el aviso (y «Sí puedo atenderla» también). Confirmada: no hay nada que confirmar, así que el único camino es
 * «Sí puedo atenderla». Con la visita en marcha la app ya no retira el aviso: la API responde CITA_YA_INICIADA.
 */
function textoAvisoDelProfesional(estado: string, yaEmpezo: boolean): string {
  if (yaEmpezo) {
    return estado === 'Programada'
      ? 'La visita ya empezó. Si sí puedes atenderla, confírmala y se retira el aviso, o habla directamente con la administración.'
      : 'La visita ya empezó, así que ya no se puede retirar el aviso desde la app. Habla directamente con la administración.'
  }
  return estado === 'Programada'
    ? 'Si te cambia el plan y sí puedes, confírmala o pulsa «Sí puedo atenderla» y se retira el aviso.'
    : 'Si te cambia el plan y sí puedes, pulsa «Sí puedo atenderla»: la visita sigue confirmada y se retira el aviso.'
}

/** Atención de una visita (CU-03): confirmar → realizada → tratamiento; o no atendida. */
export function AtencionCita() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const estado = useCambiarEstadoCita(id)
  const politicas = usePoliticas().data
  const ahora = useAhora(15_000)
  const avisar = useAviso()
  // Qué atención está abierta. Se fija al abrir: guardar el tratamiento no cambia de pantalla a mitad de la emisión.
  const [atencion, setAtencion] = useState<'completa' | 'formula' | null>(null)
  // Solo un médico veterinario tiene este contexto (la API lo niega a los demás): decide la atención por pasos y «Formular».
  const contexto = useContextoAtencion(id, !!q.data && !esEstetica(q.data.categoria) && (q.data.estado === 'Confirmada' || q.data.estado === 'Realizada'))
  const puedeFormular = !!contexto.data?.puede_formular
  const [realizando, setRealizando] = useState(false)
  const [ausente, setAusente] = useState(false)
  const [declinando, setDeclinando] = useState(false)
  const [opciones, setOpciones] = useState(false)
  const [avisandoCamino, setAvisandoCamino] = useState(false)
  const botonMas = useRef<HTMLButtonElement>(null)
  /** De «Más opciones» a otra ventana: se cierra primero para que, al terminar, el foco vuelva a su botón. */
  function desdeOpciones(abrir: () => void) {
    flushSync(() => setOpciones(false))
    botonMas.current?.focus()
    abrir()
  }
  const noPuedo = useNoPuedoAtender(id)
  // La fórmula vigente de esta visita (solo la lee el veterinario): con ella, la administración no puede reasignarla.
  const esVeterinario = usePerfil().data?.ficha?.cargo === 'Médico veterinario'
  const formulaVigente = useFormulasMascota(q.data?.id_mascota ?? 0, esVeterinario && !!q.data).data
    ?.find((f) => f.id_cita === id && f.estado === 'Vigente')?.consecutivo
  const retirar = useRetirarAviso(id)
  const volver = { to: '/personal', texto: 'Volver a la agenda' }
  /** ¿Ya llegó el instante que fijó la API? (sin fecha: sin restricción). */
  const llego = (desde?: string | null) => !desde || ahora >= Date.parse(desde)

  return (
    <div className="pc-pantalla">
      {/* El encabezado (con su salida) se pinta también mientras carga o si falla. */}
      <Encabezado titulo={q.data?.servicio ?? (q.error instanceof ApiError && q.error.status === 404 ? 'Visita no encontrada' : 'Visita')} volver={volver} />
      <Consulta q={q}>
        {(c) => {
          const puedeRealizar = llego(c.realizable_desde)
          const puedeNoAtendida = llego(c.no_atendida_desde)
          // Con acciones pendientes, la tarjeta baja a una barra fija al alcance del pulgar (móvil).
          const conAcciones = c.estado === 'Programada' || c.estado === 'Confirmada' || (c.estado === 'Realizada' && !c.tratamiento)
          // La barra lleva solo la acción que toca ahora (B1); las demás quedan en «Más opciones».
          const avisaCamino = puedeAvisarCamino(c)
          const llegada = avisaCamino ? c.llegada_estimada : null
          const principal = puedeRealizar ? 'realizar' : avisaCamino && !llegada ? 'camino' : null
          const textoRealizar = c.realizable_desde ? `Podrás marcarla como realizada desde ${textoInstante(c.realizable_desde, ahora)}, la hora de inicio.` : ''
          const textoEnCamino = llegada && <>En camino, llegas hacia las <strong className="pc-numerico">{horaDeInstante(llegada)}</strong></>
          return (
            <div className="pc-detalle pc-detalle--atencion">
              <div className="pc-detalle__principal">
                {c.no_puede_en && (c.estado === 'Programada' || c.estado === 'Confirmada') && (
                  <Alerta tipo="aviso">
                    <p><strong>Avisaste que no puedes atenderla.</strong> {formulaVigente
                      ? <>La administración ya lo sabe, pero no puede reasignarla hasta que anules la fórmula <span className="pc-numerico">{formulaVigente}</span>.</>
                      : 'La administración ya lo sabe y reasignará la visita. No hace falta que hagas nada más.'} {textoAvisoDelProfesional(c.estado, visitaYaEmpezo(c.fecha, c.hora_inicio, ahora))}</p>
                    {c.no_puede_motivo && <p className="pc-texto">Tu motivo: «{c.no_puede_motivo}»</p>}
                    <AlertaError error={retirar.error} />
                    {!visitaYaEmpezo(c.fecha, c.hora_inicio, ahora) && (
                      <Boton variante="secondary" icono={CalendarCheck} cargando={retirar.isPending}
                        onClick={() => retirar.mutate(undefined, { onSuccess: () => avisar('Listo: sigues a cargo de la visita') })}>Sí puedo atenderla</Boton>
                    )}
                  </Alerta>
                )}
                <FichaCita cita={c} />
                <DatosInformados cita={c} />
                <SaludEnVisita cita={c} />
                {/* Avisar sirve para que la administración reasigne con tiempo: con la visita en marcha la API ya no lo admite. */}
                {!c.no_puede_en && (c.estado === 'Programada' || c.estado === 'Confirmada') && !visitaYaEmpezo(c.fecha, c.hora_inicio, ahora) && (
                  <Seccion titulo="¿No puedes atender esta visita?">
                    <div className="pc-tarjeta">
                      <p className="pc-texto">Avisa a la administración con tiempo para que la pase a otro profesional. El cliente no se entera hasta que se decida.</p>
                      <Boton variante="secondary" icono={CalendarX} onClick={() => setDeclinando(true)}>No puedo atenderla</Boton>
                    </div>
                  </Seccion>
                )}
              </div>
              <aside className={`pc-detalle__lateral pc-atencion${conAcciones ? ' pc-atencion--fija' : ''}`} aria-labelledby="atencion-titulo">
                <div className="pc-tarjeta pc-atencion__tarjeta">
                  <h2 id="atencion-titulo" className="pc-atencion__titulo">Atención</h2>
                  <AlertaError error={estado.error} />
                  {c.estado === 'Programada' && (
                    <>
                      <p className="pc-atencion__texto pc-atencion__guia">La visita espera tu confirmación.</p>
                      <Boton variante="rol" bloque icono={CalendarCheck} cargando={estado.isPending}
                        onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Visita confirmada') })}>Confirmar visita</Boton>
                    </>
                  )}
                  {c.estado === 'Confirmada' && (
                    <div className="pc-atencion__fila">
                      {principal === 'realizar' ? (
                        <Boton variante="rol" icono={CheckCircle2} onClick={() => setRealizando(true)}>Marcar realizada</Boton>
                      ) : principal === 'camino' ? (
                        <Boton variante="rol" icono={Car} onClick={() => setAvisandoCamino(true)}>
                          Voy en camino<span className="pc-sr"> a la visita de {c.mascota.nombre}</span>
                        </Boton>
                      ) : textoEnCamino ? (
                        <p className="pc-atencion__texto" role="status">{textoEnCamino}</p>
                      ) : (
                        <p className="pc-atencion__texto">{textoRealizar}</p>
                      )}
                      <button ref={botonMas} type="button" className="pc-btn pc-btn--secondary pc-atencion__mas" aria-label="Más opciones"
                        aria-haspopup="dialog" onClick={() => setOpciones(true)}>
                        <Ellipsis size={20} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {c.estado === 'Realizada' && !c.tratamiento && (
                    <>
                      <p className="pc-atencion__texto pc-atencion__guia">{textosAtencion(c.categoria).guia}</p>
                      <Boton variante="rol" bloque icono={ClipboardPlus} onClick={() => setAtencion('completa')}>{textosAtencion(c.categoria).registrar}</Boton>
                    </>
                  )}
                  {c.estado === 'Realizada' && c.tratamiento && (
                    <>
                      <p className="pc-atencion__texto">{textosAtencion(c.categoria).hecho(c.mascota.nombre)}</p>
                      {puedeFormular && <Boton variante="rol" bloque icono={FilePlus2} onClick={() => setAtencion('formula')}>Formular</Boton>}
                    </>
                  )}
                  {(c.estado === 'Cancelada' || c.estado === 'No atendida') && (
                    <p className="pc-atencion__texto">Esta visita quedó como {c.estado.toLowerCase()}: no requiere acciones.</p>
                  )}
                </div>
              </aside>
              <Dialogo abierto={opciones && c.estado === 'Confirmada'} onCerrar={() => setOpciones(false)} titulo="Más opciones">
                <div className="pc-atencion__opciones">
                  {avisaCamino && principal !== 'camino' && (
                    <>
                      {textoEnCamino && <p className="pc-atencion__texto">{textoEnCamino}</p>}
                      <Boton variante="secondary" bloque icono={llegada ? RefreshCw : Car} onClick={() => desdeOpciones(() => setAvisandoCamino(true))}>
                        {llegada ? 'Actualizar hora de llegada' : 'Voy en camino'}
                      </Boton>
                    </>
                  )}
                  {puedeFormular && (
                    <Boton variante="secondary" bloque icono={FilePlus2} onClick={() => desdeOpciones(() => setAtencion('formula'))}>Formular</Boton>
                  )}
                  {!puedeRealizar && (
                    <>
                      <Boton variante="secondary" bloque icono={CheckCircle2} disabled aria-describedby="ayuda-realizada">Marcar realizada</Boton>
                      <p id="ayuda-realizada" className="pc-atencion__texto">{textoRealizar}</p>
                    </>
                  )}
                  <Boton variante="secondary" bloque icono={UserX} disabled={!puedeNoAtendida} aria-describedby={!puedeNoAtendida ? 'ayuda-no-atendida' : undefined}
                    onClick={() => desdeOpciones(() => setAusente(true))}>No atendida</Boton>
                  {!puedeNoAtendida && c.no_atendida_desde && (
                    <p id="ayuda-no-atendida" className="pc-atencion__texto">No atendida: disponible desde <strong className="pc-numerico">{textoInstante(c.no_atendida_desde, ahora)}</strong></p>
                  )}
                </div>
              </Dialogo>
              <Dialogo abierto={avisandoCamino && avisaCamino} onCerrar={() => setAvisandoCamino(false)} titulo="Voy en camino">
                <FormEnCamino cita={c} mascota={c.mascota.nombre} onCancelar={() => setAvisandoCamino(false)}
                  onEnviado={() => {
                    setAvisandoCamino(false)
                    // El botón desde el que se abrió puede haber salido de la barra: el foco queda en «Más opciones».
                    window.setTimeout(() => botonMas.current?.focus())
                  }} />
              </Dialogo>
              {/* Es definitivo, avisa al cliente y suma a lo que se le paga al profesional: se confirma antes de enviarlo (B2). */}
              <Dialogo abierto={realizando} onCerrar={() => { setRealizando(false); estado.reset() }} titulo="¿Marcar como realizada?">
                <div className="pc-form">
                  <p className="pc-texto">Es definitivo y se avisa al cliente.</p>
                  <AlertaError error={estado.error} />
                  <div className="pc-dialogo__acciones">
                    <Boton variante="secondary" onClick={() => { setRealizando(false); estado.reset() }}>Volver</Boton>
                    <Boton cargando={estado.isPending}
                      onClick={() => estado.mutate('Realizada', { onSuccess: () => { setRealizando(false); avisar('Visita marcada como realizada'); setAtencion('completa') } })}>
                      Sí, marcar realizada
                    </Boton>
                  </div>
                </div>
              </Dialogo>
              <Dialogo abierto={atencion !== null} onCerrar={() => setAtencion(null)} completo={!esEstetica(c.categoria)}
                titulo={atencion === 'formula' ? `Fórmula para ${c.mascota.nombre}` : textosAtencion(c.categoria).titulo(c.mascota.nombre)}>
                {atencion === null ? null : !esEstetica(c.categoria) && contexto.data ? (
                  <Atencion cita={c} contexto={contexto.data} modo={atencion} onListo={() => setAtencion(null)} />
                ) : atencion === 'completa' && (esEstetica(c.categoria) || sinAtencionPorPasos(contexto.error)) ? (
                  <FormTratamiento cita={c} onListo={() => setAtencion(null)} />
                ) : (
                  <Consulta q={contexto} filas={3}>{() => null}</Consulta>
                )}
              </Dialogo>
              <Dialogo abierto={declinando} onCerrar={() => { setDeclinando(false); noPuedo.reset() }} titulo="No puedo atender esta visita">
                <FormNoPuedo cita={c} formula={formulaVigente} cargando={noPuedo.isPending} error={noPuedo.error} onVolver={() => { setDeclinando(false); noPuedo.reset() }}
                  onEnviar={(motivo) => noPuedo.mutate(motivo, { onSuccess: () => { setDeclinando(false); avisar('Avisamos a la administración') } })} />
              </Dialogo>
              <Dialogo abierto={ausente} onCerrar={() => { setAusente(false); estado.reset() }} titulo="¿Marcar como no atendida?">
                <FormNoAtendida cita={c} activa={politicas?.politica_no_atendida_activa ?? true} espera={politicas?.no_atendida_espera_min ?? 15}
                  cargando={estado.isPending} error={estado.error} onVolver={() => { setAusente(false); estado.reset() }}
                  onConfirmar={(nota) => estado.mutate({ estado: 'No atendida', nota: nota || undefined }, {
                    onSuccess: () => { setAusente(false); avisar('Visita marcada como no atendida') },
                  })} />
              </Dialogo>
            </div>
          )
        }}
      </Consulta>
    </div>
  )
}
