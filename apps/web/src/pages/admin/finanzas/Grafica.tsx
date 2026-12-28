import { useId, useState, type KeyboardEvent } from 'react'
import { dinero } from '../../../lib/format'
import { etiquetaPunto, type PuntoSerie } from '../../../lib/finanzas'
import { CeldaFila, Tabla } from '../../../components/kit'

const ANCHO = 10 // unidades del viewBox por punto
const ALTO = 100

/**
 * Barras del neto por día (o por mes). SVG propio, sin librerías ni estilos en línea: el largo y la posición van en atributos.
 * Admite valores negativos (un día con más devoluciones que cobros). Se recorre con el teclado (← → Inicio Fin) o tocando una barra;
 * la cifra del punto elegido se lee debajo y se anuncia. Quien no ve el gráfico tiene la misma información en «Ver como tabla».
 */
export function Grafica({ puntos, granularidad }: { puntos: PuntoSerie[]; granularidad: 'dia' | 'mes' }) {
  const [sel, setSel] = useState<number | null>(null)
  const idLectura = useId()
  const n = puntos.length
  const max = Math.max(0, ...puntos.map((p) => p.neto))
  const min = Math.min(0, ...puntos.map((p) => p.neto))
  const rango = max - min || 1
  const base = (max / rango) * ALTO // ordenada del cero
  const alto = (v: number) => (Math.abs(v) / rango) * ALTO
  const unidad = granularidad === 'mes' ? 'mes' : 'día'

  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const destino = ({ ArrowRight: (sel ?? -1) + 1, ArrowLeft: (sel ?? n) - 1, Home: 0, End: n - 1 } as Record<string, number>)[e.key]
    if (destino === undefined) return
    e.preventDefault()
    setSel(Math.min(n - 1, Math.max(0, destino)))
  }
  const p = sel === null ? null : puntos[sel]

  return (
    <div className="pc-fin-grafica">
      <div className="pc-fin-grafica__area" role="group" tabIndex={0} onKeyDown={teclas} aria-describedby={idLectura}
        aria-label={`Neto por ${unidad}. Usa las flechas para recorrer cada ${unidad}; el detalle aparece debajo.`}>
        <svg className="pc-fin-grafica__svg" viewBox={`0 0 ${n * ANCHO} ${ALTO}`} preserveAspectRatio="none" focusable="false" aria-hidden="true">
          {puntos.map((pt, i) => {
            const h = pt.neto === 0 ? 0 : Math.max(1.2, alto(pt.neto))
            const y = pt.neto >= 0 ? base - h : base
            return (
              <g key={pt.fecha} className={i === sel ? 'pc-fin-grafica__punto pc-fin-grafica__punto--sel' : 'pc-fin-grafica__punto'}>
                <rect className="pc-fin-grafica__zona" x={i * ANCHO} y={0} width={ANCHO} height={ALTO} onClick={() => setSel(i)} />
                <rect className={pt.neto < 0 ? 'pc-fin-grafica__barra pc-fin-grafica__barra--neg' : 'pc-fin-grafica__barra'}
                  x={i * ANCHO + ANCHO * 0.15} y={y} width={ANCHO * 0.7} height={h} />
              </g>
            )
          })}
          <line className="pc-fin-grafica__cero" x1={0} x2={n * ANCHO} y1={base} y2={base} />
        </svg>
      </div>
      <div className="pc-fin-grafica__ejes" aria-hidden="true">
        <span>{etiquetaPunto(puntos[0].fecha, granularidad)}</span>
        <span className="pc-fin-grafica__tope">{max > 0 ? `Máx. ${dinero(max)}` : 'Sin ingresos en el periodo'}{min < 0 ? ` · Mín. ${dinero(min)}` : ''}</span>
        <span>{etiquetaPunto(puntos[n - 1].fecha, granularidad)}</span>
      </div>
      <p className="pc-fin-grafica__lectura" id={idLectura} aria-live="polite">
        {p ? (
          <>
            <strong>{etiquetaPunto(p.fecha, granularidad)}</strong> · Cobrado <span className="pc-numerico">{dinero(p.bruto)}</span> · Devuelto{' '}
            <span className="pc-numerico">{dinero(p.devoluciones)}</span> · Neto <strong className="pc-numerico">{dinero(p.neto)}</strong>
          </>
        ) : `Toca una barra o usa las flechas para ver el detalle de cada ${unidad}.`}
      </p>
    </div>
  )
}

/** La misma serie en una tabla (alternativa al gráfico). */
export function TablaSerie({ puntos, granularidad }: { puntos: PuntoSerie[]; granularidad: 'dia' | 'mes' }) {
  return (
    <Tabla etiqueta={`Cobrado, devuelto y neto por ${granularidad === 'mes' ? 'mes' : 'día'}`} columnas={[
      { texto: granularidad === 'mes' ? 'Mes' : 'Día' }, { texto: 'Cobrado', num: true }, { texto: 'Devuelto', num: true }, { texto: 'Neto', num: true },
    ]}>
      {puntos.map((p) => (
        <tr key={p.fecha}>
          <CeldaFila>{etiquetaPunto(p.fecha, granularidad)}</CeldaFila>
          <td className="pc-tabla__num">{dinero(p.bruto)}</td>
          <td className="pc-tabla__num">{dinero(p.devoluciones)}</td>
          <td className="pc-tabla__num">{dinero(p.neto)}</td>
        </tr>
      ))}
    </Tabla>
  )
}
