import { useEffect, useId, useMemo, useRef } from 'react'
import { useDisponibilidad } from '../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaDeCalendario, fechaLarga, hoyISO, hora, mesCorto, sumarDias } from '../lib/format'
import type { Horario } from '../lib/types'
import { useConfiguracion } from '../lib/configuracion'
import { Alerta, Cargando, ErrorCarga } from './ui'

const DIAS_VISIBLES = 14

/** Por qué un día no ofrece horarios: lo que dice el API (festivo, hoy ya pasó, sin profesionales) o, si no, que se ocuparon. */
function mensajeSinHorarios(fecha: string, motivo: string | null | undefined, hayOcupados: boolean) {
  if (motivo?.startsWith('Hoy')) return 'Hoy ya no hay horarios disponibles, prueba mañana.'
  if (motivo?.startsWith('Festivo')) return `${motivo}. Ese día no atendemos, prueba con otro.`
  if (motivo) return `${motivo}. Prueba con otro día.`
  if (fecha === hoyISO()) return 'Hoy ya no hay horarios disponibles, prueba mañana.'
  return hayOcupados ? `Ya se ocuparon todos los horarios de ${fechaLarga(fecha)}. Prueba con otro día.` : `No hay horarios para ${fechaLarga(fecha)}. Prueba con otro día.`
}

/**
 * Elección de día y hora de una visita (la usan Agendar y Reprogramar). Es controlado: el padre
 * guarda `fecha` y `horario`. `excluirCita` hace que una cita que se está moviendo no ocupe su tramo.
 */
export function SelectorHorario({ idServicio, fecha, horario, onFecha, onHorario, excluirCita }: {
  idServicio: number
  fecha: string
  horario?: Horario
  onFecha: (f: string) => void
  onHorario: (h: Horario) => void
  excluirCita?: number
}) {
  // 14 días desde hoy; si el día elegido queda más allá (al reprogramar se abre en el día de la cita), la tira llega hasta él.
  const dias = useMemo(() => {
    const largo = Math.max(DIAS_VISIBLES, Math.round((fechaDeCalendario(fecha).getTime() - fechaDeCalendario(hoyISO()).getTime()) / 86_400_000) + 1)
    return Array.from({ length: largo }, (_, i) => sumarDias(hoyISO(), i))
  }, [fecha])
  const disp = useDisponibilidad(idServicio, fecha, excluirCita)
  const libres = disp.data?.horarios.filter((h) => h.disponible).length ?? 0
  const otroDia = disp.isPlaceholderData // lo que se ve es del día anterior hasta que llegue el elegido
  const fechaDatos = disp.data?.fecha ?? fecha
  const festivosApi = useConfiguracion().data?.festivos
  const festivos = useMemo(() => new Map(festivosApi?.map((f) => [f.fecha, f.nombre])), [festivosApi])
  const id = useId()
  const franjas = [
    { nombre: 'Mañana', horas: disp.data?.horarios.filter((h) => h.hora_inicio < '12:00') ?? [] },
    { nombre: 'Tarde', horas: disp.data?.horarios.filter((h) => h.hora_inicio >= '12:00') ?? [] },
  ]

  // Al reabrir el paso, el día ya elegido puede quedar fuera de la tira: se desplaza solo en horizontal.
  const tira = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const cuadro = requestAnimationFrame(() => {
      const t = tira.current
      const b = t?.querySelector('[aria-pressed="true"]')
      if (!t || !b) return
      const [marco, dia] = [t.getBoundingClientRect(), b.getBoundingClientRect()]
      if (dia.right > marco.right) t.scrollLeft += dia.left - marco.left - 16
    })
    return () => cancelAnimationFrame(cuadro)
  }, [])

  return (
    <>
      <div ref={tira} className="pc-dias pc-agendar__dias" role="group" aria-label="Día de la cita">
        {dias.map((d) => {
          const semana = d === hoyISO() ? 'Hoy' : diaSemanaCorto(d)
          const festivo = festivos.get(d)
          return (
            <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d}
              // El nombre empieza por lo que se ve (WCAG 2.5.3) y termina con la fecha completa.
              aria-label={`${semana} ${diaDelMes(d)} ${mesCorto(d)}${festivo ? ' Festivo' : ''}, ${fechaLarga(d)}`}
              aria-describedby={festivo ? `${id}-${d}` : undefined} onClick={() => onFecha(d)}>
              {/* Los espacios separan el texto visible tal como lo nombra el botón. */}
              <span>{semana}</span>{' '}
              <strong>{diaDelMes(d)}</strong>{' '}
              <span>{mesCorto(d)}</span>{' '}
              {festivo && <span className="pc-dia__festivo">Festivo</span>}
              {festivo && <span id={`${id}-${d}`} hidden>Festivo: {festivo}</span>}
            </button>
          )
        })}
      </div>
      {disp.isPending || (otroDia && libres === 0) ? <Cargando filas={2} etiqueta="Buscando horarios" /> : disp.error ? (
        <ErrorCarga error={disp.error} reintentar={() => void disp.refetch()} />
      ) : libres === 0 ? (
        <Alerta tipo="aviso">{mensajeSinHorarios(fecha, disp.data?.motivo_sin_horarios, (disp.data?.horarios.length ?? 0) > 0)}</Alerta>
      ) : (
        <>
          <p className="pc-texto pc-agendar__libres">
            <span className="pc-numerico">{libres}</span> {libres === 1 ? 'horario libre' : 'horarios libres'} para {fechaLarga(fechaDatos)}.
            {libres < (disp.data?.horarios.length ?? 0) ? ' Los tachados ya están ocupados.' : ''}
          </p>
          <div className="pc-franjas" role="group" aria-label="Hora de inicio" aria-busy={otroDia || undefined}>
            {franjas.map(({ nombre, horas }) => horas.length > 0 && (
              <div key={nombre} className="pc-franja" role="group" aria-labelledby={`${id}-${nombre}`}>
                <p className="pc-franja__titulo" id={`${id}-${nombre}`}>{nombre}</p>
                <div className="pc-horas">
                  {horas.map((h) => (
                    <button key={h.hora_inicio} type="button" className="pc-hora" disabled={!h.disponible}
                      aria-pressed={horario?.hora_inicio === h.hora_inicio}
                      aria-disabled={otroDia || undefined}
                      aria-label={`${hora(h.hora_inicio)}${h.disponible ? '' : ', ocupado'}`}
                      onClick={() => { if (!otroDia) onHorario(h) }}>
                      {hora(h.hora_inicio)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
