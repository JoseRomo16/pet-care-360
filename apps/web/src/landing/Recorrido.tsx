import { useEffect, useRef } from 'react'
import { Stethoscope, House } from 'lucide-react'

interface Paso { titulo: string; texto: string }

// Ola que pasa justo por el centro de cada columna (x = 125, 375, 625, 875 de 1000): ahí están los cuatro pasos.
const yOla = (x: number) => 50 + 24 * Math.sin(((x - 125) * Math.PI) / 250)
const TRAZO = Array.from({ length: 101 }, (_, i) => `${i ? 'L' : 'M'}${i * 10} ${yOla(i * 10).toFixed(1)}`).join('')

/**
 * «Cómo funciona» como un trayecto: la línea se dibuja con el scroll y el profesional recorre el camino hasta tu casa.
 * Solo CSS + un oyente de scroll (sin GSAP). Con «reducir movimiento» queda dibujado completo, sin recorrido.
 */
export function Recorrido({ pasos }: { pasos: Paso[] }) {
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = raiz.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let cuadro = 0
    const medir = () => {
      cuadro = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      // 0 cuando la parte alta de la lista llega al 80 % de la pantalla; 1 cuando la baja pasa el 45 %.
      const p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height + vh * 0.35)))
      el.style.setProperty('--p', p.toFixed(4))
      el.style.setProperty('--mx', `${(p * 100).toFixed(2)}%`)
      el.style.setProperty('--my', `${((yOla(p * 1000) / 100) * 100).toFixed(2)}%`)
      pasos.forEach((_, i) => el.children[1]?.children[i]?.classList.toggle('is-on', p >= (i / (pasos.length - 1)) * 0.92 - 0.02))
    }
    const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(medir) }
    el.classList.add('lp-recorrido--vivo')
    medir()
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      window.removeEventListener('scroll', pedir); window.removeEventListener('resize', pedir)
      cancelAnimationFrame(cuadro); el.classList.remove('lp-recorrido--vivo')
    }
  }, [pasos])

  return (
    <div ref={raiz} className="lp-recorrido" style={{ '--p': 1, '--mx': '100%', '--my': '50%' } as React.CSSProperties}>
      <div className="lp-recorrido__via" aria-hidden="true">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <path d={TRAZO} className="lp-recorrido__base" pathLength="1" />
          <path d={TRAZO} className="lp-recorrido__hecho" pathLength="1" />
        </svg>
        <span className="lp-recorrido__marca"><Stethoscope size={22} strokeWidth={2} /></span>
        <span className="lp-recorrido__casa"><House size={22} strokeWidth={2} /></span>
      </div>
      <ol className="lp-recorrido__pasos">
        {pasos.map((p, i) => (
          <li key={p.titulo} className="is-on">
            <span className="lp-recorrido__num" aria-hidden="true">{i + 1}</span>
            <h3>{p.titulo}</h3>
            <p>{p.texto}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
