import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Dialog } from '@base-ui/react/dialog'
import { motion } from 'motion/react'
import { BotonTema } from '../../components/BotonTema'
import { Isotipo } from '../../components/ui'

const CAPITULOS = [
  { id: 'relato', texto: 'Cómo es' },
  { id: 'servicios', texto: 'Servicios' },
  { id: 'planes', texto: 'Planes' },
  { id: 'preguntas', texto: 'Preguntas' },
]

/** Capítulo que cruza la franja central de la pantalla. */
function useCapitulo() {
  const [activo, setActivo] = useState('')
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.isIntersecting) setActivo(e.target.id)
        else setActivo((a) => (a === e.target.id ? '' : a))
      }
    }, { rootMargin: '-45% 0px -50% 0px' })
    CAPITULOS.forEach((c) => { const el = document.getElementById(c.id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [])
  return activo
}

export function NavFlotante({ onReservar }: { onReservar: () => void }) {
  const activo = useCapitulo()
  const [menu, setMenu] = useState(false)
  return (
    <header className="e-nav">
      <a className="e-marca" href="#inicio"><Isotipo size={28} /><span>PetCare 360°</span></a>
      <nav className="e-nav__enlaces" aria-label="Capítulos">
        {CAPITULOS.map((c) => (
          <a key={c.id} href={`#${c.id}`} aria-current={activo === c.id ? 'location' : undefined}>
            {activo === c.id && <motion.i layoutId="e-capitulo" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span>{c.texto}</span>
          </a>
        ))}
      </nav>
      <div className="e-nav__acciones">
        <BotonTema className="e-icono" />
        <Link className="e-nav__acceso" to="/acceso">Iniciar sesión</Link>
        <button type="button" className="e-btn e-btn--terra e-btn--chico" onClick={onReservar}>Reservar</button>
        <Dialog.Root open={menu} onOpenChange={setMenu}>
          <Dialog.Trigger className="e-icono e-solo-angosto" aria-label="Abrir menú">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 8h16M4 16h16" /></svg>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="e-velo" />
            <Dialog.Popup className="e-menu">
              <Dialog.Title className="pc-sr">Menú</Dialog.Title>
              <Dialog.Close className="e-cerrar" aria-label="Cerrar menú">×</Dialog.Close>
              {CAPITULOS.map((c) => <a key={c.id} href={`#${c.id}`} onClick={() => setMenu(false)}>{c.texto}</a>)}
              <Link to="/acceso">Iniciar sesión</Link>
              <Link to="/registro">Crear cuenta</Link>
              <BotonTema conTexto />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </header>
  )
}
