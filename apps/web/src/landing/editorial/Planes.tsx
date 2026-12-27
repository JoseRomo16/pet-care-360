import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Palabras } from '../ui/Movimiento'
import { TarjetaViva } from '../ui/TarjetaViva'
import type { PlanVista, ServicioVista } from '../catalogo'

const cop = (n: number) => `$ ${new Intl.NumberFormat('es-CO').format(n)}`
const num = (s: string) => Number(s.replace(/\D/g, ''))
/** Primer «× N» de la lista de servicios: sirve para saber cuántas veces el anual contiene al plan por periodo. */
const primeraCantidad = (p: PlanVista) => Number(/× (\d+)/.exec(p.incluye[0] ?? '')?.[1] ?? 1)

type Periodo = 'periodo' | 'anual'

/** Pantalla angosta: las tarjetas se apilan y el recomendado va primero (también en el DOM, para el teclado y el lector). */
function useAngosto() {
  const [a, setA] = useState(() => window.matchMedia('(max-width: 899px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)')
    const f = () => setA(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return a
}

interface Props { servicios: ServicioVista[]; planes: PlanVista[]; onReservar: () => void }

export function Planes({ servicios, planes, onReservar }: Props) {
  const [modo, setModo] = useState<Periodo>('periodo')
  // Cada plan por periodo con su versión anual (si el catálogo la trae).
  const desde = servicios.length ? Math.min(...servicios.map((s) => num(s.precio))) : 0
  const familias = useMemo(() => planes.filter((p) => p.periodo === 'Periodo').map((p) => ({
    mensual: p, anual: planes.find((a) => a.periodo === 'Anual' && a.base === p.id),
  })), [planes])
  const visita = (
    <TarjetaViva key="visita" className="e-plan e-plan--visita">
      <article className="e-plan__cuerpo" aria-labelledby="e-p-visita">
        <p className="e-rotulo">Sin compromiso</p>
        <h3 id="e-p-visita" className="e-plan__nombre">Por visita</h3>
        <p className="e-plan__precio"><span>Desde</span> <strong>{cop(desde)}</strong></p>
        <p className="e-plan__ahorro">Pagas cada atención cuando la agendas.</p>
        <ul className="e-plan__lista">
          {servicios.map((s) => <li key={s.id}><span>{s.nombre}</span><b>{s.precio}</b></li>)}
        </ul>
        <p className="e-plan__nota">Sin vigencia ni cantidades que controlar.</p>
        <button type="button" className="e-btn e-btn--contorno" onClick={onReservar}>Reservar una visita</button>
      </article>
    </TarjetaViva>
  )
  const angosto = useAngosto()
  const hayAnual = familias.some((f) => f.anual)

  return (
    <section className="e-seccion e-planes" id="planes" aria-labelledby="e-h-planes">
      <div className="e-ancho">
        <div className="e-planes__cabeza">
          <h2 id="e-h-planes" className="e-titulo"><Palabras texto="Planes para no estar pendiente" /></h2>
          {hayAnual && (
            <fieldset className="e-selector">
              <legend className="lp-sr">Periodo de los planes</legend>
              <label className="e-selector__op">
                <input type="radio" name="e-periodo" value="periodo" checked={modo === 'periodo'} onChange={() => setModo('periodo')} />
                <span>Por periodo</span>
              </label>
              <label className="e-selector__op">
                <input type="radio" name="e-periodo" value="anual" checked={modo === 'anual'} onChange={() => setModo('anual')} />
                <span>Anual <b>−15 %</b></span>
              </label>
            </fieldset>
          )}
        </div>

        <div className="e-planes__rejilla">
          {!angosto && visita}

          {(angosto ? [...familias].sort((x, y) => Number(!!y.mensual.destacado) - Number(!!x.mensual.destacado)) : familias).map(({ mensual, anual }) => {
            const p = modo === 'anual' && anual ? anual : mensual
            const esAnual = p.periodo === 'Anual'
            const veces = esAnual ? Math.round(primeraCantidad(p) / primeraCantidad(mensual)) : 1
            const sueltos = mensual.precioNum * veces
            const id = `e-p-${mensual.id}`
            return (
              <TarjetaViva key={mensual.id} className={`e-plan${mensual.destacado ? ' e-plan--destacado' : ''}`}>
                <article className="e-plan__cuerpo" aria-labelledby={id}>
                  <p className="e-rotulo">{esAnual ? 'Pago único · 365 días' : `Vigencia ${p.vigencia}`}</p>
                  {mensual.destacado && <span className="e-etiqueta">Recomendado</span>}
                  <h3 id={id} className="e-plan__nombre">{mensual.nombre}</h3>
                  <p className="e-plan__precio">
                    <strong>{p.precio}</strong> <span>{esAnual ? 'al año' : `por ${p.vigencia}`}</span>
                  </p>
                  {esAnual && veces > 1 && (
                    <p className="e-plan__ahorro">
                      <s>{cop(sueltos)}</s> comprando el {mensual.nombre} {veces} veces. Equivale a {cop(Math.round(p.precioNum / veces))} cada uno.
                    </p>
                  )}
                  {!esAnual && p.ahorro > 0 && (
                    <p className="e-plan__ahorro">Ahorras {cop(p.ahorro)} frente a pagar cada servicio por separado.</p>
                  )}
                  <ul className="e-plan__lista">{p.incluye.map((x) => <li key={x}>{x}</li>)}</ul>
                  <p className="e-plan__nota">
                    {esAnual ? `Incluye ${veces} veces el ${mensual.nombre}. Pago único: no se renueva solo.` : 'Pago único: no se renueva solo.'}
                  </p>
                  <Link className="e-btn e-btn--terra" to="/registro">Crear cuenta para contratar<span className="lp-sr"> {p.nombre}</span></Link>
                </article>
              </TarjetaViva>
            )
          })}
          {angosto && visita}
        </div>
        <p className="e-nota">Precios en pesos colombianos (COP). Contratas el plan desde tu cuenta, para una mascota.</p>
      </div>
    </section>
  )
}
