import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CLAVE_TEMA, TemaContext, aplicarTema, leerPreferencia, sistemaEsOscuro, type PreferenciaTema, type TemaAplicado } from './tema'

/** Mantiene la preferencia (localStorage) y el tema aplicado; con «Sistema» reacciona al cambio del sistema en vivo. */
export function TemaProvider({ children }: { children: ReactNode }) {
  const [preferencia, setPreferencia] = useState<PreferenciaTema>(leerPreferencia)
  const [sistemaOscuro, setSistemaOscuro] = useState(sistemaEsOscuro)
  const tema: TemaAplicado = preferencia === 'sistema' ? (sistemaOscuro ? 'oscuro' : 'claro') : preferencia

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const alCambiar = () => setSistemaOscuro(mq.matches)
    mq.addEventListener('change', alCambiar)
    return () => mq.removeEventListener('change', alCambiar)
  }, [])

  // Otra pestaña cambia la preferencia.
  useEffect(() => {
    const alAlmacenar = (e: StorageEvent) => { if (e.key === CLAVE_TEMA) setPreferencia(leerPreferencia()) }
    window.addEventListener('storage', alAlmacenar)
    return () => window.removeEventListener('storage', alAlmacenar)
  }, [])

  const elegir = useCallback((p: PreferenciaTema) => {
    try { localStorage.setItem(CLAVE_TEMA, p) } catch { /* sin almacenamiento: vale solo en esta sesión */ }
    setPreferencia(p)
  }, [])

  const valor = useMemo(() => ({ preferencia, tema, elegir }), [preferencia, tema, elegir])
  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>
}
