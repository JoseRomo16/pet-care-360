import { Download, Wallet } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { apiDescargar } from '../../../lib/api'
import { dinero, fechaCorta, hora } from '../../../lib/format'
import { enBogota, rutaMovimientos, useMovimientos, type FiltrosMovimientos, type Movimiento, type Rango } from '../../../lib/finanzas'
import { Alerta, AlertaError, Boton, ChipEstado, Consulta, Selector, Vacio } from '../../../components/ui'
import { CeldaFila, Tabla } from '../../../components/kit'
import { AvisoPrueba, Paginacion } from './comun'
import { useParamsUrl } from './estado-url'

function Fila({ m }: { m: Movimiento }) {
  const { dia, hhmm } = enBogota(m.fecha)
  const estado = m.tipo === 'devolucion' ? 'Procesada' : m.estado
  return (
    <tr>
      <td className="pc-col-amplia pc-fin__fecha">{fechaCorta(dia)}<span className="pc-tabla__secundario">{hora(hhmm)}</span></td>
      <CeldaFila className="pc-fin__concepto">
        {m.tipo === 'devolucion' ? `Devolución · ${m.concepto}` : m.concepto}
        <span className="pc-tabla__secundario">{[m.mascota, m.cliente].filter(Boolean).join(' · ')}</span>
        <span className="pc-tabla__secundario pc-solo-estrecho">{fechaCorta(dia)} · {hora(hhmm)}</span>
        <span className="pc-fin__chip pc-solo-estrecho"><ChipEstado estado={estado} /> {m.medio_pago}</span>
      </CeldaFila>
      <td className="pc-col-amplia">{m.medio_pago}</td>
      <td className="pc-col-amplia"><ChipEstado estado={estado} /></td>
      <td className={`pc-tabla__num pc-fin__monto${m.monto < 0 ? ' pc-fin__monto--neg' : ''}`}>{dinero(m.monto)}</td>
    </tr>
  )
}

/** Descarga el CSV del periodo y los filtros actuales. Un solo clic a la vez; los errores (p. ej. más de 10.000 filas) se muestran. */
function BotonCsv({ rango, filtros }: { rango: Rango; filtros: FiltrosMovimientos }) {
  const descarga = useMutation({
    mutationFn: async () => {
      const blob = await apiDescargar(`/finanzas/movimientos.csv${rutaMovimientos(rango, filtros)}`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `movimientos_${rango.desde}_${rango.hasta}.csv`
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
  })
  return (
    <div className="pc-fin-csv">
      <Boton variante="secondary" icono={Download} cargando={descarga.isPending} onClick={() => { if (!descarga.isPending) descarga.mutate() }}>
        Descargar CSV
      </Boton>
      <AlertaError error={descarga.error} titulo="No se pudo descargar" />
    </div>
  )
}

const ESTADOS_SIN_COBRO = ['Pendiente', 'Rechazado']

export function Movimientos({ rango }: { rango: Rango }) {
  const { get, poner } = useParamsUrl()
  const filtros: FiltrosMovimientos = { tipo: get('tipo'), origen: get('origen'), medio_pago: get('medio'), estado: get('estado') }
  const pag = Math.max(1, Number(get('pag')) || 1)
  const q = useMovimientos(rango, filtros, pag)
  const cambia = (k: string) => (e: { target: { value: string } }) => poner({ [k]: e.target.value })
  return (
    <>
      <div className="pc-fin-filtros">
        <Selector label="Tipo" required={false} value={filtros.tipo} onChange={cambia('tipo')}>
          <option value="">Todos</option><option value="pago">Pagos</option><option value="devolucion">Devoluciones</option>
        </Selector>
        <Selector label="Origen" required={false} value={filtros.origen} onChange={cambia('origen')}>
          <option value="">Todos</option><option value="plan">Planes</option><option value="cita">Atenciones sueltas</option>
        </Selector>
        <Selector label="Medio de pago" required={false} value={filtros.medio_pago} onChange={cambia('medio')}>
          <option value="">Todos</option>{['Tarjeta', 'PSE', 'Efectivo', 'Otro'].map((m) => <option key={m}>{m}</option>)}
        </Selector>
        <Selector label="Estado" required={false} value={filtros.estado} onChange={cambia('estado')}>
          <option value="">Suman al neto</option>
          <option value="Aprobado">Aprobado</option><option value="Reembolsado">Devuelto (pago)</option><option value="Procesada">Devolución procesada</option>
          <option value="Pendiente">Pendiente</option><option value="Rechazado">Rechazado</option>
        </Selector>
      </div>
      {ESTADOS_SIN_COBRO.includes(filtros.estado ?? '') && <Alerta tipo="info">Estos pagos no se cobraron: no suman en ninguna cifra de Finanzas.</Alerta>}
      <div className={`pc-fin-bloque${q.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={q.isPlaceholderData || undefined}>
      <Consulta q={q} esqueleto="tabla">
        {(r) => (
          <>
            <AvisoPrueba activo={r.modo_prueba} />
            {r.data.length === 0 ? (
              <Vacio icono={Wallet} titulo="No hay movimientos" texto="No hay pagos ni devoluciones con esos filtros en este periodo." />
            ) : (
              <Tabla etiqueta="Pagos y devoluciones del periodo" className="pc-fin-tabla" columnas={[
                { texto: 'Fecha', amplia: true }, { texto: 'Concepto' }, { texto: 'Medio', amplia: true }, { texto: 'Estado', amplia: true }, { texto: 'Monto', num: true },
              ]}>
                {r.data.map((m) => <Fila key={`${m.tipo}-${m.id_pago}`} m={m} />)}
              </Tabla>
            )}
            <Paginacion meta={r.meta} onIr={(p) => poner({ pag: p === 1 ? '' : String(p) })} cargando={q.isFetching} />
          </>
        )}
      </Consulta>
      </div>
      <BotonCsv rango={rango} filtros={filtros} />
    </>
  )
}
