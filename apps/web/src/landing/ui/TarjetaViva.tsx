// Tilt + spotlight inspirados en Motion Primitives (github.com/ibelick/motion-primitives, MIT, © 2024 ibelick),
// reescritos con CSS y variables, sin librería de animación: sin efecto en pantallas táctiles ni con movimiento reducido.
import { useRef, type PointerEvent, type ReactNode } from 'react'
import { useQuieto } from './useQuieto'

export function TarjetaViva({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const quieto = useQuieto()

  function mover(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || quieto || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    const st = ref.current.style
    st.setProperty('--ry', `${x * 12}deg`)
    st.setProperty('--rx', `${-y * 12}deg`)
    st.setProperty('--mx', `${e.clientX - r.left}px`)
    st.setProperty('--my', `${e.clientY - r.top}px`)
  }
  function soltar() { ref.current?.style.setProperty('--rx', '0deg'); ref.current?.style.setProperty('--ry', '0deg') }

  return <div ref={ref} className={`e-viva ${className ?? ''}`} onPointerMove={mover} onPointerLeave={soltar}>{children}</div>
}
