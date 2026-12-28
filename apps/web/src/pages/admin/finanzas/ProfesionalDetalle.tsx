import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, HandCoins } from 'lucide-react'
import { dinero, fechaCorta } from '../../../lib/format'
import {
  dineroODefinir, enBogota, textoCalificacion, textoPorcentaje, useDetalleProfesional, useLiquidaciones, type DetalleProfesional, type FilaProfesional, type Rango, type VisitaProfesional,
} from '../../../lib/finanzas'
import { Alerta, Boton, Chip, Consulta, Seccion, Vacio } from '../../../components/ui'
import { CeldaFila, Tabla } from '../../../components/kit'
import { AvisoPrueba, Cifra, Paginacion } from './comun'
import { useParamsUrl } from './estado-url'
import { RegistrarPago } from './RegistrarPago'

function resultado(v: VisitaProfesional): string {
  if (v.estado === 'No atendida') return v.motivo === 'Profesional no asistió' ? 'El profesional no asistió' : 'Cliente ausente'
  return v.estado
}

function FilaVisita({ v }: { v: VisitaProfesional }) {
  const sinDefinir = v.tipo !== null && v.monto === null
  return (
    <tr>
      <CeldaFila className="pc-fin__concepto">
        <Link to={`/admin/citas/${v.id_cita}`} className="pc-fin__enlace">{v.servicio}</Link>
        <span className="pc-tabla__secundario">{fechaCorta(v.fecha)} · {v.hora_inicio}</span>
        <span className="pc-tabla__secundario">{v.mascota} · {v.cliente}</span>
        <span className="pc-fin__chip pc-solo-estrecho">{resultado(v)}{v.valor_producido !== null ? ` · ${dinero(v.valor_producido)}` : ''}</span>
      </CeldaFila>
      <td className="pc-col-amplia">
        {resultado(v)}
        {v.origen === 'sin_cobro' && <span className="pc-tabla__secundario"><Chip tono="aviso">Sin cobro</Chip></span>}
        {v.origen === 'plan' && <span className="pc-tabla__secundario">Parte de un plan</span>}
      </td>
      <td className="pc-tabla__num pc-col-amplia">{v.valor_producido === null ? '—' : dinero(v.valor_producido)}</td>
      <td className="pc-tabla__num">
        {v.tipo === null ? '—' : sinDefinir ? 'Sin definir' : dinero(v.monto ?? 0)}
        {v.liquidada && <span className="pc-tabla__secundario">Pagado</span>}
      </td>
    </tr>
  )
}

function Cabecera({ r, onPagar }: { r: DetalleProfesional; onPagar: () => void }) {
  const p: FilaProfesional = r.profesional
  const pp = p.por_pagar_periodo
  const sinPorcentaje = pp.sin_definir > 0
  return (
    <>
      <ul className="pc-resumen pc-fin-cifras" aria-label={`Cifras de ${p.nombre}`}>
        <Cifra label="Producido" valor={dinero(p.producido)} contexto={`${p.realizadas} ${p.realizadas === 1 ? 'realizada' : 'realizadas'}`} />
        <Cifra label="Ganado en el periodo" valor={dineroODefinir(p.ganado)} contexto={`Porcentaje: ${textoPorcentaje(p.porcentaje)}`} />
        <Cifra label="Por pagar en este periodo" valor={dineroODefinir(pp.monto)} contexto={`${pp.visitas} ${pp.visitas === 1 ? 'visita' : 'visitas'}`} />
        <Cifra label="Saldo total por pagar" valor={dineroODefinir(p.saldo.monto)} contexto="Todas las fechas: no depende del periodo" />
      </ul>
      {sinPorcentaje && (
        <Alerta tipo="aviso">
          {p.nombre} no tiene porcentaje de pago, así que no se calcula lo que se le debe. Defínelo en <Link to="/admin/personal">Personal</Link>: se completan sus
          visitas sin monto y podrás registrar el pago.
        </Alerta>
      )}
      <div className="pc-fin-csv">
        <Boton icono={HandCoins} onClick={onPagar} disabled={pp.visitas === 0 || sinPorcentaje}>Registrar pago</Boton>
        <p className="pc-texto pc-muted">
          {pp.visitas === 0 ? 'No hay visitas por pagar en este periodo.' : 'Registra que ya le pagaste lo de este periodo. La app no transfiere dinero.'}
          {' '}Calificación: {textoCalificacion(p.calificacion)}.
        </p>
      </div>
    </>
  )
}

function Historial({ id }: { id: number }) {
  const { get, poner } = useParamsUrl()
  const pag = Math.max(1, Number(get('lpag')) || 1)
  const q = useLiquidaciones(id, pag)
  return (
    <Seccion titulo="Pagos registrados">
      <Consulta q={q} esqueleto="tabla">
        {(r) => r.data.length === 0 ? (
          <p className="pc-texto pc-muted">Todavía no se ha registrado ningún pago a esta persona.</p>
        ) : (
          <>
            <Tabla etiqueta="Pagos registrados a este profesional" className="pc-fin-tabla" columnas={[
              { texto: 'Registrado' }, { texto: 'Visitas de', amplia: true }, { texto: 'Medio', amplia: true }, { texto: 'Total', num: true },
            ]}>
              {r.data.map((l) => (
                <tr key={l.id_liquidacion}>
                  <CeldaFila className="pc-fin__concepto">
                    {fechaCorta(enBogota(l.fecha_registro).dia)}
                    <span className="pc-tabla__secundario">{l.visitas} {l.visitas === 1 ? 'visita' : 'visitas'} · del {fechaCorta(l.desde)} al {fechaCorta(l.hasta)}</span>
                    {l.nota && <span className="pc-tabla__secundario">{l.nota}</span>}
                  </CeldaFila>
                  <td className="pc-col-amplia">{l.visitas} · del {fechaCorta(l.desde)} al {fechaCorta(l.hasta)}</td>
                  <td className="pc-col-amplia">{l.medio_pago}</td>
                  <td className="pc-tabla__num">{dinero(l.total)}</td>
                </tr>
              ))}
            </Tabla>
            <Paginacion meta={r.meta} onIr={(n) => poner({ lpag: n === 1 ? '' : String(n) })} cargando={q.isFetching} />
          </>
        )}
      </Consulta>
    </Seccion>
  )
}

/** Detalle de un profesional: cifras, sus visitas del periodo una por una, «Registrar pago» y el historial de pagos. */
export function ProfesionalDetalle({ id, rango }: { id: number; rango: Rango }) {
  const { get, poner, enlace } = useParamsUrl()
  const pag = Math.max(1, Number(get('pag')) || 1)
  const q = useDetalleProfesional(id, rango, pag)
  const [pagando, setPagando] = useState(false)
  return (
    <div className={`pc-fin-bloque${q.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={q.isPlaceholderData || undefined}>
      <Link to={enlace({ prof: '', lpag: '' })} className="pc-fin__volver"><ArrowLeft size={18} aria-hidden="true" />Todos los profesionales</Link>
      <Consulta q={q} esqueleto="tarjetas" volver={{ to: enlace({ prof: '' }), texto: 'Todos los profesionales' }}>
        {(r) => (
          <>
            <AvisoPrueba activo={r.modo_prueba} />
            <Seccion titulo={r.profesional.nombre}>
              <p className="pc-texto pc-muted">{r.profesional.cargo}{r.profesional.estado === 'Inactivo' ? ' · Inactivo' : ''}</p>
            </Seccion>
            <Cabecera r={r} onPagar={() => setPagando(true)} />
            <Seccion titulo="Visitas del periodo">
              {r.data.length === 0 ? (
                <Vacio icono={HandCoins} titulo="Sin visitas en este periodo" texto="Aquí aparece cada visita realizada, con el cliente ausente, cancelada o sin asistencia del profesional." />
              ) : (
                <Tabla etiqueta="Visitas del profesional" className="pc-fin-tabla" columnas={[
                  { texto: 'Visita' }, { texto: 'Resultado', amplia: true }, { texto: 'Valor', num: true, amplia: true }, { texto: 'Le corresponde', num: true },
                ]}>
                  {r.data.map((v) => <FilaVisita key={v.id_cita} v={v} />)}
                </Tabla>
              )}
              <Paginacion meta={r.meta} onIr={(n) => poner({ pag: n === 1 ? '' : String(n) })} cargando={q.isFetching} />
            </Seccion>
            <RegistrarPago abierto={pagando} onCerrar={() => setPagando(false)} r={r} />
            <Historial id={id} />
          </>
        )}
      </Consulta>
    </div>
  )
}

