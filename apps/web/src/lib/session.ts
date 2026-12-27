import type { Usuario } from './types'

// Sesión persistida (la PWA debe sobrevivir al cierre). Solo el token y el usuario
// público; nunca la contraseña. La CSP `script-src 'self'` mitiga el riesgo de XSS.
const CLAVE = 'petcare360.sesion'

export interface Sesion {
  token: string
  usuario: Usuario
}

type Oyente = (s: Sesion | null) => void
const oyentes = new Set<Oyente>()

/** Segundos de expiración del JWT (campo exp), o null si no se puede leer. */
function expiracion(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' ? payload.exp : null
  } catch {
    return null
  }
}

export function leerSesion(): Sesion | null {
  try {
    const raw = localStorage.getItem(CLAVE)
    if (!raw) return null
    const s = JSON.parse(raw) as Sesion
    const exp = expiracion(s.token)
    if (!exp || exp * 1000 <= Date.now()) {
      localStorage.removeItem(CLAVE)
      return null
    }
    return s
  } catch {
    return null
  }
}

export function guardarSesion(s: Sesion | null) {
  if (s) localStorage.setItem(CLAVE, JSON.stringify(s))
  else localStorage.removeItem(CLAVE)
  oyentes.forEach((f) => f(s))
}

// Aviso que «Acceso» muestra una vez cuando la sesión se cierra desde fuera (token revocado).
const CLAVE_AVISO = 'petcare360.aviso_acceso'
export const guardarAvisoAcceso = (msg: string) => { try { sessionStorage.setItem(CLAVE_AVISO, msg) } catch { /* sin almacenamiento */ } }
export const leerAvisoAcceso = (): string | null => { try { return sessionStorage.getItem(CLAVE_AVISO) } catch { return null } }
export const borrarAvisoAcceso = () => { try { sessionStorage.removeItem(CLAVE_AVISO) } catch { /* sin almacenamiento */ } }

export function suscribirSesion(f: Oyente): () => void {
  oyentes.add(f)
  return () => oyentes.delete(f)
}
