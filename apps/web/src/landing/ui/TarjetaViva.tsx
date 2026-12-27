// Tilt + spotlight adaptados de Motion Primitives (github.com/ibelick/motion-primitives, MIT,
// © 2024 ibelick), reescritos sin Tailwind y sin efecto en pantallas táctiles ni con movimiento reducido.
import { useRef, type PointerEvent, type ReactNode } from 'react'
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'

export function TarjetaViva({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const quieto = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 220, damping: 22 })
  const sy = useSpring(y, { stiffness: 220, damping: 22 })
  const rx = useTransform(sy, [-0.5, 0.5], [6, -6])
  const ry = useTransform(sx, [-0.5, 0.5], [-6, 6])
  const transform = useMotionTemplate`perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`

  function mover(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || quieto || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    x.set((e.clientX - r.left) / r.width - 0.5)
    y.set((e.clientY - r.top) / r.height - 0.5)
    ref.current.style.setProperty('--mx', `${e.clientX - r.left}px`)
    ref.current.style.setProperty('--my', `${e.clientY - r.top}px`)
  }

  return (
    <motion.div ref={ref} className={`e-viva ${className ?? ''}`} style={quieto ? undefined : { transform }}
      onPointerMove={mover} onPointerLeave={() => { x.set(0); y.set(0) }}>
      {children}
    </motion.div>
  )
}
