import { Link } from 'react-router'
import { dinero } from '../lib/format'
import { textoDevolucion } from '../lib/devoluciones'
import { usePoliticas } from '../lib/queries'
import type { CitaDetalle } from '../lib/types'
import { EstadoDevolucionCliente, Datos, Seccion } from './ui'

/** Texto del uso del plan según lo que pasó con la cita (la API ya decidió si se consumió o se devolvió). */
function usoDelPlan(c: CitaDetalle): string {
  if (c.plan?.uso === 'descontado') return '1 uso descontado de tu plan'
  if (c.plan?.uso === 'devuelto') return '1 uso devuelto a tu plan'
  return '1 uso incluido en tu plan'
}

/**
 * Qué pasó con tu dinero o con tu plan cuando la visita no se hizo: una frase por caso, sin letra pequeña.
 * `espera` son los minutos que la API fija como espera del profesional (no un número fijo).
 */
function QuePaso({ cita, espera }: { cita: CitaDetalle; espera: number }) {
  const conPlan = !!cita.plan
  const conPago = !!cita.cobro
  const ayuda = 'Si crees que hubo un error o tuviste una emergencia, escríbenos y revisaremos tu caso.'
  if (cita.estado === 'Cancelada') {
    const motivo = cita.motivo_cancelacion ? ` Motivo: ${cita.motivo_cancelacion}.` : ''
    if (conPlan) return <p className="pc-texto" role="status"><strong>Se te devolvió 1 uso de tu plan.</strong> Puedes volver a usarlo mientras el plan siga vigente.{motivo}</p>
    return motivo ? <p className="pc-texto" role="status">{motivo.trim()}</p> : null
  }
  if (cita.estado !== 'No atendida') return null
  if (cita.excepcion_devolucion) {
    return <p className="pc-texto" role="status"><strong>La administración autorizó una excepción.</strong> {conPlan ? 'El uso volvió a tu plan.' : conPago ? 'Te devolvemos el valor pagado.' : 'Quedó registrado en tu historial.'}</p>
  }
  if (cita.motivo_no_atendida === 'Cliente ausente') {
    return (
      <p className="pc-texto" role="status">
        <strong>{conPlan ? 'Se descontó 1 uso de tu plan.' : conPago ? 'No se devuelve el valor pagado.' : 'La visita no se realizó.'}</strong>{' '}
        El profesional llegó en el horario acordado, esperó {espera} minutos y no fue posible realizar la visita. {ayuda}
      </p>
    )
  }
  if (cita.motivo_no_atendida === 'Profesional no asistió') {
    return <p className="pc-texto" role="status"><strong>Nuestro profesional no pudo asistir.</strong> {conPlan ? 'El uso volvió a tu plan.' : conPago ? 'Te devolvemos el valor pagado.' : 'Quedó registrado en tu historial.'}</p>
  }
  // Visitas anteriores a la política: el uso se devolvía.
  return conPlan ? <p className="pc-texto" role="status"><strong>El uso volvió a tu plan.</strong></p> : null
}

/** «Cómo se cubre»: plan (usa un uso) o pago individual, y el efecto de una cancelación o de una visita no atendida. */
export function CoberturaCita({ cita }: { cita: CitaDetalle }) {
  const politicas = usePoliticas().data
  const cerrada = (cita.estado === 'Cancelada' && !!cita.motivo_cancelacion) || cita.estado === 'No atendida'
  if (!cita.plan && !cita.cobro && !cita.devolucion && !cerrada) return null
  return (
    <Seccion titulo={cita.plan ? 'Cubierta por tu plan' : cita.cobro ? 'Pago de la atención' : 'Qué pasó con esta visita'}>
      <div className="pc-tarjeta pc-datos-en-linea">
        {cita.plan && (
          <Datos items={[
            { etiqueta: 'Plan', valor: cita.plan.nombre },
            { etiqueta: 'Uso', valor: usoDelPlan(cita) },
          ]} />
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
        <QuePaso cita={cita} espera={politicas?.no_atendida_espera_min ?? 15} />
      </div>
    </Seccion>
  )
}
