import { useMemo } from 'react'
import { useDisponibilidad } from '../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaLarga, hoyISO, hora, mesCorto, sumarDias } from '../lib/format'
import type { Horario } from '../lib/types'
import { Alerta, Cargando, ErrorCarga } from './ui'

const DIAS_VISIBLES = 14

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
  const dias = useMemo(() => Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoyISO(), i)), [])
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
        <Alerta>No quedan horarios para {fechaLarga(fecha)}. Prueba con otro día.</Alerta>
      ) : (
        <>
          <p className="pc-texto pc-agendar__libres">
            <span className="pc-numerico">{libres}</span> horarios libres para {fechaLarga(fecha)}.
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
