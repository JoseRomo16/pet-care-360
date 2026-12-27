/**
 * Movimiento de «La puerta»: el scroll fija el héroe (~1,5 pantallas) y acerca la cámara a la puerta.
 * Se carga APARTE (import dinámico desde Puerta.tsx) después de pintar el titular: GSAP no bloquea la primera pantalla.
 * Las cuatro esquinas de la hoja (puerta.config.ts) se llevan a un cuadrilátero que crece hasta cubrir la pantalla, y
 * de ahí se calcula una homografía → CSS matrix3d. La luz de la puerta termina en el color del fondo de la sección siguiente.
 */
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { MEDIA_ESCRITORIO, PUERTA, type Punto } from './puerta/puerta.config'

gsap.registerPlugin(ScrollTrigger)

type Cuad = [Punto, Punto, Punto, Punto]

/** Homografía 3×3 (8 incógnitas) que lleva el cuadrilátero `s` al `d`; devuelve el matrix3d de CSS. */
export function matrix3dDeCuadrilateros(s: Cuad, d: Cuad): string {
  const A: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = s[i], [u, v] = d[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  // Eliminación gaussiana con pivoteo parcial.
  for (let c = 0; c < 8; c++) {
    let m = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r
    ;[A[c], A[m]] = [A[m], A[c]]
    for (let r = c + 1; r < 8; r++) {
      const k = A[r][c] / A[c][c]
      for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j]
    }
  }
  const h = new Array<number>(8)
  for (let r = 7; r >= 0; r--) {
    let t = A[r][8]
    for (let j = r + 1; j < 8; j++) t -= A[r][j] * h[j]
    h[r] = t / A[r][r]
  }
  const [h11, h12, h13, h21, h22, h23, h31, h32] = h
  return `matrix3d(${[h11, h21, 0, h31, h12, h22, 0, h32, 0, 0, 1, 0, h13, h23, 0, 1].map((n) => +n.toFixed(6)).join(',')})`
}

/** Esquinas de la puerta en píxeles de pantalla, con el mismo «cover» y object-position que la imagen en CSS. */
export function esquinasEnPantalla(cw: number, ch: number, escritorio: boolean): Cuad {
  const r = escritorio ? PUERTA.escritorio : PUERTA.movil
  const s = Math.max(cw / r.ancho, ch / r.alto)
  const ox = (cw - r.ancho * s) * r.posicion[0]
  const oy = (ch - r.alto * s) * r.posicion[1]
  return r.esquinas.map(([x, y]) => [ox + x * s, oy + y * s] as Punto) as Cuad
}

export function iniciarPuerta(raiz: HTMLElement): () => void {
  const pin = raiz.querySelector<HTMLElement>('[data-pin]')
  const escena = raiz.querySelector<HTMLElement>('[data-escena]')
  const texto = raiz.querySelector<HTMLElement>('[data-texto]')
  const luz = raiz.querySelector<HTMLElement>('[data-luz]')
  const pista = raiz.querySelector<HTMLElement>('[data-pista]')
  const velo = raiz.querySelector<HTMLElement>('[data-velo]')
  if (!pin || !escena) return () => {}

  ScrollTrigger.config({ ignoreMobileResize: true })
  const prog = { t: 0 }
  let src: Cuad = [[0, 0], [1, 0], [1, 1], [0, 1]]
  let centro0: Punto = [0, 0]
  let centroFin: Punto = [0, 0]
  let kFin = 1

  const medir = () => {
    const cw = pin.clientWidth, ch = pin.clientHeight
    src = esquinasEnPantalla(cw, ch, window.matchMedia(MEDIA_ESCRITORIO).matches)
    centro0 = [(src[0][0] + src[2][0]) / 2, (src[0][1] + src[2][1]) / 2]
    const w = src[1][0] - src[0][0], h = src[2][1] - src[0][1]
    kFin = Math.max(cw / w, ch / h) * 1.18
    centroFin = [cw / 2, ch * 0.5]
  }

  const aplicar = () => {
    const t = prog.t
    const k = Math.exp(Math.log(kFin) * t)
    const m = t * t * (3 - 2 * t) // suaviza el desplazamiento del centro
    const cx = centro0[0] + (centroFin[0] - centro0[0]) * m
    const cy = centro0[1] + (centroFin[1] - centro0[1]) * m
    // Keystone leve: arriba se cierra, abajo se abre, como si la cámara se metiera por el vano.
    const kt = 1 - 0.06 * t * t, kb = 1 + 0.025 * t * t
    const d = src.map(([x, y], i) => {
      const f = i < 2 ? kt : kb
      return [cx + (x - centro0[0]) * k * f, cy + (y - centro0[1]) * k] as Punto
    }) as Cuad
    escena.style.transform = matrix3dDeCuadrilateros(src, d)
    // El resplandor nace en el centro de la puerta (en pantalla) y crece desde ahí.
    luz?.style.setProperty('--cx', `${cx.toFixed(1)}px`)
    luz?.style.setProperty('--cy', `${cy.toFixed(1)}px`)
  }

  const ctx = gsap.context(() => {
    medir()
    ScrollTrigger.addEventListener('refreshInit', medir)
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: raiz, start: 'top top', end: '+=150%', pin, scrub: 0.5, anticipatePin: 1, invalidateOnRefresh: true },
    })
    tl.to(prog, { t: 1, duration: 1, ease: 'power2.in', onUpdate: aplicar }, 0)
    if (texto) tl.fromTo(texto, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -48, duration: 0.2, immediateRender: false }, 0)
    if (pista) tl.fromTo(pista, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.1, immediateRender: false }, 0)
    if (velo) tl.fromTo(velo, { opacity: 1 }, { opacity: 0, duration: 0.3, immediateRender: false }, 0)
    if (luz) {
      // Primero crece el resplandor desde la puerta (--r, % del radio) y al final todo se lava al color de la sección siguiente (--fin).
      tl.fromTo(luz, { '--r': 0, '--fin': 0, opacity: 1 }, { '--r': 130, duration: 0.4, ease: 'power1.in' }, 0.58)
      tl.to(luz, { '--fin': 1, duration: 0.1 }, 0.9)
    }
    aplicar()
  }, raiz)

  return () => {
    ScrollTrigger.removeEventListener('refreshInit', medir)
    ctx.revert()
    escena.style.transform = ''
  }
}
