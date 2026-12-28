import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Pagina, TipoPeriodo } from '../../../lib/finanzas'
import type { usePeriodo } from './estado-url'
import { fechaCorta } from '../../../lib/format'
import type { ReactNode } from 'react'
import { Alerta, Boton, Campo, Selector } from '../../../components/ui'

export function SelectorPeriodo({ p }: { p: ReturnType<typeof usePeriodo> }) {
  const texto = p.rango.desde === p.rango.hasta ? fechaCorta(p.rango.desde) : `del ${fechaCorta(p.rango.desde)} al ${fechaCorta(p.rango.hasta)}`
  return (
    <div className="pc-fin-periodo">
      <div className="pc-fin-periodo__campos">
        <Selector label="Periodo" required={false} value={p.tipo} onChange={(e) => p.cambiarTipo(e.target.value as TipoPeriodo)}>
          <option value="hoy">Hoy</option>
          <option value="semana">Esta semana</option>
          <option value="mes">Este mes</option>
          <option value="rango">Rango de fechas</option>
        </Selector>
        {p.tipo === 'rango' && (
          <>
            <Campo label="Desde" type="date" value={p.rango.desde} onChange={(e) => p.cambiarFecha('desde', e.target.value)} />
            <Campo label="Hasta" type="date" value={p.rango.hasta} onChange={(e) => p.cambiarFecha('hasta', e.target.value)} error={p.error ?? undefined} />
          </>
        )}
      </div>
      {!p.error && <p className="pc-fin-periodo__texto pc-muted">Mostrando {texto}.</p>}
    </div>
  )
}

/** Aviso fijo cuando los pagos que se están viendo son de la pasarela de pruebas. */
export function AvisoPrueba({ activo }: { activo: boolean }) {
  return activo ? <Alerta tipo="aviso">Estás viendo pagos de prueba, no dinero real.</Alerta> : null
}

/** «Anterior / Siguiente» con el rango que se está mostrando. */
export function Paginacion({ meta, onIr, cargando }: { meta: Pagina; onIr: (pag: number) => void; cargando?: boolean }) {
  const paginas = Math.max(1, Math.ceil(meta.total / meta.limit))
  if (meta.total === 0) return null
  const desde = (meta.page - 1) * meta.limit + 1
  const hasta = Math.min(meta.total, meta.page * meta.limit)
  return (
    <nav className="pc-fin-paginas" aria-label="Paginación">
      <Boton variante="secondary" pequeno icono={ChevronLeft} disabled={meta.page <= 1 || cargando} onClick={() => onIr(meta.page - 1)}>Anterior</Boton>
      <p className="pc-fin-paginas__texto" aria-live="polite">
        <span className="pc-numerico">{desde}–{hasta}</span> de <span className="pc-numerico">{meta.total}</span>
        <span className="pc-sr">, página {meta.page} de {paginas}</span>
      </p>
      <Boton variante="secondary" pequeno disabled={meta.page >= paginas || cargando} onClick={() => onIr(meta.page + 1)}>
        Siguiente<ChevronRight size={18} aria-hidden="true" />
      </Boton>
    </nav>
  )
}

/** Una cifra de la fila de resumen (no es un enlace). */
export function Cifra({ label, valor, contexto }: { label: string; valor: string; contexto?: ReactNode }) {
  return (
    <li className="pc-resumen__celda">
      <div className="pc-resumen__item pc-fin-cifra">
        <span className="pc-resumen__label">{label}</span>
        <span className="pc-resumen__valor pc-numerico">{valor}</span>
        {contexto && <span className="pc-resumen__contexto">{contexto}</span>}
      </div>
    </li>
  )
}
