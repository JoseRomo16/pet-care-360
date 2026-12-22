import { useSyncExternalStore } from 'react'

/**
 * Estado de la PWA: instalación, conexión y actualizaciones del service worker.
 * `iniciarPwa()` se llama una sola vez al arrancar (main.tsx): `beforeinstallprompt` se dispara una vez y muy pronto,
 * así que el listener no puede esperar a que se monte la pantalla de Perfil.
 */

interface EventoInstalar extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface EstadoPwa {
  /** Hay un diálogo de instalación nativo disponible (Chrome/Edge/Android/escritorio). */
  puedeInstalar: boolean
  /** Hay conexión según el navegador. */
  enLinea: boolean
  /** Hay una versión nueva descargada y en espera: «Actualizar» la activa y recarga. */
  actualizacionLista: boolean
}

let diferido: EventoInstalar | null = null
let estado: EstadoPwa = { puedeInstalar: false, enLinea: true, actualizacionLista: false }
const oyentes = new Set<() => void>()
let iniciada = false
let esperando: ServiceWorker | null = null

function poner(parcial: Partial<EstadoPwa>) {
  estado = { ...estado, ...parcial }
  oyentes.forEach((f) => f())
}

export function iniciarPwa() {
  if (iniciada || typeof window === 'undefined') return
  iniciada = true
  estado = { ...estado, enLinea: navigator.onLine }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // se ofrece desde Perfil, no con el mini aviso del navegador
    diferido = e as EventoInstalar
    poner({ puedeInstalar: true })
  })
  window.addEventListener('appinstalled', () => { diferido = null; poner({ puedeInstalar: false }) })
  window.addEventListener('online', () => poner({ enLinea: true }))
  window.addEventListener('offline', () => poner({ enLinea: false }))

  if ('serviceWorker' in navigator) {
    // Versión nueva en espera (registerType «prompt»): solo cuenta si la página ya estaba controlada por un worker anterior.
    const vigilar = (reg: ServiceWorkerRegistration) => {
      const revisar = () => { if (reg.waiting && navigator.serviceWorker.controller) { esperando = reg.waiting; poner({ actualizacionLista: true }) } }
      revisar()
      reg.addEventListener('updatefound', () => {
        const nuevo = reg.installing
        nuevo?.addEventListener('statechange', () => { if (nuevo.state === 'installed') revisar() })
      })
    }
    void navigator.serviceWorker.ready.then(vigilar).catch(() => undefined)
    // Una app instalada puede quedar abierta días: se busca versión nueva al volver a primer plano (máx. cada 30 min).
    let ultima = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 30 * 60_000) return
      ultima = Date.now()
      void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => undefined)
    })
  }
}

/** Activa la versión en espera y recarga cuando toma el control. */
export function aplicarActualizacion() {
  if (!esperando) { window.location.reload(); return }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  esperando.postMessage({ type: 'SKIP_WAITING' })
}

function suscribir(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f) } }
export function usePwa(): EstadoPwa { return useSyncExternalStore(suscribir, () => estado, () => estado) }

/** Muestra el diálogo nativo de instalación. */
export async function instalar(): Promise<'aceptada' | 'rechazada' | 'no-disponible'> {
  if (!diferido) return 'no-disponible'
  const evento = diferido
  diferido = null // el evento solo sirve una vez
  poner({ puedeInstalar: false })
  await evento.prompt()
  const { outcome } = await evento.userChoice
  return outcome === 'accepted' ? 'aceptada' : 'rechazada'
}

/** La app ya se abre desde el ícono (sin la interfaz del navegador). */
export function estaInstalada(): boolean {
  if (typeof window === 'undefined') return false
  const modos = ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay']
  return modos.some((m) => window.matchMedia(`(display-mode: ${m})`).matches) || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** iPhone/iPad (incluido iPadOS, que se anuncia como Mac). iOS no tiene `beforeinstallprompt`: la instalación es manual. */
export function esIOS(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

const CLAVE_SUGERENCIA = 'pc-instalar-sugerencia'
const SILENCIO_MS = 30 * 24 * 3600_000

/** La sugerencia discreta del inicio se ocultó hace menos de 30 días. */
export function sugerenciaSilenciada(): boolean {
  try { return Date.now() - Number(localStorage.getItem(CLAVE_SUGERENCIA) ?? 0) < SILENCIO_MS } catch { return false }
}
export function silenciarSugerencia() {
  try { localStorage.setItem(CLAVE_SUGERENCIA, String(Date.now())) } catch { /* sin almacenamiento: se mostrará de nuevo */ }
}
