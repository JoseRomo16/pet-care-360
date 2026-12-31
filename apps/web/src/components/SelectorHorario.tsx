import { useMemo } from 'react'
import { useDisponibilidad } from '../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaDeCalendario, fechaLarga, hoyISO, hora, mesCorto, sumarDias } from '../lib/format'
import type { Horario } from '../lib/types'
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

  return (
    <>
      <div className="pc-dias pc-agendar__dias" role="group" aria-label="Día de la cita">
        {dias.map((d) => (
          <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d}
            aria-label={fechaLarga(d)} onClick={() => onFecha(d)}>
            <span>{d === hoyISO() ? 'Hoy' : diaSemanaCorto(d)}</span>
            <strong>{diaDelMes(d)}</strong>
            <span>{mesCorto(d)}</span>
          </button>
        ))}
      </div>
      {disp.isPending ? <Cargando filas={2} etiqueta="Buscando horarios" /> : disp.error ? (
        <ErrorCarga error={disp.error} reintentar={() => void disp.refetch()} />
      ) : libres === 0 ? (
        <Alerta tipo="aviso">{mensajeSinHorarios(fecha, disp.data?.motivo_sin_horarios, (disp.data?.horarios.length ?? 0) > 0)}</Alerta>
      ) : (
        <>
          <p className="pc-texto pc-agendar__libres">
            <span className="pc-numerico">{libres}</span> {libres === 1 ? 'horario libre' : 'horarios libres'} para {fechaLarga(fecha)}.
            {libres < (disp.data?.horarios.length ?? 0) ? ' Los tachados ya están ocupados.' : ''}
          </p>
          <div className="pc-horas" role="group" aria-label="Hora de inicio">
            {disp.data?.horarios.map((h) => (
              <button key={h.hora_inicio} type="button" className="pc-hora" disabled={!h.disponible}
                aria-pressed={horario?.hora_inicio === h.hora_inicio}
                aria-label={`${hora(h.hora_inicio)}${h.disponible ? '' : ', ocupado'}`}
                onClick={() => onHorario(h)}>
                {hora(h.hora_inicio)}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
