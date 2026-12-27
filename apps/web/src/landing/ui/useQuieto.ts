import { useEffect, useState } from 'react'

/** ¿Pidió la persona reducir el movimiento? (se actualiza si cambia la preferencia del sistema). */
export function useQuieto() {
  const [q, setQ] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const f = () => setQ(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return q
}
