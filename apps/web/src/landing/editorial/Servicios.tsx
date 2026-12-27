import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Palabras } from '../ui/Movimiento'
import { TarjetaViva } from '../ui/TarjetaViva'
import type { ServicioVista } from '../catalogo'

export function Servicios({ servicios, onReservar, aviso }: { servicios: ServicioVista[]; onReservar: (nombre: string) => void; aviso: string }) {
  const [abierto, setAbierto] = useState<ServicioVista | null>(null)
  return (
    <section className="e-seccion" id="servicios" aria-labelledby="e-h-servicios">
      <div className="e-ancho">
        <h2 id="e-h-servicios" className="e-titulo"><Palabras texto="Lo que llega a tu casa" /></h2>
        <ul className="e-tarjetas">
          {servicios.map((s, i) => (
            <li key={s.id}>
              <TarjetaViva className={`e-tarjeta e-tarjeta--${i % 4}`}>
                <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(s)}>
                  <span className="e-rotulo">{s.min} min · {s.quien}</span>
                  <span className="e-tarjeta__nombre">{s.nombre}</span>
                  <span className="e-tarjeta__pie"><strong>{s.precio}</strong><span className="e-tarjeta__mas" aria-hidden="true">+</span></span>
                </button>
              </TarjetaViva>
            </li>
          ))}
        </ul>
        <p className="e-nota">Precios en pesos colombianos (COP).</p>
        <p className="e-nota" role="status">{aviso}</p>
      </div>
      <Dialog.Root open={abierto !== null} onOpenChange={(o) => { if (!o) setAbierto(null) }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="e-velo" />
          <Dialog.Popup className="e-modal">
            <Dialog.Close className="e-cerrar" aria-label="Cerrar">×</Dialog.Close>
            <Dialog.Title className="e-modal__titulo">{abierto?.nombre}</Dialog.Title>
            <Dialog.Description>{abierto?.texto}</Dialog.Description>
            <p>{abierto?.min} minutos · {abierto?.quien} · <strong>{abierto?.precio}</strong></p>
            <button type="button" className="e-btn e-btn--terra" onClick={() => { const n = abierto!.nombre; setAbierto(null); onReservar(n) }}>Reservar este servicio</button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  )
}
