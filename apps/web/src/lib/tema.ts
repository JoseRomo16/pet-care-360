import { createContext, useContext } from 'react'

/** Preferencia guardada por la persona; «sistema» sigue prefers-color-scheme en vivo. */
export type PreferenciaTema = 'claro' | 'oscuro' | 'sistema'
export type TemaAplicado = 'claro' | 'oscuro'

export const CLAVE_TEMA = 'pc-tema'
/** Color de la barra del navegador (meta theme-color) por tema. Debe coincidir con public/tema-init.js. */
export const COLOR_BARRA: Record<TemaAplicado, string> = { claro: '#0B3B32', oscuro: '#0F2B24' }

export const OPCIONES_TEMA: { valor: PreferenciaTema; texto: string }[] = [
  { valor: 'claro', texto: 'Claro' },
  { valor: 'oscuro', texto: 'Oscuro' },
  { valor: 'sistema', texto: 'Sistema' },
]

export function leerPreferencia(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CLAVE_TEMA)
    if (v === 'claro' || v === 'oscuro' || v === 'sistema') return v
  } catch { /* almacenamiento bloqueado: se usa el sistema */ }
  return 'sistema'
}

export function sistemaEsOscuro(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
}


/** Aplica el tema al documento: atributo, color-scheme y color de la barra del navegador. */
export function aplicarTema(tema: TemaAplicado) {
  const raiz = document.documentElement
  raiz.setAttribute('data-tema', tema)
  raiz.style.colorScheme = tema === 'oscuro' ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', COLOR_BARRA[tema])
}

export interface ContextoTema {
  preferencia: PreferenciaTema
  tema: TemaAplicado
  elegir: (p: PreferenciaTema) => void
}

export const TemaContext = createContext<ContextoTema | null>(null)

export function useTema(): ContextoTema {
  const c = useContext(TemaContext)
  if (!c) throw new Error('useTema debe usarse dentro de <TemaProvider>')
  return c
}
