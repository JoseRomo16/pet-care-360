import { Link } from 'react-router'
import { Wallet } from 'lucide-react'
import { dinero, fechaCorta } from '../../../lib/format'
import { comparar, useResumenFinanzas, type Rango, type ResumenFinanzas } from '../../../lib/finanzas'
import { Alerta, Consulta, Seccion, Vacio } from '../../../components/ui'
import { Grafica, TablaSerie } from './Grafica'
import { AvisoPrueba, Cifra } from './comun'

function ResumenListo({ r }: { r: ResumenFinanzas }) {
  const t = r.totales
  const sinMovimiento = t.bruto === 0 && t.devoluciones === 0
  const unidad = r.granularidad === 'mes' ? 'mes' : 'día'
  return (
    <>
      <AvisoPrueba activo={r.modo_prueba} />
      <ul className="pc-resumen pc-fin-cifras" aria-label="Cifras del periodo">
        <Cifra label="Cobrado" valor={dinero(t.bruto)} contexto={`${t.cantidad_pagos} ${t.cantidad_pagos === 1 ? 'pago' : 'pagos'}`} />
        <Cifra label="Devuelto" valor={dinero(t.devoluciones)} />
        <Cifra label="Neto" valor={dinero(t.neto)} contexto={comparar(t, r.anterior)} />
        <Cifra label="Planes vendidos" valor={dinero(r.desglose.por_origen.plan)} contexto={`Atenciones sueltas: ${dinero(r.desglose.por_origen.cita)}`} />
      </ul>
      <Seccion titulo="Servicio prestado">
        <dl className="pc-datos pc-datos--filas pc-tarjeta">
          <div className="pc-datos__fila"><dt>Valor de las visitas hechas en el periodo</dt><dd>{dinero(r.producido)}</dd></div>
          <div className="pc-datos__fila"><dt>Pagado por planes vigentes y aún sin prestar (hoy)</dt><dd>{dinero(r.por_prestar)}</dd></div>
        </dl>
        <p className="pc-texto pc-muted">
          Una visita hecha, o con el cliente ausente, vale lo que se pagó por ella (en un plan, su parte del precio). No depende de cuándo se cobró.
          Lo «por prestar» no es ingreso perdido: es plata de planes que todavía tienen visitas por hacer.
        </p>
      </Seccion>
      {t.por_devolver > 0 && (
        <Alerta tipo="info">
          Hay <strong className="pc-numerico">{dinero(t.por_devolver)}</strong> por devolver que todavía no se resta del neto.{' '}
          <Link to="/admin/devoluciones">Ver devoluciones</Link>
        </Alerta>
      )}
      {sinMovimiento ? (
        <Vacio icono={Wallet} titulo="No hubo ingresos en este periodo" texto="Cuando un cliente pague un plan o una atención, aparecerá aquí." />
      ) : (
        <>
          <Seccion titulo={`Neto por ${unidad}`}>
            <Grafica puntos={r.serie} granularidad={r.granularidad} />
            <details className="pc-fin-tabla-alterna">
              <summary>Ver como tabla</summary>
              <TablaSerie puntos={r.serie} granularidad={r.granularidad} />
            </details>
          </Seccion>
          <Seccion titulo="De dónde vino">
            <dl className="pc-datos pc-datos--filas pc-tarjeta">
              <div className="pc-datos__fila"><dt>Planes</dt><dd>{dinero(r.desglose.por_origen.plan)}</dd></div>
              <div className="pc-datos__fila"><dt>Atenciones sueltas</dt><dd>{dinero(r.desglose.por_origen.cita)}</dd></div>
              {r.desglose.por_medio.map((m) => (
                <div className="pc-datos__fila" key={m.medio_pago}><dt>Pagado con {m.medio_pago}</dt><dd>{dinero(m.bruto)}</dd></div>
              ))}
            </dl>
          </Seccion>
        </>
      )}
      <p className="pc-texto pc-muted">
        Cobrado = dinero que entró entre el {fechaCorta(r.desde)} y el {fechaCorta(r.hasta)}, por fecha de pago. Neto = cobrado menos lo ya devuelto;
        no descuenta la comisión de la pasarela de pagos. Es un control interno, no reemplaza la contabilidad ni la facturación.
      </p>
    </>
  )
}

export function Resumen({ rango }: { rango: Rango }) {
  const q = useResumenFinanzas(rango)
  return (
    <div className={`pc-fin-bloque${q.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={q.isPlaceholderData || undefined}>
      <Consulta q={q} esqueleto="tarjetas">{(r) => <ResumenListo r={r} />}</Consulta>
    </div>
  )
}
