import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import puertaEscritorioAvif from './img/puerta-escritorio.avif'
import puertaEscritorioWebp from './img/puerta-escritorio.webp'
import puertaMovilAvif from './img/puerta-movil.avif'
import puertaMovilWebp from './img/puerta-movil.webp'
import { MEDIA_ESCRITORIO, PUERTA } from './puerta/puerta.config'

/**
 * Héroe «La puerta»: una puerta de casa al atardecer. Al bajar, el scroll fija la sección y la cámara atraviesa
 * la puerta; la luz del interior llena la pantalla y deja ver «Lo que llega a tu casa».
 * El movimiento (GSAP) se carga aparte y solo si la persona no pidió reducir el movimiento; sin él, el héroe es una imagen fija.
 */
export function Puerta() {
  const raiz = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = raiz.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let limpiar: (() => void) | undefined
    let vivo = true
    let pedido = false
    // GSAP se pide después de la primera pantalla: al primer gesto de la persona o, si no hace nada, pasados 2,5 s.
    // Así el titular y la imagen se pintan sin competir con el script de animación.
    const arrancar = () => {
      if (!vivo || pedido) return
      pedido = true
      import('./puertaAnim').then((m) => { if (vivo) limpiar = m.iniciarPuerta(el) }).catch(() => { /* sin animación: el héroe sigue usable */ })
    }
    const eventos = ['scroll', 'pointerdown', 'keydown', 'touchstart', 'wheel'] as const
    const alGesto = () => { quitar(); arrancar() }
    const quitar = () => eventos.forEach((e) => window.removeEventListener(e, alGesto))
    eventos.forEach((e) => window.addEventListener(e, alGesto, { passive: true, once: true }))
    const id = window.setTimeout(alGesto, 2500)
    return () => {
      vivo = false
      quitar()
      window.clearTimeout(id)
      limpiar?.()
    }
  }, [])

  return (
    <section ref={raiz} className="lp-puerta" id="inicio" aria-labelledby="lp-h1">
      <div className="lp-puerta__pin" data-pin>
        <div className="lp-puerta__escena" data-escena aria-hidden="true">
          <picture>
            <source media={MEDIA_ESCRITORIO} type="image/avif" srcSet={puertaEscritorioAvif} />
            <source media={MEDIA_ESCRITORIO} type="image/webp" srcSet={puertaEscritorioWebp} />
            <source type="image/avif" srcSet={puertaMovilAvif} />
            <source type="image/webp" srcSet={puertaMovilWebp} />
            <img src={puertaMovilWebp} alt="" width={PUERTA.movil.ancho} height={PUERTA.movil.alto}
              fetchPriority="high" decoding="async" />
          </picture>
        </div>
        <div className="lp-puerta__velo" data-velo aria-hidden="true" />
        <div className="lp-puerta__texto" data-texto>
          <h1 id="lp-h1">El veterinario toca a tu puerta.</h1>
          <p>Consultas, vacunas y baño para tu mascota, en tu casa.</p>
          <div className="lp-acciones">
            <Link className="lp-btn lp-btn--accion lp-btn--grande" to="/registro">Crear cuenta</Link>
            <a className="lp-btn lp-btn--crema lp-btn--grande" href="#servicios">Ver servicios</a>
          </div>
        </div>
        <p className="lp-puerta__pista" data-pista aria-hidden="true"><span>Baja y entra</span></p>
        <div className="lp-puerta__luz" data-luz aria-hidden="true" />
      </div>
    </section>
  )
}
