// Borrador de la atención en el dispositivo (B4): separado por usuario y visita, porque tiene datos de salud.
// Se borra al guardar o emitir y al cerrar sesión; uno olvidado caduca solo.
const PREFIJO = 'petcare360.borrador.'
const VIGENCIA_MS = 48 * 60 * 60 * 1000

const clave = (idUsuario: number, idCita: number) => `${PREFIJO}${idUsuario}.${idCita}`

export function leerBorrador<T>(idUsuario: number, idCita: number): T | null {
  try {
    const guardado = JSON.parse(localStorage.getItem(clave(idUsuario, idCita)) ?? 'null') as { en: number; datos: T } | null
    if (!guardado) return null
    if (Date.now() - guardado.en > VIGENCIA_MS) { borrarBorrador(idUsuario, idCita); return null }
    return guardado.datos
  } catch {
    return null
  }
}

export function guardarBorrador(idUsuario: number, idCita: number, datos: unknown) {
  try {
    localStorage.setItem(clave(idUsuario, idCita), JSON.stringify({ en: Date.now(), datos }))
  } catch { /* sin almacenamiento: se sigue sin borrador */ }
}

export function borrarBorrador(idUsuario: number, idCita: number) {
  try { localStorage.removeItem(clave(idUsuario, idCita)) } catch { /* sin almacenamiento */ }
}

/** Al abrir la app y al entrar: quita los olvidados, sin esperar a que alguien vuelva a esa visita. */
export function borrarBorradoresVencidos() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFIJO)) continue
      let en = 0
      try { en = (JSON.parse(localStorage.getItem(k) ?? 'null') as { en?: number } | null)?.en ?? 0 } catch { /* ilegible: fuera */ }
      if (Date.now() - en > VIGENCIA_MS) localStorage.removeItem(k)
    }
  } catch { /* sin almacenamiento */ }
}

export function borrarBorradores() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIJO)) localStorage.removeItem(k)
  } catch { /* sin almacenamiento */ }
}
