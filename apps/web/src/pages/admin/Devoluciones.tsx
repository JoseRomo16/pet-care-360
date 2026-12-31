import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { RefreshCw, Undo2, CheckCheck } from 'lucide-react'
import { ApiError } from '../../lib/api'
import { useCierreVerificado, useDevoluciones, useMarcarDevuelta, useReintentarDevolucion, useResumenDevoluciones, type DevolucionAdmin } from '../../lib/devoluciones'
import { dinero, fechaCorta, hora } from '../../lib/format'
import type { EstadoDevolucion } from '../../lib/types'
import { Alerta, AlertaError, AreaTexto, Boton, ChipEstado, Consulta, Dialogo, Encabezado, Selector, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'

const ESTADOS: EstadoDevolucion[] = ['Pendiente manual', 'Solicitada', 'Fallida', 'Procesada']
const pendiente = (d: DevolucionAdmin) => d.estado !== 'Procesada'

/** Errores de «Marcar como devuelta» que abren el cierre verificado (solo en una anulación «Fallida»). */
const SIN_CONFIRMACION_POSIBLE = ['TRANSACCION_NO_ENCONTRADA', 'TRANSACCION_NO_COINCIDE']

/** Wompi no puede confirmar este cobro: el administrador revisa su panel, lo declara y deja constancia. */
function CierreVerificado({ d, motivo, onCerrar, onAviso }: { d: DevolucionAdmin; motivo: string; onCerrar: () => void; onAviso: (texto: string) => void }) {
  const cerrar = useCierreVerificado()
  const avisar = useAviso()
  const [confirmo, setConfirmo] = useState(false)
  const [nota, setNota] = useState('')
  return (
    <>
      <Alerta tipo="aviso"><p>{motivo}</p></Alerta>
      <p className="pc-texto">
        Si en el panel de Wompi compruebas que <strong className="pc-numerico">{dinero(d.monto)}</strong> ya le llegó a {d.cliente ?? 'el cliente'} (pago <span className="pc-numerico">{d.referencia}</span>),
        puedes cerrar la devolución. Quedan guardados tu nombre, la fecha y la nota.
      </p>
      <label className="pc-check">
        <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />
        <span className="pc-check__texto">Revisé el panel de Wompi y confirmo que el cliente recibió su dinero una sola vez.</span>
      </label>
      <AreaTexto label="Qué revisaste" value={nota} maxLength={400} onChange={(e) => setNota(e.target.value)}
        ayuda="Obligatorio (mínimo 10 caracteres). Ej.: en Wompi no hay reembolso; le transferimos el 12/01, comprobante 123." />
      <AlertaError error={cerrar.error} titulo="No se pudo cerrar" />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onCerrar}>Volver</Boton>
        <Boton icono={CheckCheck} cargando={cerrar.isPending} disabled={!confirmo || nota.trim().length < 10}
          onClick={() => cerrar.mutate({ id: d.id_devolucion, nota: nota.trim() }, {
            onSuccess: (r) => { onCerrar(); if (r.aviso) onAviso(r.aviso); else avisar('Devolución cerrada con verificación') },
          })}>
          Cerrar con verificación
        </Boton>
      </div>
    </>
  )
}

/** Diálogo para registrar una devolución hecha por fuera (panel de la pasarela, transferencia…). */
function MarcarDevuelta({ d, onCerrar, onAviso }: { d: DevolucionAdmin; onCerrar: () => void; onAviso: (texto: string) => void }) {
  const marcar = useMarcarDevuelta()
  const avisar = useAviso()
  const [nota, setNota] = useState('')
  const sinConfirmacion = marcar.error instanceof ApiError && SIN_CONFIRMACION_POSIBLE.includes(marcar.error.code)
  if (sinConfirmacion && d.estado === 'Fallida' && d.metodo === 'pasarela') {
    return <CierreVerificado d={d} motivo={marcar.error!.message} onCerrar={onCerrar} onAviso={onAviso} />
  }
  return (
    <>
      <p className="pc-texto">
        Registra que ya devolviste <strong className="pc-numerico">{dinero(d.monto)}</strong> a {d.cliente ?? 'el cliente'} (pago <span className="pc-numerico">{d.referencia}</span>).
        Se le enviará un correo avisando que la devolución fue procesada.
      </p>
      <AreaTexto label="Cómo se devolvió" value={nota} maxLength={500} onChange={(e) => setNota(e.target.value)}
        ayuda="Ej.: anulación manual en el panel de Wompi, transferencia a su cuenta el 12/01." />
      <AlertaError error={marcar.error} titulo="No se pudo registrar" />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onCerrar}>Volver</Boton>
        <Boton icono={CheckCheck} cargando={marcar.isPending} disabled={nota.trim().length < 3}
          onClick={() => marcar.mutate({ id: d.id_devolucion, nota: nota.trim() }, {
            // Si Wompi ya había devuelto el dinero, la devolución se cerró sola: la advertencia queda fija en la página.
            onSuccess: (r) => { onCerrar(); if (r.aviso) onAviso(r.aviso); else avisar('Devolución marcada como devuelta') },
          })}>
          Marcar como devuelta
        </Boton>
      </div>
    </>
  )
}

function Fila({ d, onAviso }: { d: DevolucionAdmin; onAviso: (texto: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const reintentar = useReintentarDevolucion()
  return (
    <li className="pc-tarjeta pc-devolucion">
      <div className="pc-plan-suscrito__cabeza">
        <h3 className="pc-tarjeta__titulo">{dinero(d.monto)} · {d.id_cliente ? <Link className="pc-enlace-cliente" to={`/admin/clientes/${d.id_cliente}`}>{d.cliente}</Link> : 'Cliente'}</h3>
        <ChipEstado estado={d.estado} />
      </div>
      <p className="pc-texto pc-muted">
        {d.servicio ?? 'Atención'}{d.mascota ? ` · ${d.mascota}` : ''}
        {d.fecha_cita && d.hora_cita ? ` · cita del ${fechaCorta(d.fecha_cita)} ${hora(d.hora_cita)}` : ''}
      </p>
      <dl className="pc-datos pc-datos--filas">
        <div className="pc-datos__fila"><dt>Pago</dt><dd className="pc-numerico">{d.referencia} · {d.medio_pago}</dd></div>
        <div className="pc-datos__fila"><dt>Cliente</dt><dd>{d.cliente_correo ?? '—'}</dd></div>
        <div className="pc-datos__fila"><dt>Solicitada</dt><dd>{fechaCorta(d.fecha_solicitud)} · {d.metodo === 'pasarela' ? 'automática (pasarela)' : 'manual'}</dd></div>
        {d.nota && <div className="pc-datos__fila"><dt>Nota</dt><dd>{d.nota}</dd></div>}
      </dl>
      {pendiente(d) && (
        <>
          <AlertaError error={reintentar.error} titulo="No se pudo reintentar" />

          <div className="pc-plan-suscrito__acciones">
            {d.metodo === 'pasarela' && (d.estado === 'Fallida' || d.estado === 'Solicitada') && (
              <Boton variante="secondary" icono={RefreshCw} cargando={reintentar.isPending} onClick={() => reintentar.mutate(d.id_devolucion, { onSuccess: (r) => { if (r.aviso) onAviso(r.aviso) } })}>Reintentar anulación</Boton>
            )}
            <Boton icono={CheckCheck} onClick={() => setAbierto(true)}>Marcar como devuelta</Boton>
          </div>
          <Dialogo abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Marcar como devuelta">
            <MarcarDevuelta d={d} onCerrar={() => setAbierto(false)} onAviso={onAviso} />
          </Dialogo>
        </>
      )}
    </li>
  )
}

/** Cola de devoluciones: citas pagadas que se cancelaron o no se realizaron por nuestra causa. Lo automático se resuelve solo; lo demás lo cierra el administrador. */
export default function Devoluciones() {
  const [estado, setEstado] = useState<EstadoDevolucion | ''>('')
  const [aviso, setAviso] = useState<string | null>(null)
  const q = useDevoluciones(estado || undefined)
  // `?id=` (desde la ficha del cliente) muestra solo esa devolución.
  const [sp, setSp] = useSearchParams()
  const id = Number(sp.get('id')) || null
  const resumen = useResumenDevoluciones()
  const r = resumen.data
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Devoluciones"
        sub={r ? (r.pendientes === 0 ? 'No hay devoluciones pendientes.' : `${r.pendientes} por resolver, por un total de ${dinero(r.monto_pendiente)}.`) : 'Dinero por devolver de citas pagadas que se cancelaron o no se realizaron por nuestra causa.'} />
      {aviso && (
        <Alerta tipo="aviso">
          <p>{aviso}</p>
          <Boton variante="secondary" onClick={() => setAviso(null)}>Entendido</Boton>
        </Alerta>
      )}
      {id ? (
        <div><Boton variante="secondary" onClick={() => setSp({}, { replace: true })}>Ver todas las devoluciones</Boton></div>
      ) : (
        <div className="pc-filtro-simple">
          <Selector label="Estado" required={false} value={estado} onChange={(e) => setEstado(e.target.value as EstadoDevolucion | '')}>
            <option value="">Todas</option>{ESTADOS.map((e) => <option key={e}>{e}</option>)}
          </Selector>
        </div>
      )}
      <Consulta q={q}>
        {(todas) => {
          const ds = id ? todas.filter((d) => d.id_devolucion === id) : todas
          if (ds.length > 0) return <ul className="pc-lista-tarjetas" aria-label="Devoluciones">{ds.map((d) => <Fila key={d.id_devolucion} d={d} onAviso={setAviso} />)}</ul>
          return id
            ? <Vacio icono={Undo2} titulo="No encontramos esa devolución" texto="Puede ser muy antigua o de un pago del otro modo (de prueba o real)." />
            : <Vacio icono={Undo2} titulo="No hay devoluciones" texto="Cuando se cancele una cita pagada, el profesional no asista o autorices una excepción, aparecerá aquí." />
        }}
      </Consulta>
    </div>
  )
}
