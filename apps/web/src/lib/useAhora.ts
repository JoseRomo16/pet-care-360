import { useEffect, useState } from 'react'

/** Instante actual (ms) que se renueva cada `cadaMs`; `activo = false` lo congela. */
export function useAhora(cadaMs = 30_000, activo = true): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    const t = window.setInterval(() => setAhora(Date.now()), cadaMs)
    return () => window.clearInterval(t)
  }, [cadaMs, activo])
  return ahora
}
