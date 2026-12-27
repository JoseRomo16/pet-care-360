import { Link } from 'react-router'
import { Dialog } from '@base-ui/react/dialog'
import { BotonTema } from '../../components/BotonTema'

/** Menú de la navegación flotante en pantallas angostas. Se carga al abrirlo por primera vez. */
export default function MenuMovil({ capitulos, onCerrar }: { capitulos: { id: string; texto: string }[]; onCerrar: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onCerrar() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="e-velo" />
        <Dialog.Popup className="e-menu">
          <Dialog.Title className="pc-sr">Menú</Dialog.Title>
          <Dialog.Close className="e-cerrar" aria-label="Cerrar menú">×</Dialog.Close>
          {capitulos.map((c) => <a key={c.id} href={`#${c.id}`} onClick={onCerrar}>{c.texto}</a>)}
          <Link to="/acceso">Iniciar sesión</Link>
          <Link to="/registro">Crear cuenta</Link>
          <BotonTema conTexto />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
