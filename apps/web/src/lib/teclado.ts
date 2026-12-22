/**
 * Teclado en pantalla (móvil): mantiene a la vista el campo que se está escribiendo y oculta la barra de pestañas mientras
 * el teclado está abierto. Usa visualViewport (el teclado reduce el viewport visual, no el de diseño).
 */
const CAMPOS = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=button]):not([type=submit]), textarea, select'

export function iniciarTeclado() {
  const vv = window.visualViewport
  if (!vv || !window.matchMedia('(pointer: coarse)').matches) return
  const raiz = document.documentElement
  const actualizar = () => raiz.classList.toggle('pc-teclado', vv.height < window.innerHeight * 0.75)
  vv.addEventListener('resize', actualizar)

  document.addEventListener('focusin', (e) => {
    const el = e.target
    if (!(el instanceof HTMLElement) || !el.matches(CAMPOS)) return
    // Esperar a que el teclado termine de abrirse; solo se mueve si el campo quedó tapado o fuera de la zona visible.
    window.setTimeout(() => {
      if (document.activeElement !== el) return
      const r = el.getBoundingClientRect()
      if (r.top < 8 || r.bottom > vv.height - 16) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 320)
  })
}
