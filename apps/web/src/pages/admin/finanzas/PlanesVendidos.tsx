import { Tags } from 'lucide-react'
import { dinero, fechaCorta } from '../../../lib/format'
import { enBogota, usePlanesVendidos, type FiltrosPlanes, type PlanVendido } from '../../../lib/finanzas'
import { ChipEstado, Consulta, Selector, Seccion, Vacio } from '../../../components/ui'
import { CeldaFila, Tabla } from '../../../components/kit'
import { AvisoPrueba, Paginacion } from './comun'
import { useParamsUrl } from './estado-url'

const diasTexto = (n: number) => (n === 0 ? 'vence hoy' : n === 1 ? 'queda 1 día' : `quedan ${n} días`)

function Fila({ p }: { p: PlanVendido }) {
  return (
    <tr>
      <CeldaFila className="pc-fin__concepto">
        {p.cliente}
        <span className="pc-tabla__secundario">{p.mascota}</span>
        <span className="pc-fin__chip pc-solo-estrecho"><ChipEstado estado={p.estado_efectivo} /> {p.plan} · {dinero(p.valor_pagado)}</span>
      </CeldaFila>
      <td className="pc-col-amplia">{p.plan}</td>
      <td className="pc-tabla__num pc-col-amplia">{dinero(p.valor_pagado)}</td>
      <td className="pc-col-amplia">{fechaCorta(enBogota(p.fecha_pago).dia)}</td>
      <td className="pc-fin__nowrap">
        {fechaCorta(p.fecha_fin)}
        {p.estado_efectivo === 'Vigente' && <span className="pc-tabla__secundario">{diasTexto(p.vigencia_restante_dias)}</span>}
      </td>
      <td className="pc-col-amplia"><ChipEstado estado={p.estado_efectivo} /></td>
      <td className="pc-tabla__num">{p.usos_usados} de {p.usos_incluidos}</td>
    </tr>
  )
}

/** Una fila por compra de plan con su estado de hoy y cuántos usos lleva. No depende del periodo: es el estado actual de lo vendido. */
export function PlanesVendidos() {
  const { get, poner } = useParamsUrl()
  const filtros: FiltrosPlanes = { estado: get('p_estado'), id_plan: get('p_plan'), vence_en_dias: get('p_vence') }
  const pag = Math.max(1, Number(get('pag')) || 1)
  const q = usePlanesVendidos(filtros, pag)
  const cambia = (k: string) => (e: { target: { value: string } }) => poner({ [k]: e.target.value })
  return (
    <>
      <div className="pc-fin-filtros">
        <Selector label="Estado" required={false} value={filtros.estado} onChange={cambia('p_estado')}>
          <option value="">Todos</option>{['Vigente', 'Agotado', 'Vencido', 'Cancelada'].map((e) => <option key={e}>{e}</option>)}
        </Selector>
        <Selector label="Plan" required={false} value={filtros.id_plan} onChange={cambia('p_plan')}>
          <option value="">Todos</option>
          {(q.data?.por_plan ?? []).map((p) => <option key={p.id_plan} value={p.id_plan}>{p.plan}</option>)}
        </Selector>
        <Selector label="Vencimiento" required={false} value={filtros.vence_en_dias} onChange={cambia('p_vence')}>
          <option value="">Cualquiera</option><option value="7">Vencen en 7 días</option><option value="15">Vencen en 15 días</option><option value="30">Vencen en 30 días</option>
        </Selector>
      </div>
      <div className={`pc-fin-bloque${q.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={q.isPlaceholderData || undefined}>
      <Consulta q={q} esqueleto="tabla">
        {(r) => (
          <>
            <AvisoPrueba activo={r.modo_prueba} />
            {r.por_plan.length > 0 && (
              <Seccion titulo="Ventas por plan">
                <dl className="pc-datos pc-datos--filas pc-tarjeta">
                  {r.por_plan.map((p) => (
                    <div className="pc-datos__fila" key={p.id_plan}>
                      <dt>{p.plan} · {p.cantidad} {p.cantidad === 1 ? 'venta' : 'ventas'}</dt><dd>{dinero(p.ingresos)}</dd>
                    </div>
                  ))}
                </dl>
              </Seccion>
            )}
            {r.data.length === 0 ? (
              <Vacio icono={Tags} titulo="No hay planes vendidos" texto="Aquí aparece cada plan que un cliente pagó, con su vencimiento y sus usos." />
            ) : (
              <Tabla etiqueta="Planes vendidos" className="pc-fin-tabla" columnas={[
                { texto: 'Cliente' }, { texto: 'Plan', amplia: true }, { texto: 'Pagado', num: true, amplia: true }, { texto: 'Fecha de pago', amplia: true },
                { texto: 'Vence' }, { texto: 'Estado', amplia: true }, { texto: 'Usos', num: true },
              ]}>
                {r.data.map((p) => <Fila key={p.id_suscripcion} p={p} />)}
              </Tabla>
            )}
            <Paginacion meta={r.meta} onIr={(n) => poner({ pag: n === 1 ? '' : String(n) })} cargando={q.isFetching} />
          </>
        )}
      </Consulta>
      </div>
    </>
  )
}
