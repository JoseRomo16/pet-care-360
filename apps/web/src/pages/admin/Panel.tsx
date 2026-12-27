import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ChevronDown, ChevronRight, ClipboardList, SearchX, SlidersHorizontal, X, XCircle } from 'lucide-react'
import { useCambiarEstadoCita, useCita, useCitas, usePersonal } from '../../lib/queries'
import { efectoDeCancelar, useResumenDevoluciones } from '../../lib/devoluciones'
import { dinero, diaSemanaCorto, fechaCorta, fechaLarga, hora, hoyISO } from '../../lib/format'
import type { Cita, EstadoCita } from '../../lib/types'
import { AlertaError, Boton, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Seccion, Selector, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { FichaCita } from '../../components/DetalleCita'
import { ReprogramarCita } from '../../components/ReprogramarCita'
import { AtajosTeclado } from '../../components/AtajosTeclado'
import { useAtajosTabla } from '../../lib/useAtajosTabla'

const ESTADOS: EstadoCita[] = ['Programada', 'Confirmada', 'Realizada', 'Cancelada', 'No atendida']

/** Tono de la barra por estado: el mismo par de color que el chip de ese estado. */
const TONO_BARRA: Record<string, string> = {
  Programada: 'info', Confirmada: 'exito', Realizada: 'neutro', Cancelada: 'peligro', 'No atendida': 'aviso',
}

const porcentaje = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 0 })

/** Cifra del resumen (las cuatro con el mismo peso): qué es, el número y una línea de contexto; toda la celda lleva a su gestión. */
function Cifra({ valor, label, contexto, to }: {
  valor: number | string; label: string; contexto?: string; to: string
}) {
  return (
    <li className="pc-resumen__celda">
      <Link to={to} className="pc-resumen__item">
        <span className="pc-resumen__label">{label}<ChevronRight className="pc-resumen__ir" size={16} aria-hidden="true" /></span>
        <span className="pc-resumen__valor">{valor}</span>
        {contexto && <span className="pc-resumen__contexto">{contexto}</span>}
      </Link>
    </li>
  )
}

/** Reparto en barras: etiqueta y cifra en una línea, la barra debajo (el largo es un rect SVG, sin estilos en línea). */
function Barras({ datos, etiqueta, tonos }: { datos: [string, number][]; etiqueta: string; tonos?: Record<string, string> }) {
  const max = Math.max(1, ...datos.map(([, n]) => n))
  const total = datos.reduce((s, [, n]) => s + n, 0)
  return (
    <ul className="pc-reparto" aria-label={etiqueta}>
      {datos.map(([k, n]) => (
        <li key={k} className="pc-reparto__fila" data-tono={tonos?.[k]}>
          <span className="pc-reparto__k">{k}</span>
          <span className="pc-reparto__n">
            {n}<span className="pc-reparto__pct">{porcentaje.format(total ? n / total : 0)}</span>
          </span>
          <span className="pc-reparto__pista" aria-hidden="true">
            <svg className="pc-reparto__svg" viewBox="0 0 100 1" preserveAspectRatio="none" focusable="false">
              <rect className="pc-reparto__rect" width={(n / max) * 100} height="1" />
            </svg>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Fecha de tabla: «lun 14 dic 2026» (día de la semana para agendar, año para el histórico). */
const fechaTabla = (iso: string) => `${diaSemanaCorto(iso)} ${fechaCorta(iso)}`

/** Panel de operación: lo que pasa hoy y cómo se reparte el trabajo. */
export default function Panel() {
  const citas = useCitas()
  const personal = usePersonal()
  const devoluciones = useResumenDevoluciones()
  const hoy = hoyISO()

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Panel" sub={`Operación de ${fechaLarga(hoy)}.`} acciones={<AtajosTeclado />} />
      <Consulta q={citas}>
        {(cs) => {
          const deHoy = cs.filter((c) => c.fecha === hoy).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
          const porConfirmar = cs.filter((c) => c.estado === 'Programada' && c.fecha >= hoy).length
          const confirmadas = cs.filter((c) => c.estado === 'Confirmada' && c.fecha >= hoy).length
          const pendientes = porConfirmar + confirmadas
          const ahora = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
          const siguienteHoy = deHoy.find((c) => c.hora_inicio.slice(0, 5) >= ahora && (c.estado === 'Programada' || c.estado === 'Confirmada'))
          const equipo = personal.data ?? []
          const disponibles = equipo.filter((p) => p.estado === 'Disponible').length
          const porEstado = ESTADOS.map((e) => [e, cs.filter((c) => c.estado === e).length] as [string, number])
          const porServicio = Object.entries(cs.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.servicio]: (acc[c.servicio] ?? 0) + 1 }), {}))
            .sort((a, b) => b[1] - a[1]).slice(0, 6)
          return (
            <>
              <ul className="pc-resumen" aria-label="Resumen de la operación">
                <Cifra to="/admin/citas" valor={pendientes} label="Visitas por atender"
                  contexto={pendientes === 0 ? 'No hay visitas pendientes.' : `${porConfirmar} sin confirmar y ${confirmadas} ${confirmadas === 1 ? 'confirmada' : 'confirmadas'}.`} />
                <Cifra to="/admin/citas" valor={deHoy.length} label="Visitas hoy"
                  contexto={siguienteHoy ? `La siguiente a las ${hora(siguienteHoy.hora_inicio)}` : 'Sin más visitas hoy'} />
                <Cifra to="/admin/personal" valor={personal.data ? disponibles : '–'} label="Profesionales disponibles"
                  contexto={personal.data ? `De ${equipo.length} en el equipo` : undefined} />
                <Cifra to="/admin/devoluciones" valor={devoluciones.data?.pendientes ?? '–'} label="Devoluciones por resolver"
                  contexto={devoluciones.data ? (devoluciones.data.pendientes === 0 ? 'Nada pendiente.' : `${dinero(devoluciones.data.monto_pendiente)} por devolver.`) : undefined} />
              </ul>
              <div className="pc-panel">
                <Seccion titulo="Visitas de hoy" accion={<Link className="pc-enlace-seccion" to="/admin/citas">Ver todas las citas</Link>}>
                  {deHoy.length === 0 ? <Vacio nivel="h3" icono={ClipboardList} titulo="No hay visitas hoy" /> : (
                    <TablaCitas citas={deHoy} conFecha={false} etiqueta="Visitas de hoy por hora" />
                  )}
                </Seccion>
                {cs.length === 0 ? (
                  <Seccion titulo="Actividad">
                    <p className="pc-tarjeta pc-texto pc-muted">Aún no hay citas: el reparto por estado y los servicios más pedidos aparecerán con la primera.</p>
                  </Seccion>
                ) : (
                  <div className="pc-panel__lateral">
                    <Seccion titulo="Citas por estado">
                      <div className="pc-tarjeta"><Barras datos={porEstado} etiqueta="Citas por estado" tonos={TONO_BARRA} /></div>
                    </Seccion>
                    <Seccion titulo="Servicios más pedidos">
                      <div className="pc-tarjeta"><Barras datos={porServicio} etiqueta="Servicios más pedidos" /></div>
                    </Seccion>
                  </div>
                )}
              </div>
            </>
          )
        }}
      </Consulta>
    </div>
  )
}

/**
 * Tabla densa de citas. En pantallas estrechas las columnas secundarias se ocultan
 * y su contenido baja como segunda línea de la celda principal. Toda la fila lleva al detalle.
 * Con teclado: j/k recorren las filas y Enter u o abren la activa (useAtajosTabla).
 */
function TablaCitas({ citas, conFecha = true, etiqueta, alta }: {
  citas: Cita[]; conFecha?: boolean; etiqueta: string; alta?: boolean
}) {
  const nav = useAtajosTabla(citas.length, citas.map((c) => c.id_cita).join(','))
  return (
    <div className={`pc-tabla-envoltura${alta ? ' pc-tabla-envoltura--alta' : ''}`}>
      <table className="pc-tabla pc-tabla--compacta pc-citas">
        <caption className="pc-sr">{etiqueta}</caption>
        <thead>
          <tr>
            {conFecha && <th scope="col">Fecha</th>}
            <th scope="col" className={conFecha ? 'pc-col-amplia' : undefined}>Hora</th>
            <th scope="col">Servicio</th>
            <th scope="col" className="pc-col-amplia">Mascota</th>
            {conFecha && <th scope="col" className="pc-col-amplia">Dirección</th>}
            <th scope="col" className="pc-col-amplia">Profesional</th>
            <th scope="col" className="pc-col-amplia">Estado</th>
          </tr>
        </thead>
        <tbody>
          {citas.map((c, i) => (
            <tr key={c.id_cita} {...nav.fila(i)}>
              {conFecha && (
                <td className="pc-citas__fecha">
                  {fechaTabla(c.fecha)}
                  <span className="pc-tabla__secundario pc-solo-estrecho">{hora(c.hora_inicio)}</span>
                </td>
              )}
              <td className={`pc-citas__hora${conFecha ? ' pc-col-amplia' : ''}`}>{hora(c.hora_inicio)}</td>
              <td className="pc-citas__servicio">
                <Link className="pc-tabla__enlace" to={`/admin/citas/${c.id_cita}`} {...nav.foco(i)}>{c.servicio}</Link>
                <span className="pc-tabla__secundario pc-solo-estrecho">{c.mascota} con {c.personal}</span>
                <span className="pc-citas__chip pc-solo-estrecho"><ChipEstado estado={c.estado} /></span>
              </td>
              <td className="pc-col-amplia">{c.mascota}</td>
              {conFecha && <td className="pc-col-amplia pc-citas__direccion">{c.direccion_atencion}</td>}
              <td className="pc-col-amplia pc-citas__persona">{c.personal}</td>
              <td className="pc-col-amplia"><ChipEstado estado={c.estado} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CitasAdmin() {
  const [estado, setEstado] = useState<EstadoCita | ''>('')
  const [fecha, setFecha] = useState('')
  const [idPersonal, setIdPersonal] = useState('')
  // En escritorio los filtros arrancan abiertos; en móvil quedan tras «Filtrar».
  const [abiertos, setAbiertos] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const personal = usePersonal()
  const q = useCitas({ estado: estado || undefined, fecha: fecha || undefined, id_personal: idPersonal ? Number(idPersonal) : undefined })
  const activos = [estado, fecha, idPersonal].filter(Boolean).length
  const limpiar = () => { setEstado(''); setFecha(''); setIdPersonal('') }

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Citas" sub="Todas las visitas agendadas, ordenadas de la fecha más reciente a la más antigua."
        acciones={<AtajosTeclado />} />
      <details className="pc-filtros" open={abiertos} onToggle={(e) => setAbiertos(e.currentTarget.open)}>
        <summary className="pc-filtros__resumen">
          <SlidersHorizontal size={16} aria-hidden="true" />Filtrar{activos > 0 && <span className="pc-filtros__cuenta">{activos} {activos === 1 ? 'activo' : 'activos'}</span>}
          <ChevronDown size={16} aria-hidden="true" className="pc-filtros__flecha" />
        </summary>
        <div className="pc-filtros__campos">
          <Selector label="Estado" required={false} value={estado} onChange={(e) => setEstado(e.target.value as EstadoCita | '')}>
            <option value="">Todos</option>{(['Pendiente de pago', ...ESTADOS] as EstadoCita[]).map((e) => <option key={e}>{e}</option>)}
          </Selector>
          <Campo label="Fecha" type="date" required={false} value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <Selector label="Profesional" required={false} value={idPersonal} onChange={(e) => setIdPersonal(e.target.value)}>
            <option value="">Todos</option>
            {personal.data?.map((p) => <option key={p.id_personal} value={p.id_personal}>{p.nombres} {p.apellidos}</option>)}
          </Selector>
          {activos > 0 && <Boton variante="ghost" pequeno icono={X} onClick={limpiar}>Limpiar filtros</Boton>}
        </div>
      </details>
      <Consulta q={q}>
        {(cs) => cs.length === 0 ? (
          activos > 0
            ? <Vacio icono={SearchX} titulo="No hay citas con estos filtros" texto="Prueba con otra fecha, estado o profesional."
                accion={<Boton variante="secondary" icono={X} onClick={limpiar}>Limpiar filtros</Boton>} />
            : <Vacio icono={ClipboardList} titulo="Aún no hay citas" texto="Cuando los clientes agenden visitas, aparecerán aquí." />
        ) : (
          <div className="pc-citas-lista">
            <p className="pc-texto pc-citas-lista__cuenta" aria-live="polite">{cs.length} {cs.length === 1 ? 'cita' : 'citas'}</p>
            <TablaCitas alta etiqueta="Citas, de la más reciente a la más antigua"
              citas={[...cs].sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))} />
          </div>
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
  const volver = { to: '/admin/citas', texto: 'Volver a citas' }
  return (
    <div className="pc-pantalla">
      <Encabezado titulo={q.data?.servicio ?? 'Cita'} volver={volver} acciones={<AtajosTeclado />} />
      <Consulta q={q} volver={volver}>
        {(c) => {
          const abierta = c.estado === 'Programada' || c.estado === 'Confirmada'
          return (
            <div className="pc-detalle">
              <div className="pc-detalle__principal"><FichaCita cita={c} /></div>
              <aside className="pc-detalle__lateral" aria-label="Gestión de la cita">
                <div className="pc-tarjeta">
                  <h2 className="pc-tarjeta__titulo">Gestión</h2>
                  <AlertaError error={estado.error} />
                  {c.estado === 'Programada' && (
                    <Boton bloque cargando={estado.isPending} onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Cita confirmada') })}>Confirmar cita</Boton>
                  )}
                  {abierta ? (
                    <>
                      <ReprogramarCita cita={c} />
                      <Boton variante="secondary" bloque icono={XCircle} onClick={() => setCancelando(true)}>Cancelar cita</Boton>
                    </>
                  ) : (
                    <p className="pc-texto pc-muted">Esta cita está {c.estado.toLowerCase()}: ya no admite cambios.</p>
                  )}
                </div>
              </aside>
              {/* Confirmación destructiva: el diálogo protege el foco antes de liberar el horario. */}
              <Dialogo abierto={cancelando} onCerrar={() => setCancelando(false)} titulo="¿Cancelar esta cita?">
                <p className="pc-texto">Avisa al cliente: el horario quedará libre.</p>
                {efectoDeCancelar(q.data!, 'equipo') && <p className="pc-texto"><strong>{efectoDeCancelar(q.data!, 'equipo')}</strong></p>}
                <div className="pc-dialogo__acciones">
                  <Boton variante="secondary" onClick={() => setCancelando(false)}>Conservar cita</Boton>
                  <Boton variante="destructive" cargando={estado.isPending}
                    onClick={() => estado.mutate('Cancelada', { onSuccess: () => { setCancelando(false); avisar('Cita cancelada') } })}>Cancelar cita</Boton>
                </div>
              </Dialogo>
            </div>
          )
        }}
      </Consulta>
    </div>
  )
}
