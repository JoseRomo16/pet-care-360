import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ArrowLeft, CalendarPlus, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react'
import { usePago, useSimularPago, type Pago } from '../../lib/pagos'
import { dinero, fechaCorta } from '../../lib/format'
import { Alerta, Boton, BotonEnlace, ChipEstado, Consulta, Datos, Seccion } from '../../components/ui'

function Recibo({ p }: { p: Pago }) {
  return (
    <Seccion titulo={p.estado === 'Aprobado' ? 'Comprobante de pago' : 'Detalle del pago'}>
      <div className="pc-tarjeta pc-datos-en-linea pc-comprobante__datos">
        <Datos items={[
          { etiqueta: 'Referencia', valor: <span className="pc-numerico">{p.referencia}</span> },
          { etiqueta: 'Plan', valor: `${p.plan} · ${p.mascota}` },
          { etiqueta: 'Valor', valor: <strong>{dinero(p.valor)}</strong> },
          { etiqueta: 'Medio', valor: p.medio_pago },
          { etiqueta: 'Estado', valor: <ChipEstado estado={p.estado} /> },
          ...(p.estado === 'Aprobado' ? [{ etiqueta: 'Vigencia', valor: `${fechaCorta(p.fecha_inicio)} a ${fechaCorta(p.fecha_fin)}` }] : []),
        ]} />
      </div>
    </Seccion>
  )
}

/** Solo desarrollo: la pasarela simulada no cobra; estos botones hacen el papel del webhook. */
function PanelSimulacion({ p }: { p: Pago }) {
  const simular = useSimularPago(p.referencia)
  if (p.proveedor !== 'simulada' || p.estado !== 'Pendiente') return null
  return (
    <Seccion titulo="Pasarela simulada (desarrollo)">
      <Alerta tipo="aviso">No se realiza ningún cobro. Elige el resultado que quieres simular.</Alerta>
      <div className="pc-acciones">
        <Boton cargando={simular.isPending} onClick={() => simular.mutate('aprobado')}>Simular pago aprobado</Boton>
        <Boton variante="secondary" disabled={simular.isPending} onClick={() => simular.mutate('rechazado')}>Simular pago rechazado</Boton>
      </div>
    </Seccion>
  )
}

/**
 * Retorno de la pasarela y recibo. La aprobación NUNCA sale de esta pantalla: la API la confirma por
 * webhook (o consultando a la pasarela) y aquí solo se muestra el estado, consultándolo mientras esté pendiente.
 */
export function ResultadoPago() {
  const { referencia = '' } = useParams()
  const [sp] = useSearchParams()
  const q = usePago(referencia, sp.get('id') ?? undefined)
  const estado = q.data?.estado
  useEffect(() => {
    document.title = `${estado === 'Aprobado' ? 'Plan activado' : estado === 'Rechazado' ? 'Pago no completado' : 'Pago en proceso'} · PetCare 360°`
  }, [estado])

  return (
    <div className="pc-pantalla">
      <Consulta q={q} tituloError="Estado de tu pago" volver={{ to: '/cliente/planes', texto: 'Volver a planes' }}>
        {(p) => (
          <>
            {/* Región viva: al pasar de «Pendiente» a «Aprobado» el sondeo cambia el resultado y se anuncia. */}
            <div role="status" aria-atomic="true">
            {p.estado === 'Aprobado' && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono"><CheckCircle2 size={28} aria-hidden="true" /></div>
                <h1 className="pc-comprobante__titulo">Plan activado</h1>
                <p className="pc-texto pc-muted">{p.plan} ya cubre a {p.mascota}.</p>
              </div>
            )}
            {p.estado === 'Pendiente' && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono pc-comprobante__icono--aviso"><Clock size={28} aria-hidden="true" /></div>
                <h1 className="pc-comprobante__titulo">Estamos confirmando tu pago</h1>
                <p className="pc-texto pc-muted">
                  Con PSE puede tardar unos minutos. Puedes salir de esta página: activaremos el plan apenas el banco confirme.
                </p>
                <Boton variante="secondary" icono={RefreshCw} cargando={q.isFetching} onClick={() => q.refetch()}>Actualizar estado</Boton>
              </div>
            )}
            {(p.estado === 'Rechazado' || p.estado === 'Reembolsado') && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono pc-comprobante__icono--error"><XCircle size={28} aria-hidden="true" /></div>
                <h1 className="pc-comprobante__titulo">{p.estado_pasarela === 'EXPIRED' ? 'El pago venció' : 'El pago no se completó'}</h1>
                <p className="pc-texto pc-muted">No se activó el plan ni se te cobró. Puedes intentarlo de nuevo.</p>
              </div>
            )}
            </div>
            <PanelSimulacion p={p} />
            <Recibo p={p} />
            <div className="pc-acciones">
              {p.estado === 'Aprobado' && <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar una cita</BotonEnlace>}
              {p.estado === 'Rechazado' && <BotonEnlace to={`/cliente/planes/${p.id_plan}`}>Intentar de nuevo</BotonEnlace>}
              <BotonEnlace to="/cliente/planes" variante="secondary" icono={ArrowLeft}>Volver a planes</BotonEnlace>
            </div>
          </>
        )}
      </Consulta>
    </div>
  )
}
