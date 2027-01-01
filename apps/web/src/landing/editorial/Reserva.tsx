import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from '@base-ui/react/dialog'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { primerDiaAgendable } from '../../lib/format'
import { useConfiguracion } from '../../lib/configuracion'
import { listaLegible } from '../../lib/ciudades'
import { guardarPreferencia } from '../../lib/preferenciaReserva'
import type { ServicioVista } from '../catalogo'

// Franjas de 30 minutos, de 08:00 a 17:30.
const HORAS = Array.from({ length: 20 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

interface Props { abierta: boolean; inicial: string; servicios: ServicioVista[]; onCerrar: () => void }

function Formulario({ inicial, servicios, onCerrar }: Omit<Props, 'abierta'>) {
  const navegar = useNavigate()
  const [servicio, setServicio] = useState(inicial || servicios[0]?.nombre || '')
  const config = useConfiguracion().data
  // Primer día con atención y con cupo según la anticipación mínima de la API (nunca un festivo); lo que la persona
  // elija a mano se respeta.
  const sugerido = primerDiaAgendable(config?.cita_antelacion_min, undefined, config?.festivos)
  const [elegido, setElegido] = useState<string>()
  const fecha = elegido && elegido >= sugerido ? elegido : sugerido
  const [hora, setHora] = useState('09:00')

  function seguir(destino: '/registro' | '/acceso') {
    guardarPreferencia({ servicio, fecha, hora })
    onCerrar()
    navegar(destino, destino === '/acceso' ? { state: { desde: '/cliente/agendar' } } : undefined)
  }

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); seguir('/registro') }}>
      {config && <p className="e-nota" data-testid="reserva-cobertura">Atendemos en <strong>{listaLegible(config.ciudades)}</strong>.</p>}
      <p className="e-rotulo" id="e-l-servicio">Servicio</p>
      <RadioGroup className="e-opciones" aria-labelledby="e-l-servicio" value={servicio} onValueChange={(v) => setServicio(v as string)}>
        {servicios.map((s) => (
          <Radio.Root key={s.id} value={s.nombre} className="e-opcion">
            <span>{s.nombre}</span><small>{s.precio}</small>
          </Radio.Root>
        ))}
      </RadioGroup>
      <div className="e-campos">
        <label>Día<input type="date" required min={sugerido} value={fecha} onChange={(e) => setElegido(e.target.value)} /></label>
        <label>Hora preferida<select value={hora} onChange={(e) => setHora(e.target.value)}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select></label>
      </div>
      <p className="e-nota">Guardamos tu elección. Para confirmarla necesitas una cuenta y registrar a tu mascota; ahí verás los horarios disponibles.</p>
      <div className="e-fila">
        <button type="submit" className="e-btn e-btn--terra">Crear cuenta y continuar</button>
        <button type="button" className="e-btn e-btn--contorno" onClick={() => seguir('/acceso')}>Ya tengo cuenta</button>
      </div>
    </form>
  )
}

export function Reserva({ abierta, ...resto }: Props) {
  return (
    <Dialog.Root open={abierta} onOpenChange={(o) => { if (!o) resto.onCerrar() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="e-velo" />
        <Dialog.Popup className="e-modal">
          <Dialog.Close className="e-cerrar" aria-label="Cerrar">×</Dialog.Close>
          <Dialog.Title className="e-modal__titulo">Reserva tu visita</Dialog.Title>
          <Formulario {...resto} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
