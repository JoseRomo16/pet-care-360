import { useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, CalendarCheck, CalendarPlus, CheckCircle2, Clock, CreditCard, RefreshCw, XCircle } from 'lucide-react'
import { irACheckout, useContinuarPago, usePago, useSimularPago, type Pago } from '../../lib/pagos'
import { dinero, fechaCorta, fechaLarga, hora, horaDeInstante } from '../../lib/format'
import { Alerta, AlertaError, Boton, BotonEnlace, ChipEstado, EstadoDevolucionCliente, Consulta, Datos, Seccion } from '../../components/ui'

function Recibo({ p }: { p: Pago }) {
  return (
    <Seccion titulo={p.estado === 'Aprobado' ? 'Comprobante de pago' : 'Detalle del pago'}>
      <div className="pc-tarjeta pc-datos-en-linea pc-comprobante__datos">
        <Datos items={[
          { etiqueta: 'Referencia', valor: <span className="pc-numerico">{p.referencia}</span> },
          p.tipo === 'cita'
            ? { etiqueta: 'Atención', valor: `${p.servicio} · ${p.mascota}` }
            : { etiqueta: 'Plan', valor: `${p.plan} · ${p.mascota}` },
          ...(p.tipo === 'cita' && p.fecha_cita && p.hora_cita
            ? [{ etiqueta: 'Cita', valor: `${fechaLarga(p.fecha_cita)}, ${hora(p.hora_cita)}` }] : []),
          { etiqueta: 'Valor', valor: <strong>{dinero(p.valor)}</strong> },
          { etiqueta: 'Medio', valor: p.medio_pago },
          { etiqueta: 'Estado', valor: <ChipEstado estado={p.estado} /> },
          ...(p.tipo === 'plan' && p.estado === 'Aprobado' && p.fecha_inicio && p.fecha_fin
            ? [{ etiqueta: 'Vigencia', valor: `${fechaCorta(p.fecha_inicio)} a ${fechaCorta(p.fecha_fin)}` }] : []),
          ...(p.estado_devolucion ? [{ etiqueta: 'Devolución', valor: <EstadoDevolucionCliente estado={p.estado_devolucion} /> }] : []),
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
 * Compra sin terminar: el cliente salió de la pasarela sin pagar. Hasta la hora límite puede volver a abrirla con este mismo
 * pago («Continuar al pago»): no se crea otra cita ni otro pago. La hora límite viene del pago, no es un número fijo.
 */
function PorPagar({ p, onContinuar, continuar }: { p: Pago; onContinuar: () => void; continuar: ReturnType<typeof useContinuarPago> }) {
  const limite = horaDeInstante(p.expira_en)
  return (
    <div className="pc-comprobante">
      <div className="pc-comprobante__icono pc-comprobante__icono--aviso"><Clock size={28} aria-hidden="true" /></div>
      <h1 className="pc-comprobante__titulo">Tu pago está pendiente</h1>
      <p className="pc-texto pc-muted">
        {p.tipo === 'cita'
          ? <>Tu horario está apartado, pero aún no has pagado. Tienes hasta las {limite} para completar el pago; después el horario se libera. Cuando se confirme el pago, tu cita quedará programada y te avisaremos cuando {p.profesional ? p.profesional.split(' ')[0] : 'el profesional'} la confirme.</>
          : <>Todavía no has pagado el plan. Tienes hasta las {limite} para completar el pago; después la compra se cancela.</>}
      </p>
      {p.reanudable && p.proveedor === 'wompi' && (
        <Boton icono={CreditCard} cargando={continuar.isPending} onClick={onContinuar}>Continuar al pago</Boton>
      )}
      <AlertaError error={continuar.error} titulo="No pudimos abrir el pago" />
    </div>
  )
}

/**
 * Retorno de la pasarela y recibo. La aprobación NUNCA sale de esta pantalla: la API la confirma por
 * webhook (o consultando a la pasarela) y aquí solo se muestra el estado, consultándolo mientras esté pendiente.
 */
export function ResultadoPago() {
  const { referencia = '' } = useParams()
  const [sp] = useSearchParams()
  const idRetorno = sp.get('id') ?? undefined
  const q = usePago(referencia, idRetorno)
  const continuar = useContinuarPago(referencia)
  const estado = q.data?.estado
  const tipo = q.data?.tipo
  const programada = tipo === 'cita' && q.data?.estado_cita !== 'Confirmada'
  // «Estamos confirmando» solo cuando la pasarela ya tiene una transacción de este pago (p. ej. PSE esperando al banco) o el
  // cliente vuelve de ella con su id. Sin transacción el pago sigue pendiente y se puede continuar.
  const confirmando = !!q.data?.id_transaccion || !!idRetorno
  useEffect(() => {
    document.title = `${estado === 'Aprobado' ? (tipo === 'cita' ? (programada ? 'Cita programada' : 'Cita confirmada') : 'Plan activado') : estado === 'Rechazado' ? 'Pago no completado' : confirmando ? 'Pago en proceso' : 'Pago pendiente'} · PetCare 360°`
  }, [estado, tipo, programada, confirmando])
  const abrirPasarela = () => continuar.mutate(undefined, {
    onSuccess: ({ checkout }) => { try { irACheckout(checkout) } catch { /* destino no permitido: no se abre */ } },
  })

  return (
    <div className="pc-pantalla">
      <Consulta q={q} tituloError="Estado de tu pago" volver={{ to: '/cliente/planes', texto: 'Volver a planes' }}>
        {(p) => {
          const vencido = p.estado === 'Rechazado' && p.estado_pasarela === 'EXPIRED'
          return (
          <>
            {/* Región viva: al pasar de «Pendiente» a «Aprobado» el sondeo cambia el resultado y se anuncia. */}
            <div role="status" aria-atomic="true">
            {p.estado === 'Aprobado' && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono"><CheckCircle2 size={28} aria-hidden="true" /></div>
                {/* Tras pagar la visita queda «Programada»: la confirma el profesional. No se promete lo que aún no pasó. */}
                <h1 className="pc-comprobante__titulo">{p.tipo === 'cita' ? `Pago recibido: tu cita está ${p.estado_cita === 'Confirmada' ? 'confirmada' : 'programada'}` : 'Plan activado'}</h1>
                <p className="pc-texto pc-muted">
                  {p.tipo === 'cita'
                    ? (p.estado_cita === 'Confirmada'
                      ? `${p.servicio} para ${p.mascota}: te enviamos los datos por correo.`
                      : `${p.servicio} para ${p.mascota}: te enviamos los datos por correo y te avisaremos cuando ${p.profesional ? p.profesional.split(' ')[0] : 'el profesional'} la confirme.`)
                    : `${p.plan} ya cubre a ${p.mascota}.`}
                </p>
              </div>
            )}
            {p.estado === 'Pendiente' && !confirmando && <PorPagar p={p} onContinuar={abrirPasarela} continuar={continuar} />}
            {p.estado === 'Pendiente' && confirmando && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono pc-comprobante__icono--aviso"><Clock size={28} aria-hidden="true" /></div>
                <h1 className="pc-comprobante__titulo">Estamos confirmando tu pago</h1>
                <p className="pc-texto pc-muted">
                  Esto puede tardar unos minutos (con PSE, hasta que el banco confirme). Puedes salir de esta página; {p.tipo === 'cita'
                    ? <>tu horario queda apartado mientras se confirma el pago. Cuando se confirme, tu cita quedará programada y te avisaremos cuando {p.profesional ? p.profesional.split(' ')[0] : 'el profesional'} la confirme.</>
                    : 'activaremos el plan apenas se confirme el pago.'}
                </p>
                <Boton variante="secondary" icono={RefreshCw} cargando={q.isFetching} onClick={() => q.refetch()}>Actualizar estado</Boton>
              </div>
            )}
            {(p.estado === 'Rechazado' || p.estado === 'Reembolsado') && (
              <div className="pc-comprobante">
                <div className="pc-comprobante__icono pc-comprobante__icono--error"><XCircle size={28} aria-hidden="true" /></div>
                <h1 className="pc-comprobante__titulo">{vencido ? 'El pago venció' : p.estado === 'Reembolsado' ? 'El pago fue devuelto' : 'El pago no se completó'}</h1>
                <p className="pc-texto pc-muted">
                  {p.estado === 'Reembolsado' ? 'Este pago fue devuelto.'
                    : vencido
                      ? (p.tipo === 'cita'
                        ? `El plazo para pagar terminó a las ${horaDeInstante(p.expira_en)} y el horario se liberó. No se te cobró nada. Elige otro horario para volver a intentarlo.`
                        : `El plazo para pagar terminó a las ${horaDeInstante(p.expira_en)}. No se activó el plan ni se te cobró nada. Vuelve al plan para intentarlo de nuevo.`)
                      : p.tipo === 'cita' ? 'No se te cobró y el horario se liberó. Puedes elegir otro horario y volver a intentarlo.'
                        : 'No se activó el plan ni se te cobró. Puedes intentarlo de nuevo.'}
                </p>
              </div>
            )}
            </div>
            <PanelSimulacion p={p} />
            <Recibo p={p} />
            <div className="pc-acciones">
              {p.tipo === 'cita' && p.id_cita && p.estado !== 'Rechazado' && (
                <BotonEnlace to={`/cliente/citas/${p.id_cita}`} icono={CalendarCheck}>Ver mi cita</BotonEnlace>
              )}
              {p.tipo === 'plan' && p.estado === 'Aprobado' && <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar una cita</BotonEnlace>}
              {p.tipo === 'plan' && p.estado === 'Rechazado' && <BotonEnlace to={`/cliente/planes/${p.id_plan}`}>{vencido ? 'Volver al plan' : 'Intentar de nuevo'}</BotonEnlace>}
              {p.tipo === 'cita' && p.estado === 'Rechazado' && <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Elegir otro horario</BotonEnlace>}
              <BotonEnlace to={p.tipo === 'cita' ? '/cliente/citas' : '/cliente/planes'} variante="secondary" icono={ArrowLeft}>
                {p.tipo === 'cita' ? 'Mis citas' : 'Volver a planes'}
              </BotonEnlace>
            </div>
            <p className="pc-texto pc-muted"><Link to="/ayuda">¿Dudas con este pago o con una devolución?</Link></p>
          </>
          )
        }}
      </Consulta>
    </div>
  )
}
