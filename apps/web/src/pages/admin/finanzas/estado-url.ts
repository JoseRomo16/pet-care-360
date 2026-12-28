import { useSearchParams } from 'react-router'
import { errorDeRango, rangoDe, type TipoPeriodo } from '../../../lib/finanzas'

/** Estado de la pantalla en la URL (pestaña, periodo, filtros y página): se puede compartir y recargar. */
export function useParamsUrl() {
  const [sp, setSp] = useSearchParams()
  return {
    get: (k: string) => sp.get(k) ?? '',
    /** Cambia parámetros (`''` los quita). Cambiar un filtro vuelve a la página 1 salvo que se pase `pag`. */
    poner(cambios: Record<string, string>) {
      const n = new URLSearchParams(sp)
      for (const [k, v] of Object.entries(cambios)) { if (v) n.set(k, v); else n.delete(k) }
      if (!('pag' in cambios)) n.delete('pag')
      setSp(n, { replace: true })
    },
    /** Enlace (con la URL actual) con estos cambios: para filas que llevan a otra vista y se pueden abrir en otra pestaña. */
    enlace(cambios: Record<string, string>) {
      const n = new URLSearchParams(sp)
      for (const [k, v] of Object.entries(cambios)) { if (v) n.set(k, v); else n.delete(k) }
      if (!('pag' in cambios)) n.delete('pag')
      return `?${n.toString()}`
    },
    /** Deja solo estos parámetros (cambio de pestaña). */
    solo(conservar: string[], cambios: Record<string, string>) {
      const n = new URLSearchParams()
      for (const k of conservar) { const v = sp.get(k); if (v) n.set(k, v) }
      for (const [k, v] of Object.entries(cambios)) if (v) n.set(k, v)
      setSp(n, { replace: true })
    },
  }
}

const TIPOS: TipoPeriodo[] = ['hoy', 'semana', 'mes', 'rango']

/** Periodo elegido (por defecto, el mes en curso) con el rango resultante y, si es personalizado e inválido, su error. */
export function usePeriodo() {
  const { get, poner } = useParamsUrl()
  const crudo = get('periodo')
  const tipo: TipoPeriodo = TIPOS.includes(crudo as TipoPeriodo) ? (crudo as TipoPeriodo) : 'mes'
  const rango = rangoDe(tipo, get('desde'), get('hasta'))
  const error = tipo === 'rango' ? errorDeRango(rango) : null
  return {
    tipo, rango, error,
    cambiarTipo(t: TipoPeriodo) {
      // Al pasar a «Rango» se parte del mes en curso para no dejar los campos vacíos.
      if (t === 'rango') { const m = rangoDe('mes'); poner({ periodo: t, desde: m.desde, hasta: m.hasta }) } else poner({ periodo: t === 'mes' ? '' : t, desde: '', hasta: '' })
    },
    cambiarFecha: (campo: 'desde' | 'hasta', valor: string) => poner({ [campo]: valor }),
  }
}
