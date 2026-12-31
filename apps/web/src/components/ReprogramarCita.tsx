import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import type { CitaDetalle, Horario } from '../lib/types'
import { fechaLarga, hoyISO, hora, primerDiaAgendable } from '../lib/format'
import { useConfiguracion } from '../lib/configuracion'
import { useReprogramarCita } from '../lib/queries'
import { AlertaError, Boton, Dialogo } from './ui'
import { SelectorHorario } from './SelectorHorario'
import { useAviso } from './aviso-context'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)


/** Contenido del diálogo: se monta al abrir, así cada apertura empieza limpia. */
function Contenido({ cita, onCerrar }: { cita: CitaDetalle; onCerrar: () => void }) {
  const config = useConfiguracion().data
  // Se abre en el día en que ya está la cita (lo más común es moverla unas horas o un día, no llevarla a «hoy»). Si esa fecha
  // ya pasó, en el primer día en que aún cabe una visita con la anticipación mínima.
  const [elegido, setElegido] = useState<string>()
  const fecha = elegido ?? (cita.fecha >= hoyISO() ? cita.fecha : primerDiaAgendable(config?.cita_antelacion_min))
  const [horario, setHorario] = useState<Horario>()
  const reprogramar = useReprogramarCita(cita.id_cita)
  const qc = useQueryClient()
  const avisar = useAviso()

  function confirmar() {
    if (!horario) return
    reprogramar.mutate({ fecha, hora: horario.hora_inicio.slice(0, 5) }, {
      onSuccess: () => { onCerrar(); avisar('Cita reprogramada') },
      // Si el horario se ocupó mientras elegías, se actualiza la lista para elegir otro.
      onError: () => { setHorario(undefined); void qc.invalidateQueries({ queryKey: ['disponibilidad'] }) },
    })
  }

  return (
    <>
      <p className="pc-texto">
        Ahora: <strong>{mayus(fechaLarga(cita.fecha))}, {hora(cita.hora_inicio)}</strong> Elige el nuevo día y hora.
        {cita.estado === 'Confirmada' && ' La cita volverá a quedar por confirmar.'}
      </p>
      <SelectorHorario idServicio={cita.id_servicio} fecha={fecha} horario={horario} excluirCita={cita.id_cita}
        onFecha={(d) => { setElegido(d); setHorario(undefined) }} onHorario={setHorario} />
      <AlertaError error={reprogramar.error} titulo="No se pudo reprogramar" />
      {/* Pie fijo del diálogo: el resumen y «Confirmar» no dependen de dónde vaya la lista de horas. */}
      <div className="pc-reprogramar__pie">
        <div aria-live="polite" className="pc-texto">
          {horario && <>Nuevo horario: <strong>{mayus(fechaLarga(fecha))}, {hora(horario.hora_inicio)} a {hora(horario.hora_fin)}</strong></>}
        </div>
        <div className="pc-dialogo__acciones">
          <Boton variante="secondary" onClick={onCerrar}>Conservar horario</Boton>
          <Boton icono={CalendarClock} disabled={!horario} cargando={reprogramar.isPending} onClick={confirmar}>Confirmar nuevo horario</Boton>
        </div>
      </div>
    </>
  )
}

/** Botón «Reprogramar» y su diálogo de elección de horario (cliente y administrador). */
export function ReprogramarCita({ cita }: { cita: CitaDetalle }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Boton variante="secondary" bloque icono={CalendarClock} onClick={() => setAbierto(true)}>Reprogramar</Boton>
      <Dialogo abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Reprogramar cita">
        <Contenido cita={cita} onCerrar={() => setAbierto(false)} />
      </Dialogo>
    </>
  )
}
