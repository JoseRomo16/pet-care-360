// Lo que la persona eligió en la portada antes de tener sesión. El asistente de agendar lo lee una vez.
// Es una preferencia, no una reserva: la disponibilidad real se consulta con la sesión iniciada.
export interface PreferenciaReserva { servicio: string; fecha: string; hora: string; guardada: number }

const CLAVE = 'petcare.reserva.v1'
const VIGENCIA_MS = 24 * 60 * 60 * 1000

export function guardarPreferencia(p: Omit<PreferenciaReserva, 'guardada'>) {
  try { localStorage.setItem(CLAVE, JSON.stringify({ ...p, guardada: Date.now() })) } catch { /* sin almacenamiento */ }
}

export function leerPreferencia(): PreferenciaReserva | null {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as PreferenciaReserva | null
    return p && typeof p.servicio === 'string' && Date.now() - p.guardada < VIGENCIA_MS ? p : null
  } catch { return null }
}

export function borrarPreferencia() {
  try { localStorage.removeItem(CLAVE) } catch { /* sin almacenamiento */ }
}
