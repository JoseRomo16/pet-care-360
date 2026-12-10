import { useState } from 'react'
import { useParams } from 'react-router'
import { ClipboardList, XCircle } from 'lucide-react'
import { useCambiarEstadoCita, useCita, useCitas, usePersonal, usePlanes } from '../../lib/queries'
import { fechaLarga, hoyISO } from '../../lib/format'
import type { EstadoCita } from '../../lib/types'
import { AlertaError, Boton, Campo, Consulta, Dialogo, Encabezado, Seccion, Selector, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { FilaCita } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'

const ESTADOS: EstadoCita[] = ['Programada', 'Confirmada', 'Realizada', 'Cancelada', 'No atendida']

function Cifra({ valor, label }: { valor: number | string; label: string }) {
  return <div className="pc-cifra"><span className="pc-cifra__valor">{valor}</span><span className="pc-cifra__label">{label}</span></div>
}

function Barras({ datos }: { datos: [string, number][] }) {
  const max = Math.max(1, ...datos.map(([, n]) => n))
  return (
    <div className="pc-barras">
      {datos.map(([k, n]) => (
        <div key={k} className="pc-barra">
          <span>{k}</span>
          <span className="pc-barra__pista" aria-hidden="true"><span className="pc-barra__relleno" style={{ display: 'block', width: `${(n / max) * 100}%` }} /></span>
          <span className="pc-barra__n">{n}</span>
        </div>
      ))}
    </div>
  )
}

/** Panel de operación: lo que pasa hoy y cómo se reparte el trabajo. */
export default function Panel() {
  const citas = useCitas()
  const personal = usePersonal()
  const planes = usePlanes(true)
  const hoy = hoyISO()

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Panel" sub={`Operación de ${fechaLarga(hoy)}.`} />
      <Consulta q={citas}>
        {(cs) => {
          const deHoy = cs.filter((c) => c.fecha === hoy).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
          const pendientes = cs.filter((c) => (c.estado === 'Programada' || c.estado === 'Confirmada') && c.fecha >= hoy).length
          const porEstado = ESTADOS.map((e) => [e, cs.filter((c) => c.estado === e).length] as [string, number])
          const porServicio = Object.entries(cs.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.servicio]: (acc[c.servicio] ?? 0) + 1 }), {}))
            .sort((a, b) => b[1] - a[1]).slice(0, 6)
          return (
            <>
              <div className="pc-cifras">
                <Cifra valor={deHoy.length} label="Visitas hoy" />
                <Cifra valor={pendientes} label="Por atender" />
                <Cifra valor={personal.data?.filter((p) => p.estado === 'Disponible').length ?? '–'} label="Profesionales disponibles" />
                <Cifra valor={planes.data?.filter((p) => p.estado === 'Activo').length ?? '–'} label="Planes activos" />
              </div>
              <Seccion titulo="Visitas de hoy">
                {deHoy.length === 0 ? <Vacio icono={ClipboardList} titulo="No hay visitas hoy" /> : (
                  <ul className="pc-lista">{deHoy.map((c) => <FilaCita key={c.id_cita} cita={c} conFecha={false} to={`/admin/citas/${c.id_cita}`} />)}</ul>
                )}
              </Seccion>
              <div style={{ display: 'grid', gap: 'var(--pc-space-5)', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                <Seccion titulo="Citas por estado"><div className="pc-tarjeta"><Barras datos={porEstado} /></div></Seccion>
                <Seccion titulo="Servicios más pedidos">
                  <div className="pc-tarjeta">{porServicio.length ? <Barras datos={porServicio} /> : <p className="pc-muted">Sin datos aún.</p>}</div>
                </Seccion>
              </div>
            </>
          )
        }}
      </Consulta>
    </div>
  )
}

export function CitasAdmin() {
  const [estado, setEstado] = useState<EstadoCita | ''>('')
  const [fecha, setFecha] = useState('')
  const [idPersonal, setIdPersonal] = useState('')
  const personal = usePersonal()
  const q = useCitas({ estado: estado || undefined, fecha: fecha || undefined, id_personal: idPersonal ? Number(idPersonal) : undefined })

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Citas" />
      <div className="pc-form__fila" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <Selector label="Estado" opcional value={estado} onChange={(e) => setEstado(e.target.value as EstadoCita | '')}>
          <option value="">Todos</option>{ESTADOS.map((e) => <option key={e}>{e}</option>)}
        </Selector>
        <Campo label="Fecha" type="date" opcional value={fecha} onChange={(e) => setFecha(e.target.value)} />
        <Selector label="Profesional" opcional value={idPersonal} onChange={(e) => setIdPersonal(e.target.value)}>
          <option value="">Todos</option>
          {personal.data?.map((p) => <option key={p.id_personal} value={p.id_personal}>{p.nombres} {p.apellidos}</option>)}
        </Selector>
      </div>
      <Consulta q={q}>
        {(cs) => cs.length === 0 ? <Vacio icono={ClipboardList} titulo="No hay citas con estos filtros" /> : (
          <>
            <p className="pc-muted" style={{ margin: 0 }} aria-live="polite">{cs.length} {cs.length === 1 ? 'cita' : 'citas'}</p>
            <ul className="pc-lista">
              {[...cs].sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))
                .map((c) => <FilaCita key={c.id_cita} cita={c} to={`/admin/citas/${c.id_cita}`} />)}
            </ul>
          </>
        )}
      </Consulta>
    </div>
  )
}

export function DetalleCitaAdmin() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const estado = useCambiarEstadoCita(id)
  const avisar = useAviso()
  const [cancelando, setCancelando] = useState(false)
  return (
    <div className="pc-pantalla">
      <Consulta q={q}>
        {(c) => (
          <>
            <Encabezado titulo={c.servicio} volver={{ to: '/admin/citas', texto: 'Citas' }} />
            <FichaCita cita={c}>
              <AlertaError error={estado.error} />
              <div className="pc-acciones">
                {c.estado === 'Programada' && (
                  <Boton variante="rol" cargando={estado.isPending} onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Cita confirmada') })}>Confirmar cita</Boton>
                )}
                {(c.estado === 'Programada' || c.estado === 'Confirmada') && (
                  <Boton variante="secondary" icono={XCircle} onClick={() => setCancelando(true)}>Cancelar cita</Boton>
                )}
              </div>
            </FichaCita>
            <Dialogo abierto={cancelando} onCerrar={() => setCancelando(false)} titulo="¿Cancelar esta cita?">
              <p style={{ margin: 0 }}>Avisa al cliente: el horario quedará libre.</p>
              <div className="pc-dialogo__acciones">
                <Boton variante="secondary" onClick={() => setCancelando(false)}>Conservar cita</Boton>
                <Boton variante="destructive" cargando={estado.isPending}
                  onClick={() => estado.mutate('Cancelada', { onSuccess: () => { setCancelando(false); avisar('Cita cancelada') } })}>Cancelar cita</Boton>
              </div>
            </Dialogo>
          </>
        )}
      </Consulta>
    </div>
  )
}
