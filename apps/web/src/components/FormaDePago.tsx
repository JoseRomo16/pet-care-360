import { Link } from 'react-router'
import { dinero, fechaCorta } from '../lib/format'
import type { PlanParaServicio } from '../lib/planes'
import type { planMasConveniente } from '../lib/planes'

type Sugerido = ReturnType<typeof planMasConveniente>

/**
 * Paso de pago de Agendar: usar el plan de la mascota (si le sirve) o pagar solo esta atención.
 * Sin plan utilizable explica por qué (vencido, usos agotados, servicio no incluido) y ofrece otro plan;
 * sin ningún plan, invita al más conveniente con lo que ahorraría.
 */
export function FormaDePago({ servicio, precio, cargando, usable, motivo, sugerido, via, onVia }: {
  servicio: string
  precio: string
  cargando: boolean
  usable?: PlanParaServicio['usable']
  motivo?: string
  sugerido?: Sugerido
  via: 'plan' | 'pago'
  onVia: (v: 'plan' | 'pago') => void
}) {
  if (cargando) return <p className="pc-texto pc-muted" role="status">Revisando si tu mascota tiene un plan…</p>
  const nombre = servicio.toLowerCase()
  return (
    <fieldset className="pc-formas">
      <legend className="pc-formas__leyenda">¿Cómo quieres cubrir esta atención?</legend>
      {usable && (
        <label className="pc-forma">
          <input type="radio" name="forma-pago" value="plan" checked={via === 'plan'} onChange={() => onVia('plan')} />
          <span className="pc-forma__texto">
            <span className="pc-forma__titulo">Usar mi plan {usable.sub.plan}</span>
            <span className="pc-forma__meta">
              {usable.uso.restantes === 1 ? 'Te queda' : 'Te quedan'} <span className="pc-numerico">{usable.uso.restantes}</span> de <span className="pc-numerico">{usable.uso.incluidos}</span> {nombre},
              vence el {fechaCorta(usable.sub.fecha_fin)}
            </span>
            <span className="pc-forma__ahorro">Sin costo adicional</span>
          </span>
        </label>
      )}
      <label className="pc-forma">
        <input type="radio" name="forma-pago" value="pago" checked={via === 'pago'} onChange={() => onVia('pago')} />
        <span className="pc-forma__texto">
          <span className="pc-forma__titulo">Pagar solo esta atención — <span className="pc-numerico">{dinero(precio)}</span></span>
          <span className="pc-forma__meta">Pagas ahora en la página segura de la pasarela; PetCare 360° no guarda datos de tu tarjeta.</span>
        </span>
      </label>
      {!usable && motivo && (
        <p className="pc-nota-plan">
          <span><strong>No puedes usar tu plan para esta cita.</strong> {motivo}</span>
          <Link to="/cliente/planes">Ver planes y comprar otro</Link>
        </p>
      )}
      {!usable && !motivo && sugerido && (
        <p className="pc-nota-plan">
          <span>
            Con el <strong>{sugerido.plan.nombre}</strong> cada {nombre} te saldría en ≈ <span className="pc-numerico">{dinero(sugerido.porUso)}</span>
            {sugerido.ahorro > 0 && <> y ahorras <span className="pc-numerico">{dinero(sugerido.ahorro)}</span> frente a pagar cada servicio por separado</>}.
          </span>
          <Link to="/cliente/planes">Conocer el plan</Link>
        </p>
      )}
    </fieldset>
  )
}
