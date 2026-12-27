import { useRef, type PointerEvent, type ReactNode } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'

/** Cada palabra sube desde detrás de una máscara al entrar en pantalla. */
export function Palabras({ texto, retraso = 0 }: { texto: string; retraso?: number }) {
  const quieto = useReducedMotion()
  if (quieto) return <>{texto}</>
  return (
    <motion.span className="e-palabras" initial="abajo" whileInView="arriba" viewport={{ once: true, amount: 0.2 }}
      transition={{ delayChildren: retraso, staggerChildren: 0.07 }}>
      {texto.split(' ').map((p, i) => (
        <span key={i}>
          {i > 0 && ' '}
          <span className="e-mascara">
            <motion.span variants={{ abajo: { y: '115%' }, arriba: { y: 0 } }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>{p}</motion.span>
          </span>
        </span>
      ))}
    </motion.span>
  )
}

/** El contenido se deja atraer por el cursor. Solo con ratón. */
export function Iman({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const quieto = useReducedMotion()
  const x = useMotionValue(0), y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 180, damping: 14 }), sy = useSpring(y, { stiffness: 180, damping: 14 })
  function mover(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || quieto || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    x.set((e.clientX - r.left - r.width / 2) * 0.3)
    y.set((e.clientY - r.top - r.height / 2) * 0.4)
  }
  return (
    <motion.span ref={ref} className="e-iman" style={{ x: sx, y: sy }} onPointerMove={mover} onPointerLeave={() => { x.set(0); y.set(0) }}>
      {children}
    </motion.span>
  )
}
