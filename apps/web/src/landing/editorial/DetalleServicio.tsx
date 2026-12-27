import { Dialog } from '@base-ui/react/dialog'
import type { ServicioVista } from '../catalogo'

/** Detalle de un servicio en un diálogo. Se carga al abrir la primera tarjeta. */
export default function DetalleServicio({ servicio, onCerrar, onReservar }: { servicio: ServicioVista; onCerrar: () => void; onReservar: (nombre: string) => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onCerrar() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="e-velo" />
        <Dialog.Popup className="e-modal">
          <Dialog.Close className="e-cerrar" aria-label="Cerrar">×</Dialog.Close>
          <Dialog.Title className="e-modal__titulo">{servicio.nombre}</Dialog.Title>
          <Dialog.Description>{servicio.texto}</Dialog.Description>
          <p>{servicio.min} minutos · {servicio.quien} · <strong>{servicio.precio}</strong></p>
          <button type="button" className="e-btn e-btn--terra" onClick={() => { onCerrar(); onReservar(servicio.nombre) }}>Reservar este servicio</button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
