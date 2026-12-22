import { useCallback, useEffect, useRef, useState } from 'react'

/** ¿El evento viene de un sitio donde se escribe? Ahí los atajos de una letra no actúan. */
export function esEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  return t.isContentEditable || t.matches('input, textarea, select')
}

/** Atajos con modificadores (Ctrl, Cmd, Alt) son del navegador o del sistema: no se tocan. */
export function conModificador(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey
}

export const hayDialogoAbierto = () => document.querySelector('dialog[open]') !== null

/** Filtros y buscadores de la pantalla: «/» entra en ellos y Escape sale hacia la fila activa. */
export const ZONA_FILTROS = '.pc-filtros, .pc-buscador'

const INTERACTIVO = 'a[href], button, summary, input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Navegación por teclado de una tabla al estilo Linear: j/↓ y k/↑ mueven la fila activa,
 * Enter u o la abren y Escape desde un filtro devuelve el foco a ella.
 *
 * Foco itinerante: solo el enlace o botón de la fila activa está en el orden de tabulación
 * (una parada por tabla) y es él quien recibe el foco, así los lectores de pantalla lo anuncian.
 * La tabla pasa `fila(i)` a cada <tr> y `foco(i)` a su control (el que abre la fila).
 *
 * `clave` reinicia la fila activa cuando cambia el contenido (otra pestaña, otro filtro).
 */
export function useAtajosTabla(total: number, clave?: string) {
  const [activa, setActiva] = useState(0)
  // El resaltado aparece cuando se usa el teclado sobre la tabla, no al cargar la página.
  const [visible, setVisible] = useState(false)
  const [claveVista, setClaveVista] = useState(clave)
  const filas = useRef<(HTMLTableRowElement | null)[]>([])

  if (clave !== claveVista) { setClaveVista(clave); setActiva(0); setVisible(false) }
  const idx = total === 0 ? -1 : Math.min(activa, total - 1)

  const control = (i: number) => filas.current[i]?.querySelector<HTMLElement>('a[href], button') ?? null

  const ir = useCallback((i: number) => {
    const fila = filas.current[i]
    if (!fila) return
    setActiva(i)
    setVisible(true)
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    fila.querySelector<HTMLElement>('a[href], button')?.focus({ preventScroll: true })
    fila.scrollIntoView({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' })
  }, [])

  useEffect(() => {
    if (idx < 0) return
    function alPulsar(e: KeyboardEvent) {
      if (e.defaultPrevented || conModificador(e)) return
      const t = e.target
      const enFiltro = t instanceof Element && t.closest(ZONA_FILTROS) !== null

      if (e.key === 'Escape') {
        // Escape desde un filtro: se sale de él (sin borrar lo escrito) y se vuelve a la fila activa.
        if (enFiltro && !hayDialogoAbierto()) { e.preventDefault(); ir(idx) }
        return
      }
      if (esEditable(t) || hayDialogoAbierto()) return

      const dentro = t instanceof Element && filas.current.some((f) => f?.contains(t))
      switch (e.key) {
        case 'j': case 'ArrowDown':
          e.preventDefault()
          ir(dentro ? Math.min(idx + 1, total - 1) : idx)
          break
        case 'k': case 'ArrowUp':
          e.preventDefault()
          ir(dentro ? Math.max(idx - 1, 0) : idx)
          break
        case 'o':
          e.preventDefault()
          control(idx)?.click()
          break
        case 'Enter':
          // Sobre un enlace o botón, Enter ya lo activa el navegador: no se abre dos veces.
          if (t instanceof Element && t.closest(INTERACTIVO) && t !== document.body) return
          if (!visible) return
          e.preventDefault()
          control(idx)?.click()
          break
      }
    }
    document.addEventListener('keydown', alPulsar)
    return () => document.removeEventListener('keydown', alPulsar)
  }, [idx, total, visible, ir])

  return {
    /** Props del <tr>: referencia, marca de fila activa y seguimiento del foco (también con ratón o Tab). */
    fila: (i: number) => ({
      ref: (el: HTMLTableRowElement | null) => { filas.current[i] = el },
      'data-activa': visible && i === idx ? 'true' : undefined,
      onFocus: () => { if (i !== idx) setActiva(i); setVisible(true) },
    }),
    /** Props del control que abre la fila: la única parada de tabulación es la de la fila activa. */
    foco: (i: number) => ({ tabIndex: i === Math.max(idx, 0) ? 0 : -1 }),
  }
}
