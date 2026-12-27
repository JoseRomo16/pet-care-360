import { Link } from 'react-router'
import { dinero } from '../lib/format'
import { textoDevolucion } from '../lib/devoluciones'
import type { CitaDetalle } from '../lib/types'
import { EstadoDevolucionCliente, Datos, Seccion } from './ui'

/** «Cómo se cubre»: plan (usa un uso) o pago individual, y el efecto de una cancelación. */
export function CoberturaCita({ cita }: { cita: CitaDetalle }) {
  if (!cita.plan && !cita.cobro && !cita.devolucion) return null
  const cancelada = cita.estado === 'Cancelada'
  return (
    <Seccion titulo={cita.plan ? 'Cubierta por tu plan' : 'Pago de la atención'}>
      <div className="pc-tarjeta pc-datos-en-linea">
        {cita.plan && (
          <>
            <Datos items={[
              { etiqueta: 'Plan', valor: cita.plan.nombre },
              { etiqueta: 'Uso', valor: cancelada ? '1 uso devuelto a tu plan' : '1 uso incluido en tu plan' },
            ]} />
            {cancelada && <p className="pc-texto" role="status"><strong>Se te devolvió 1 uso de tu plan.</strong> Puedes volver a usarlo mientras el plan siga vigente.</p>}
          </>
        )}
        {cita.cobro && (
          <Datos items={[
            { etiqueta: 'Valor pagado', valor: <strong className="pc-numerico">{dinero(cita.cobro.valor)}</strong> },
            { etiqueta: 'Medio', valor: cita.cobro.medio_pago },
            { etiqueta: 'Referencia', valor: <Link to={`/cliente/pagos/${cita.cobro.referencia}`} className="pc-numerico">{cita.cobro.referencia}</Link> },
          ]} />
        )}
        {cita.devolucion && (
          <>
            <Datos items={[{ etiqueta: 'Devolución', valor: <EstadoDevolucionCliente estado={cita.devolucion.estado} /> }]} />
            <p className="pc-texto" role="status">
              {cita.devolucion.estado === 'Procesada'
                ? `Devolvimos ${dinero(cita.devolucion.monto)}. Según tu banco puede tardar unos días en verse reflejada.`
                : textoDevolucion(cita.devolucion.monto, cita.devolucion.metodo)}
            </p>
          </>
        )}
        {cancelada && cita.cobro && !cita.devolucion && <p className="pc-texto pc-muted">Esta cita se canceló con poca anticipación, por eso no se generó una devolución.</p>}
      </div>
    </Seccion>
  )
}
