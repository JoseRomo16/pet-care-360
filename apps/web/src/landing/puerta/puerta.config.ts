/**
 * Geometría de la imagen de «La puerta». Todo en píxeles del raster (no de la pantalla).
 * Fuente: puerta/generar-puerta.mjs (hoja de la puerta = x 1300..1700, y 120..900 en la escena de 2400 × 1620).
 *
 *   escritorio: recorte «200 0 1920 1080» de la escena, raster 1920 × 1080 (escala 1).
 *   movil:      recorte «1000 -610 1000 1700», raster 800 × 1360 (escala 0,8).
 *
 * Las cuatro esquinas de la hoja (sup-izq, sup-der, inf-der, inf-izq) son las que el scroll lleva
 * a una matrix3d para que la cámara «atraviese» la puerta. Si cambias el dibujo, vuelve a medirlas.
 */
export type Punto = readonly [number, number]
export interface RecortePuerta {
  ancho: number
  alto: number
  /** object-position (fracciones) con que se cubre el contenedor; el cálculo de esquinas usa el mismo valor. */
  posicion: readonly [number, number]
  esquinas: readonly [Punto, Punto, Punto, Punto]
}

export const PUERTA: Record<'escritorio' | 'movil', RecortePuerta> = {
  escritorio: {
    ancho: 1920, alto: 1080, posicion: [0.7, 0.5],
    esquinas: [[1100, 120], [1500, 120], [1500, 900], [1100, 900]],
  },
  movil: {
    ancho: 800, alto: 1360, posicion: [0.5, 1],
    esquinas: [[240, 584], [560, 584], [560, 1208], [240, 1208]],
  },
}

/** Mismo criterio en CSS (<source media>) y en JS (matchMedia): apaisado → recorte de escritorio. */
export const MEDIA_ESCRITORIO = '(min-aspect-ratio: 5/4)'
