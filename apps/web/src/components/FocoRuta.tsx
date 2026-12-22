import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * Gestión del foco al navegar (SPA): al cambiar de ruta, el foco pasa al título principal (h1) de la pantalla nueva
 * para que el lector de pantalla anuncie dónde está la persona y el teclado continúe desde ahí. Sin esto el foco
 * queda en el enlace pulsado (que ya no existe o está lejos del contenido).
 * - No actúa en la carga inicial ni en cambios solo de hash/consulta (anclas de la portada, filtros).
 * - Respeta el foco que la pantalla ya haya puesto dentro de su contenido (p. ej. el resumen de errores).
 * - Si la pantalla aún no pintó el h1 (chunk perezoso, datos), espera hasta 3 s con un MutationObserver.
 */
export function FocoRuta() {
  const { pathname } = useLocation()
  const previa = useRef(pathname)

  useEffect(() => {
    if (previa.current === pathname) return
    previa.current = pathname
    window.scrollTo(0, 0)

    const aplicar = () => {
      const h1 = document.querySelector<HTMLElement>('main h1, h1')
      if (!h1) return false
      const activo = document.activeElement
      const yaDentro = activo && activo !== document.body && activo.closest('main') && !activo.closest('nav')
      if (!yaDentro) {
        h1.setAttribute('tabindex', '-1')
        h1.focus({ preventScroll: true })
      }
      return true
    }

    let fin = 0
    let obs: MutationObserver | undefined
    const primero = requestAnimationFrame(() => {
      if (aplicar()) return
      obs = new MutationObserver(() => { if (aplicar()) { obs?.disconnect(); window.clearTimeout(fin) } })
      obs.observe(document.body, { childList: true, subtree: true })
      fin = window.setTimeout(() => obs?.disconnect(), 3000)
    })
    return () => { cancelAnimationFrame(primero); obs?.disconnect(); window.clearTimeout(fin) }
  }, [pathname])

  return null
}
