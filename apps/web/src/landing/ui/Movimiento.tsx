import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useQuieto } from './useQuieto'

/** Cada palabra sube desde detrás de una máscara (CSS). `ya`: al montar; si no, al entrar en pantalla. */
export function Palabras({ texto, retraso = 0, ya = false }: { texto: string; retraso?: number; ya?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visto, setVisto] = useState(ya)
  useEffect(() => {
    if (ya || !ref.current || !('IntersectionObserver' in window)) { setVisto(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisto(true); io.disconnect() } }, { threshold: 0.2 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [ya])
  return (
    <span ref={ref} className={`e-palabras${visto ? ' e-palabras--ya' : ''}`}>
      {texto.split(' ').map((p, i) => (
        <span key={i}>
          {i > 0 && ' '}
          <span className="e-mascara"><span style={{ transitionDelay: `${retraso + i * 0.07}s` }}>{p}</span></span>
        </span>
      ))}
    </span>
  )
}

/** El contenido se deja atraer por el cursor. Solo con ratón y sin movimiento reducido. */
export function Iman({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const quieto = useQuieto()
  function mover(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || quieto || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    ref.current.style.setProperty('--ix', `${(e.clientX - r.left - r.width / 2) * 0.3}px`)
    ref.current.style.setProperty('--iy', `${(e.clientY - r.top - r.height / 2) * 0.4}px`)
  }
  function soltar() { ref.current?.style.setProperty('--ix', '0px'); ref.current?.style.setProperty('--iy', '0px') }
  return <span ref={ref} className="e-iman" onPointerMove={mover} onPointerLeave={soltar}>{children}</span>
}
