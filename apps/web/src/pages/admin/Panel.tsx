import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarPlus, ChevronDown, ChevronRight, ClipboardList, SearchX, SlidersHorizontal, TriangleAlert, UserCog, UserX, X, XCircle } from 'lucide-react'
import {
  useCambiarEstadoCita, useCambiarProfesional, useCita, useCitas, useCorregirNoAtendida, useExtenderPlan, usePersonal, usePoliticas,
  useProfesionalesParaCambio, useRetirarAviso,
} from '../../lib/queries'
import { useAhora } from '../../lib/useAhora'
import { visitaYaEmpezo, ventanaAbierta } from '../../lib/citas'
import { erroresPorCampo } from '../../lib/api'
import { efectoDeCancelar, useResumenDevoluciones } from '../../lib/devoluciones'
import { useResumenAyuda, type ResumenAdmin } from '../../lib/ayuda'
import { useResumenFinanzas } from '../../lib/finanzas'
import { dinero, diaSemanaCorto, elDia, fechaCorta, fechaLarga, hora, hoyISO, sumarDias } from '../../lib/format'
import type { Cita, CitaDetalle, EstadoCita, MotivoNoAtendida } from '../../lib/types'
import { CeldaFila, Tabla } from '../../components/kit'
import {
  Alerta, AlertaError, AreaTexto, Boton, BotonEnlace, Campo, Cargando, Chip, ChipEstado, Consulta, Datos, Dialogo, Encabezado, ErrorCarga, Seccion, Selector, Vacio,
} from '../../components/ui'
import { EstrellasFijas } from '../../components/Estrellas'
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
function Barras({ datos, etiqueta, tonos, total = datos.reduce((s, [, n]) => s + n, 0) }: {
  datos: [string, number][]; etiqueta: string; tonos?: Record<string, string>; total?: number
}) {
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
              <rect className="pc-reparto__rect" width={total ? (n / total) * 100 : 0} height="1" />
            </svg>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Línea de la tarjeta de ayuda: lo de datos personales va aparte porque tiene plazo legal. */
function contextoAyuda(r: ResumenAdmin): string {
  // Lo urgente (datos SIN responder y con el plazo en riesgo) va aparte de lo ya respondido que solo falta cerrar.
  const partes: string[] = []
  if (r.datos_vencidas > 0) partes.push(r.datos_vencidas === 1 ? '1 de datos vencida sin responder' : `${r.datos_vencidas} de datos vencidas sin responder`)
  if (r.datos_por_vencer > 0) partes.push(r.datos_por_vencer === 1 ? '1 de datos por vencer' : `${r.datos_por_vencer} de datos por vencer`)
  if (r.datos_respondidas > 0) partes.push(r.datos_respondidas === 1 ? '1 de datos respondida por cerrar' : `${r.datos_respondidas} de datos respondidas por cerrar`)
  if (partes.length) return `${partes.join(' · ')}.`
  return r.por_atender === 0 ? 'Nada pendiente.' : 'Responde desde la bandeja.'
}

/** Fecha de tabla: «lun 14 dic 2026» (día de la semana para agendar, año para el histórico). */
const fechaTabla = (iso: string) => `${diaSemanaCorto(iso)} ${fechaCorta(iso)}`

/** Panel de operación: lo que pasa hoy y cómo se reparte el trabajo. */
export default function Panel() {
  const citas = useCitas()
  const personal = usePersonal()
  const devoluciones = useResumenDevoluciones()
  const ayuda = useResumenAyuda<ResumenAdmin>()
  const hoy = hoyISO()
  const ingresosHoy = useResumenFinanzas({ desde: hoy, hasta: hoy })

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Panel" sub={`Operación de ${fechaLarga(hoy)}.`} acciones={<AtajosTeclado />} />
      <Consulta q={citas} esqueleto="tabla" filas={4}>
        {(cs) => {
          const deHoy = cs.filter((c) => c.fecha === hoy).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
          const porConfirmar = cs.filter((c) => c.estado === 'Programada' && c.fecha >= hoy).length
          const confirmadas = cs.filter((c) => c.estado === 'Confirmada' && c.fecha >= hoy).length
          const pendientes = porConfirmar + confirmadas
          const ahora = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
          const siguienteHoy = deHoy.find((c) => c.hora_inicio.slice(0, 5) >= ahora && (c.estado === 'Programada' || c.estado === 'Confirmada'))
          const equipo = personal.data ?? []
          // Igual que la API: «Disponible» y, si tiene cuenta, con la cuenta ya activada (un invitado sin activar no recibe visitas).
          const disponibles = equipo.filter((p) => p.estado === 'Disponible' && !p.activacion_pendiente).length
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
              <ul className="pc-resumen pc-resumen--dos" aria-label="Ingresos de hoy y solicitudes de ayuda">
                <Cifra to="/admin/finanzas?periodo=hoy" valor={ingresosHoy.data ? dinero(ingresosHoy.data.totales.neto) : '–'} label="Ingresos de hoy"
                  contexto={ingresosHoy.data
                    ? `${ingresosHoy.data.totales.cantidad_pagos} ${ingresosHoy.data.totales.cantidad_pagos === 1 ? 'pago' : 'pagos'}${ingresosHoy.data.totales.devoluciones > 0 ? ` · ${dinero(ingresosHoy.data.totales.devoluciones)} devueltos` : ''}${ingresosHoy.data.modo_prueba ? ' · de prueba' : ''}`
                    : undefined} />
                <Cifra to="/admin/ayuda" valor={ayuda.data?.por_atender ?? '–'} label="Solicitudes de ayuda por atender"
                  contexto={ayuda.data ? contextoAyuda(ayuda.data) : undefined} />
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
                      <div className="pc-tarjeta"><Barras datos={porServicio} etiqueta="Servicios más pedidos" total={cs.length} /></div>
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
/** El profesional avisó que no podrá atender esta visita y nadie lo ha resuelto todavía. */
const avisoNoPuede = (c: Pick<Cita, 'estado' | 'no_puede_en'>) => !!c.no_puede_en && (c.estado === 'Programada' || c.estado === 'Confirmada')

function AvisoNoPuede() {
  return <Chip tono="aviso" icono={TriangleAlert}>Avisó que no puede</Chip>
}

function TablaCitas({ citas, conFecha = true, etiqueta, alta }: {
  citas: Cita[]; conFecha?: boolean; etiqueta: string; alta?: boolean
}) {
  const nav = useAtajosTabla(citas.length, citas.map((c) => c.id_cita).join(','))
  return (
    <Tabla etiqueta={etiqueta} alta={alta} className="pc-citas" columnas={[
      ...(conFecha ? [{ texto: 'Fecha' }] : []),
      { texto: 'Hora', amplia: conFecha },
      { texto: 'Servicio' },
      { texto: 'Mascota', amplia: true },
      ...(conFecha ? [{ texto: 'Cliente', amplia: true }] : []),
      ...(conFecha ? [{ texto: 'Dirección', amplia: true }] : []),
      { texto: 'Profesional', amplia: true },
      { texto: 'Estado', amplia: true },
    ]}>

          {citas.map((c, i) => (
            <tr key={c.id_cita} {...nav.fila(i)}>
              {conFecha && (
                <td className="pc-citas__fecha">
                  {fechaTabla(c.fecha)}
                  <span className="pc-tabla__secundario pc-solo-estrecho">{hora(c.hora_inicio)}</span>
                </td>
              )}
              <td className={`pc-citas__hora${conFecha ? ' pc-col-amplia' : ''}`}>{hora(c.hora_inicio)}</td>
              <CeldaFila className="pc-citas__servicio">
                <Link className="pc-tabla__enlace" to={`/admin/citas/${c.id_cita}`} {...nav.foco(i)}>{c.servicio}</Link>
                <span className="pc-tabla__secundario pc-solo-estrecho">{c.mascota}{conFecha && c.cliente ? ` de ${c.cliente}` : ''} con {c.personal}</span>
                <span className="pc-citas__chip pc-solo-estrecho"><ChipEstado estado={c.estado} />{avisoNoPuede(c) && <AvisoNoPuede />}</span>
              </CeldaFila>
              <td className="pc-col-amplia pc-citas__mascota">{c.mascota}</td>
              {conFecha && <td className="pc-col-amplia pc-citas__cliente">{c.cliente}</td>}
              {conFecha && <td className="pc-col-amplia pc-citas__direccion">{c.direccion_atencion}</td>}
              <td className="pc-col-amplia pc-citas__persona">{c.personal}{avisoNoPuede(c) && <AvisoNoPuede />}</td>
              <td className="pc-col-amplia"><ChipEstado estado={c.estado} /></td>
            </tr>
          ))}
        </Tabla>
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
        acciones={<><AtajosTeclado /><BotonEnlace to="/admin/citas/nueva" icono={CalendarPlus}>Nueva cita</BotonEnlace></>} />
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
      <Consulta q={q} esqueleto="tabla" filas={5}>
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

/** Formulario del diálogo con un texto obligatorio. Se monta al abrir, así cada apertura empieza vacía. */
function FormMotivo({ texto, nota, label, ayuda, etiquetaConfirmar, tono, cargando, error, onVolver, onEnviar }: {
  texto?: ReactNode; nota?: ReactNode; label: string; ayuda?: string; etiquetaConfirmar: string
  tono: 'destructive' | 'primary'; cargando: boolean; error: unknown; onVolver: () => void; onEnviar: (valor: string) => void
}) {
  const [valor, setValor] = useState('')
  const campos = erroresPorCampo(error)
  return (
    <form className="pc-form" onSubmit={(e) => { e.preventDefault(); onEnviar(valor.trim()) }}>
      {texto && <p className="pc-texto">{texto}</p>}
      {nota && <p className="pc-texto" role="note"><strong>{nota}</strong></p>}
      <AreaTexto label={label} value={valor} onChange={(e) => setValor(e.target.value)} maxLength={255} contador ayuda={ayuda}
        error={campos.nota ?? campos.razon} />
      <AlertaError error={error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" variante={tono} cargando={cargando} disabled={valor.trim().length < 3}>{etiquetaConfirmar}</Boton>
      </div>
    </form>
  )
}

function DialogoMotivo({ abierto, onCerrar, titulo, ...resto }: {
  abierto: boolean; onCerrar: () => void; titulo: string
  texto?: ReactNode; nota?: ReactNode; label: string; ayuda?: string; etiquetaConfirmar: string
  tono?: 'destructive' | 'primary'; cargando: boolean; error: unknown; onEnviar: (valor: string) => void
}) {
  return (
    <Dialogo abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      <FormMotivo {...resto} tono={resto.tono ?? 'destructive'} onVolver={onCerrar} />
    </Dialogo>
  )
}

/** Quién atiende, cómo se cubrió o se pagó y qué calificación dejó el cliente: todo de la misma cita (QA P2-5). */
function ResumenAdmin({ c }: { c: CitaDetalle }) {
  const usoPlan = c.plan?.uso === 'incluido' ? 'cuenta como un uso del plan' : c.plan?.uso === 'descontado' ? 'se descontó el uso (el cliente no estuvo)' : 'el uso volvió al plan'
  const items: { etiqueta: ReactNode; valor: ReactNode }[] = [
    { etiqueta: 'Profesional', valor: `${c.personal.nombre} · ${c.personal.cargo}` },
    c.plan
      ? { etiqueta: 'Cobertura', valor: `Plan «${c.plan.nombre}»: ${usoPlan}` }
      : c.cobro
        ? { etiqueta: 'Pago', valor: <><strong className="pc-numerico">{dinero(c.cobro.valor)}</strong> · {c.cobro.medio_pago} · <span className="pc-numerico">{c.cobro.referencia}</span></> }
        : { etiqueta: 'Cobro', valor: c.estado === 'Pendiente de pago' ? 'Pago pendiente: el cliente aún no paga' : 'Sin cobro registrado (la agendó la administración)' },
    ...(c.devolucion ? [{ etiqueta: 'Devolución', valor: `${c.devolucion.estado} · ${dinero(c.devolucion.monto)}` }] : []),
    ...(c.calificacion
      ? [{ etiqueta: 'Calificación', valor: <><EstrellasFijas puntaje={c.calificacion.puntaje} />{c.calificacion.comentario && <> «{c.calificacion.comentario}»</>}</> }]
      : c.estado === 'Realizada' ? [{ etiqueta: 'Calificación', valor: 'Aún sin calificar' }] : []),
  ]
  return (
    <Seccion titulo="Profesional, cobro y calificación">
      <div className="pc-tarjeta pc-datos-en-linea"><Datos items={items} /></div>
    </Seccion>
  )
}

/** Cambio de profesional (QA P2-4): solo aparecen quienes pueden tomar la visita. Se monta al abrir el diálogo. */
function FormCambiarProfesional({ c, onVolver, onListo }: { c: CitaDetalle; onVolver: () => void; onListo: () => void }) {
  const opciones = useProfesionalesParaCambio(c.id_cita)
  const cambiar = useCambiarProfesional(c.id_cita)
  const [elegido, setElegido] = useState('')
  const ahora = useAhora(15_000)
  const enviar = () => { if (elegido && !cambiar.isPending) cambiar.mutate(Number(elegido), { onSuccess: onListo }) }
  return (
    <form className="pc-form" onSubmit={(e) => { e.preventDefault(); enviar() }}>
      <p className="pc-texto">
        La visita sigue <strong>{elDia(c.fecha)}</strong> a las <strong>{hora(c.hora_inicio)}</strong> Solo aparecen los profesionales habilitados,
        con el cargo que exige el servicio y libres a esa hora (con el traslado).
      </p>
      {opciones.isPending ? <Cargando filas={2} etiqueta="Buscando profesionales" /> : opciones.error ? (
        <ErrorCarga error={opciones.error} reintentar={() => void opciones.refetch()} />
      ) : opciones.data.length === 0 ? (
        <Alerta tipo="aviso">No hay otro profesional libre a esa hora. Puedes {!c.plan?.otro_modo && ventanaAbierta(c.reprogramable_hasta, ahora) ? 'reprogramar la visita o cancelarla' : 'cancelar la visita'}.</Alerta>
      ) : (
        <Selector label="Nuevo profesional" value={elegido} onChange={(e) => setElegido(e.target.value)}>
          <option value="">Elige uno</option>
          {opciones.data.map((p) => <option key={p.id_personal} value={p.id_personal}>{p.nombre} · {p.cargo}</option>)}
        </Selector>
      )}
      <p className="pc-texto pc-muted">
        La visita vuelve a «Programada»: el nuevo profesional debe confirmarla. Avisamos al cliente, al nuevo profesional y al anterior.
      </p>
      <AlertaError error={cambiar.error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" cargando={cambiar.isPending} disabled={!elegido}>Cambiar profesional</Boton>
      </div>
    </form>
  )
}

/** Qué pasó cuando la visita quedó «No atendida», con quién la registró y la excepción si la hubo. */
function ResumenInasistencia({ c }: { c: CitaDetalle }) {
  if (c.estado !== 'No atendida') return null
  return (
    <Seccion titulo="Visita no atendida">
      <div className="pc-tarjeta pc-datos-en-linea">
        <Datos items={[
          { etiqueta: 'Motivo', valor: c.motivo_no_atendida ?? 'Sin motivo registrado (visita anterior a la política)' },
          ...(c.nota_no_atendida ? [{ etiqueta: 'Nota', valor: c.nota_no_atendida }] : []),
          ...(c.excepcion_devolucion
            ? [{ etiqueta: 'Excepción', valor: `${c.excepcion_motivo ?? 'Autorizada'}${c.excepcion_en ? ` · ${fechaCorta(c.excepcion_en)}` : ''}` }]
            : []),
        ]} />
        <p className="pc-texto pc-muted">
          {c.plan
            ? c.plan.uso === 'descontado' ? 'El uso del plan se descontó.' : 'El uso volvió al plan del cliente.'
            : c.devolucion ? 'Se devuelve el valor pagado.' : c.cobro ? 'El valor pagado no se devuelve.' : 'Sin cobro asociado.'}
        </p>
      </div>
    </Seccion>
  )
}

/** El uso volvió a un plan ya vencido: el administrador amplía la vigencia (queda registrado quién, cuándo y por qué). */
function AmpliarPlan({ c }: { c: CitaDetalle }) {
  const extender = useExtenderPlan(c.id_cita)
  const avisar = useAviso()
  const [abierto, setAbierto] = useState(false)
  const [fecha, setFecha] = useState(() => sumarDias(hoyISO(), 30))
  if (!c.plan?.requiere_extension) return null
  return (
    <Alerta tipo="aviso">
      <strong>El plan venció y el uso devuelto no sirve todavía</strong>
      <p>El plan «{c.plan.nombre}» venció{c.plan.fecha_fin ? ` ${elDia(c.plan.fecha_fin)}` : ''}. Amplía su vigencia para que el cliente pueda usar el uso devuelto.</p>
      <Boton variante="secondary" onClick={() => setAbierto(true)}>Ampliar vigencia</Boton>
      <Dialogo abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Ampliar la vigencia del plan">
        <FormAmpliar fecha={fecha} onFecha={setFecha} cargando={extender.isPending} error={extender.error} onVolver={() => setAbierto(false)}
          onEnviar={(razon) => extender.mutate({ fecha_fin: fecha, razon }, { onSuccess: () => { setAbierto(false); avisar('Vigencia ampliada') } })} />
      </Dialogo>
    </Alerta>
  )
}

function FormAmpliar({ fecha, onFecha, cargando, error, onVolver, onEnviar }: {
  fecha: string; onFecha: (f: string) => void; cargando: boolean; error: unknown; onVolver: () => void; onEnviar: (razon: string) => void
}) {
  const [razon, setRazon] = useState('')
  return (
    <form className="pc-form" onSubmit={(e) => { e.preventDefault(); onEnviar(razon.trim()) }}>
      <Campo label="Nueva fecha de vencimiento" type="date" value={fecha} min={hoyISO()} onChange={(e) => onFecha(e.target.value)} />
      <AreaTexto label="Motivo" value={razon} onChange={(e) => setRazon(e.target.value)} maxLength={255} contador
        ayuda="Queda registrado con tu nombre y la fecha." />
      <AlertaError error={error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" cargando={cargando} disabled={razon.trim().length < 3 || !fecha}>Ampliar vigencia</Boton>
      </div>
    </form>
  )
}

/**
 * Qué le dice la pantalla a la administración cuando el profesional avisó que no puede, según el estado y si la visita ya empezó.
 * Programada: confirmar la cita retira el aviso (y «Retirar aviso» también). Confirmada: solo «Retirar aviso». Con la visita en
 * marcha ya no se cambia de profesional ni se retira el aviso desde la app (la API responde CITA_YA_INICIADA).
 */
function textoAvisoParaAdmin(estado: string, yaEmpezo: boolean): string {
  if (yaEmpezo) return 'La visita ya empezó, así que ya no se puede cambiar de profesional ni retirar el aviso: ciérrala desde «Gestión».'
  return estado === 'Programada'
    ? 'Pásala a otro profesional con «Cambiar profesional» o cancélala. Si el profesional sí puede, confirma la cita o retira el aviso.'
    : 'Pásala a otro profesional con «Cambiar profesional» o cancélala. Si el profesional sí puede, retira el aviso: la cita sigue confirmada.'
}

export function DetalleCitaAdmin() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const estado = useCambiarEstadoCita(id)
  const retirarAviso = useRetirarAviso(id)
  const corregir = useCorregirNoAtendida(id)
  const politicas = usePoliticas().data
  const ahora = useAhora(15_000)
  const avisar = useAviso()
  const [cancelando, setCancelando] = useState(false)
  const [inasistencia, setInasistencia] = useState<MotivoNoAtendida>()
  const [corrigiendo, setCorrigiendo] = useState<'motivo' | 'excepcion'>()
  const [cambiando, setCambiando] = useState(false)
  const volver = { to: '/admin/citas', texto: 'Volver a citas' }
  return (
    <div className="pc-pantalla">
      <Encabezado titulo={q.data?.servicio ?? 'Cita'} volver={volver} acciones={<AtajosTeclado />} />
      <Consulta q={q} volver={volver} esqueleto="detalle" filas={5}>
        {(c) => {
          const abierta = c.estado === 'Programada' || c.estado === 'Confirmada'
          // La API fija desde cuándo hay inasistencia (el administrador puede saltarse la espera, con nota).
          const iniciada = !!politicas?.politica_no_atendida_activa && !!c.no_atendida_desde && ahora >= Date.parse(c.no_atendida_desde)
          const iniciadaAntes = !!politicas?.politica_no_atendida_activa && abierta && ahora >= Date.parse(`${c.fecha}T${c.hora_inicio.slice(0, 5)}:00-05:00`)
          const puedeInasistencia = c.estado === 'Confirmada' ? iniciada : iniciadaAntes
          // Con la visita en marcha la API ya no deja cambiar de profesional (CITA_YA_INICIADA).
          const yaEmpezo = abierta && visitaYaEmpezo(c.fecha, c.hora_inicio, ahora)
          return (
            <div className="pc-detalle">
              <div className="pc-detalle__principal">
                <AmpliarPlan c={c} />
                {abierta && c.no_puede_en && (
                  <Alerta tipo="aviso">
                    <p><strong>{c.personal.nombre} avisó que no puede atender esta visita.</strong> El cliente todavía no lo sabe.</p>
                    {c.no_puede_motivo && <p className="pc-texto">Motivo: «{c.no_puede_motivo}»</p>}
                    <p className="pc-texto">{textoAvisoParaAdmin(c.estado, yaEmpezo)}</p>
                    <AlertaError error={retirarAviso.error} />
                    {!yaEmpezo && (
                      <Boton variante="secondary" cargando={retirarAviso.isPending}
                        onClick={() => retirarAviso.mutate(undefined, { onSuccess: () => avisar('Aviso retirado') })}>Retirar aviso</Boton>
                    )}
                  </Alerta>
                )}
                <FichaCita cita={c} />
                <ResumenAdmin c={c} />
                <ResumenInasistencia c={c} />
                {c.motivo_cancelacion && c.estado === 'Cancelada' && (
                  <Seccion titulo="Motivo de la cancelación"><div className="pc-tarjeta"><p className="pc-texto">{c.motivo_cancelacion}</p></div></Seccion>
                )}
              </div>
              <aside className="pc-detalle__lateral" aria-label="Gestión de la cita">
                <div className="pc-tarjeta">
                  <h2 className="pc-tarjeta__titulo">Gestión</h2>
                  <AlertaError error={estado.error ?? corregir.error} />
                  {c.estado === 'Programada' && (
                    <Boton bloque cargando={estado.isPending} onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Cita confirmada') })}>Confirmar cita</Boton>
                  )}
                  {abierta ? (
                    <>
                      {c.plan?.otro_modo ? (
                        <p className="pc-texto pc-muted">No se puede reprogramar: el plan de esta visita se pagó en otro modo de pago (de prueba o real). Puedes {yaEmpezo ? 'cancelar la cita' : 'cambiar de profesional o cancelar la cita'}.</p>
                      ) : ventanaAbierta(c.reprogramable_hasta, ahora) ? <ReprogramarCita cita={c} /> : (
                        <p className="pc-texto pc-muted">El plazo para reprogramar ya pasó. Puedes {yaEmpezo ? 'cancelar la cita' : 'cambiar de profesional o cancelar la cita'}.</p>
                      )}
                      {!yaEmpezo && <Boton variante="secondary" bloque icono={UserCog} onClick={() => setCambiando(true)}>Cambiar profesional</Boton>}
                      <Boton variante="secondary" bloque icono={XCircle} onClick={() => setCancelando(true)}>Cancelar cita</Boton>
                      {puedeInasistencia && (
                        <>
                          {c.estado === 'Confirmada' && <Boton variante="secondary" bloque icono={UserX} onClick={() => setInasistencia('Cliente ausente')}>El cliente no estuvo</Boton>}
                          <Boton variante="secondary" bloque icono={UserX} onClick={() => setInasistencia('Profesional no asistió')}>El profesional no asistió</Boton>
                        </>
                      )}
                    </>
                  ) : c.estado === 'No atendida' && politicas?.politica_no_atendida_activa ? (
                    <>
                      <p className="pc-texto pc-muted">Puedes corregir lo ocurrido o autorizar una excepción; queda registrado a tu nombre.</p>
                      {c.motivo_no_atendida !== 'Profesional no asistió' && !c.excepcion_devolucion && (
                        <Boton variante="secondary" bloque onClick={() => setCorrigiendo('motivo')}>El profesional sí faltó</Boton>
                      )}
                      {!c.excepcion_devolucion && (
                        <Boton variante="secondary" bloque onClick={() => setCorrigiendo('excepcion')}>Autorizar excepción (devolver)</Boton>
                      )}
                    </>
                  ) : (
                    <p className="pc-texto pc-muted">Esta cita está {c.estado.toLowerCase()}: ya no admite cambios.</p>
                  )}
                </div>
              </aside>
              <Dialogo abierto={cambiando} onCerrar={() => setCambiando(false)} titulo="Cambiar profesional">
                <FormCambiarProfesional c={c} onVolver={() => setCambiando(false)} onListo={() => { setCambiando(false); avisar('Profesional cambiado') }} />
              </Dialogo>
              {/* Confirmación destructiva: el diálogo protege el foco antes de liberar el horario. El motivo lo verá el cliente. */}
              <DialogoMotivo abierto={cancelando} onCerrar={() => { setCancelando(false); estado.reset() }} titulo="¿Cancelar esta cita?"
                texto="Avisa al cliente: el horario quedará libre." nota={efectoDeCancelar(c, 'equipo')} label="Motivo de la cancelación"
                ayuda="El cliente lo verá en su cita y en el correo." etiquetaConfirmar="Cancelar cita"
                cargando={estado.isPending} error={estado.error}
                onEnviar={(nota) => estado.mutate({ estado: 'Cancelada', nota }, { onSuccess: () => { setCancelando(false); avisar('Cita cancelada') } })} />
              <DialogoMotivo abierto={!!inasistencia} onCerrar={() => { setInasistencia(undefined); estado.reset() }}
                titulo={inasistencia === 'Cliente ausente' ? 'El cliente no estuvo' : 'El profesional no asistió'}
                texto={inasistencia === 'Cliente ausente'
                  ? 'La visita queda como no atendida: no se devuelve el pago y el uso del plan se descuenta.'
                  : 'La visita queda como no atendida: se devuelve el valor pagado o el uso del plan, y se avisa al cliente.'}
                label="¿Qué pasó?" ayuda="Obligatorio: queda registrado a tu nombre." etiquetaConfirmar="Registrar" cargando={estado.isPending} error={estado.error}
                onEnviar={(nota) => estado.mutate({ estado: 'No atendida', motivo: inasistencia, nota }, {
                  onSuccess: () => { setInasistencia(undefined); avisar('Visita marcada como no atendida') } })} />
              <DialogoMotivo abierto={!!corrigiendo} onCerrar={() => { setCorrigiendo(undefined); corregir.reset() }}
                titulo={corrigiendo === 'excepcion' ? 'Autorizar excepción' : 'Corregir el motivo'}
                texto={corrigiendo === 'excepcion'
                  ? 'Se devuelve el valor pagado o el uso del plan, una sola vez, aunque el cliente no haya estado.'
                  : 'La visita pasa a «El profesional no asistió»: se devuelve el valor pagado o el uso del plan.'}
                label="Razón" ayuda="Obligatoria: queda registrada con tu nombre y la fecha." etiquetaConfirmar="Confirmar" tono="primary"
                cargando={corregir.isPending} error={corregir.error}
                onEnviar={(razon) => corregir.mutate(corrigiendo === 'excepcion' ? { excepcion: true, razon } : { motivo: 'Profesional no asistió', razon }, {
                  onSuccess: () => { setCorrigiendo(undefined); avisar('Registrado') } })} />
            </div>
          )
        }}
      </Consulta>
    </div>
  )
}
