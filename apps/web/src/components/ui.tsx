import { AvisoContext, type TipoAviso } from './aviso-context'
import {
  useCallback, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type KeyboardEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link } from 'react-router'
import {
  AlertCircle, ArrowLeft, Car, Check, CheckCircle2, Circle, Eye, EyeOff, Info, RotateCw, SearchX, TriangleAlert, X, type LucideIcon,
} from 'lucide-react'
import { ApiError, erroresPorCampo, mensajeDeError } from '../lib/api'
import type { EstadoCita } from '../lib/types'
import { REQUISITOS_CONTRASENA } from '../lib/contrasena'
import { diaDelMes, iniciales, mesCorto } from '../lib/format'

// ── Marca ────────────────────────────────────────────────────────────────
/** Huella con una casa: la atención llega a domicilio. Trazo vectorial, sin emoji. */
export function Isotipo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <path d="M5 15.5 16 6l11 9.5V27a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1Z" fill="currentColor" />
      <g fill="#FFFFFF">
        <ellipse cx="16" cy="21.5" rx="3.6" ry="3" />
        <circle cx="11.6" cy="17" r="1.5" />
        <circle cx="14.4" cy="14.6" r="1.5" />
        <circle cx="17.6" cy="14.6" r="1.5" />
        <circle cx="20.4" cy="17" r="1.5" />
      </g>
    </svg>
  )
}

// ── Botón ────────────────────────────────────────────────────────────────
/** primary: acción principal (azul). secondary: borde sobre el lienzo, gris dentro de tarjetas.
 * tonal: gris. ghost: enlace. peligro: texto rojo con borde. destructive: rojo lleno (confirmación).
 * rol: heredado, igual a primary. */
type Variante = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'peligro' | 'destructive' | 'rol'

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  cargando?: boolean
  bloque?: boolean
  pequeno?: boolean
  icono?: LucideIcon
}

export function Boton({ variante = 'primary', cargando, bloque, pequeno, icono: Icono, children, className, disabled, ...rest }: BotonProps) {
  const clases = ['pc-btn', `pc-btn--${variante}`, bloque && 'pc-btn--bloque', pequeno && 'pc-btn--sm', className].filter(Boolean).join(' ')
  return (
    <button type="button" className={clases} disabled={disabled || cargando} aria-busy={cargando || undefined} {...rest}>
      {cargando ? <span className="pc-spinner" aria-hidden="true" /> : Icono && <Icono size={18} aria-hidden="true" />}
      {children}
    </button>
  )
}

export function BotonEnlace({ to, variante = 'primary', bloque, icono: Icono, className, children }: {
  to: string; variante?: Variante; bloque?: boolean; icono?: LucideIcon; className?: string; children: ReactNode
}) {
  return (
    <Link to={to} className={['pc-btn', `pc-btn--${variante}`, bloque && 'pc-btn--bloque', className].filter(Boolean).join(' ')}>
      {Icono && <Icono size={18} aria-hidden="true" />}
      {children}
    </Link>
  )
}

// ── Campos ───────────────────────────────────────────────────────────────
interface CampoBase {
  label: string; error?: string; ayuda?: string; opcional?: boolean
  /** Muestra «n / máximo» bajo el campo (usa `value` y `maxLength`; solo en campos controlados). */
  contador?: boolean
}

function useCampo(error?: string, ayuda?: string) {
  const id = useId()
  const descr = [error && `${id}-e`, ayuda && `${id}-a`].filter(Boolean).join(' ') || undefined
  return { id, descr }
}

function Envoltura({ id, label, opcional, error, ayuda, despues, children, uso }: CampoBase & {
  id: string; children: ReactNode; despues?: ReactNode
  /** Caracteres escritos y máximo, para el contador. */
  uso?: { n: number; max: number }
}) {
  return (
    <div className="pc-campo">
      <label className="pc-campo__label" htmlFor={id}>
        {label} {opcional && <span className="pc-campo__opcional">(opcional)</span>}
      </label>
      {children}
      {despues}
      {ayuda && <p className="pc-campo__ayuda" id={`${id}-a`}>{ayuda}</p>}
      {uso && (
        <p className={`pc-campo__contador${uso.n >= uso.max ? ' pc-campo__contador--tope' : ''}`}>
          <span className="pc-numerico">{uso.n} / {uso.max}</span><span className="pc-sr"> caracteres</span>
        </p>
      )}
      {error && (
        <p className="pc-campo__error" id={`${id}-e`}>
          <AlertCircle size={16} aria-hidden="true" />{error}
        </p>
      )}
    </div>
  )
}

/**
 * Requisitos de la contraseña nueva, en vivo. Cada uno lleva icono (marca o círculo) y texto
 * «cumplido»/«pendiente» para lectores de pantalla: el estado no depende solo del color. La región
 * es `aria-live="polite"` y el texto de estado solo cambia cuando el requisito cambia, así que se
 * anuncia únicamente lo que se va cumpliendo, no cada pulsación.
 */
export function RequisitosContrasena({ id, valor }: { id?: string; valor: string }) {
  return (
    <ul className="pc-requisitos" id={id} aria-live="polite" aria-label="Requisitos de la contraseña">
      {REQUISITOS_CONTRASENA.map((r) => {
        const ok = r.cumple(valor)
        return (
          <li key={r.id} className={`pc-requisitos__item${ok ? ' pc-requisitos__item--ok' : ''}`}>
            {ok ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
            <span>{r.texto}<span className="pc-sr"> — {ok ? 'cumplido' : 'pendiente'}</span></span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Campo de texto. Con `type="password"` añade el botón «Mostrar/Ocultar contraseña» (una sola
 * implementación para toda la app). Con `requisitos` (el valor actual de una contraseña NUEVA)
 * muestra la lista de requisitos en vivo; el padre controla el valor del campo.
 */
export function Campo({ label, error, ayuda, opcional, requisitos, contador, ...rest }: CampoBase & { requisitos?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { id, descr } = useCampo(error, ayuda)
  const [visible, setVisible] = useState(false)
  const esClave = rest.type === 'password'
  const idReq = requisitos !== undefined ? `${id}-r` : undefined
  const describedBy = [descr, idReq].filter(Boolean).join(' ') || undefined
  const control = (
    <input id={id} className={`pc-campo__control${esClave ? ' pc-campo__control--clave' : ''}`} aria-invalid={!!error || undefined}
      aria-describedby={describedBy} required={!opcional} {...rest} type={esClave && visible ? 'text' : rest.type} />
  )
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} opcional={opcional} despues={idReq && <RequisitosContrasena id={idReq} valor={requisitos ?? ''} />}
      uso={contador && rest.maxLength ? { n: String(rest.value ?? '').length, max: rest.maxLength } : undefined}>
      {esClave ? (
        <div className="pc-campo__clave">
          {control}
          <button type="button" className="pc-campo__ojo" aria-pressed={visible} aria-controls={id}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setVisible((v) => !v)}>
            {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        </div>
      ) : control}
    </Envoltura>
  )
}

export function Selector({ label, error, ayuda, opcional, children, ...rest }: CampoBase & SelectHTMLAttributes<HTMLSelectElement>) {
  const { id, descr } = useCampo(error, ayuda)
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} opcional={opcional}>
      <select id={id} className="pc-campo__control" aria-invalid={!!error || undefined} aria-describedby={descr}
        required={!opcional} {...rest}>{children}</select>
    </Envoltura>
  )
}

export function AreaTexto({ label, error, ayuda, opcional, contador, ...rest }: CampoBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, descr } = useCampo(error, ayuda)
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} opcional={opcional}
      uso={contador && rest.maxLength ? { n: String(rest.value ?? '').length, max: rest.maxLength } : undefined}>
      <textarea id={id} className="pc-campo__control" aria-invalid={!!error || undefined} aria-describedby={descr}
        required={!opcional} {...rest} />
    </Envoltura>
  )
}

// ── Alertas ──────────────────────────────────────────────────────────────
/** Mensaje de error de envío: recibe el foco para que lectores de pantalla lo anuncien. */
export function AlertaError({ error, titulo }: { error: unknown; titulo?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (error) ref.current?.focus() }, [error])
  if (!error) return null
  // Cada error nombra su campo («Indicaciones: Máximo 255 caracteres»); sin etiqueta, solo el mensaje.
  const etiquetas = error instanceof ApiError ? Object.fromEntries((error.details ?? []).map((d) => [d.campo, d.etiqueta])) : {}
  const campos = Object.entries(erroresPorCampo(error))
  // Resumen de errores: cada error lleva al campo que lo tiene (patrón de resumen enlazado).
  const irAlCampo = (nombre: string) => {
    const form = ref.current?.closest('form') ?? document
    const control = form.querySelector<HTMLElement>(`[name="${CSS.escape(nombre)}"]`)
    control?.scrollIntoView({ block: 'center' })
    control?.focus()
  }
  return (
    <div ref={ref} className="pc-alerta pc-alerta--error" role="alert" tabIndex={-1}>
      <AlertCircle size={18} aria-hidden="true" />
      <div className="pc-alerta__cuerpo">
        <p>{titulo && <strong>{titulo}</strong>}{mensajeDeError(error)}</p>
        {campos.length > 0 && (
          <ul className="pc-resumen-errores">
            {campos.map(([nombre, mensaje]) => (
              <li key={nombre}>
                <button type="button" className="pc-resumen-errores__enlace" onClick={() => irAlCampo(nombre)}>
                  {etiquetas[nombre] ? `${etiquetas[nombre]}: ${mensaje.charAt(0).toLowerCase()}${mensaje.slice(1)}` : mensaje}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function Alerta({ tipo = 'info', children }: { tipo?: 'info' | 'exito' | 'aviso'; children: ReactNode }) {
  const Icono = tipo === 'exito' ? CheckCircle2 : tipo === 'aviso' ? TriangleAlert : Info
  return (
    <div className={`pc-alerta pc-alerta--${tipo}`} role="status">
      <Icono size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

// ── Chips de estado ──────────────────────────────────────────────────────
const TONO_CITA: Record<EstadoCita, string> = {
  'Pendiente de pago': 'aviso', Programada: 'info', Confirmada: 'exito', Realizada: '', Cancelada: 'peligro', 'No atendida': 'aviso',
}

const TONO_OTROS: Record<string, string> = {
  Activo: 'exito', Activa: 'exito', Disponible: 'exito', Aprobado: 'exito', Pagado: 'exito',
  Inactivo: '', Inactiva: '', Vencida: 'aviso', Pendiente: 'aviso', Fallecida: '', Rechazado: 'peligro',
  Vigente: 'exito', Agotado: 'aviso', Vencido: 'aviso', Reembolsado: 'info', Procesada: 'exito', Solicitada: 'aviso',
  Fallida: 'peligro', 'Pendiente manual': 'aviso',
}

export type TonoChip = 'info' | 'exito' | 'aviso' | 'peligro' | 'neutro'

/** Tono del chip para un estado conocido (citas, mascotas, planes, pagos). */
function tonoDeEstado(estado: string): TonoChip | undefined {
  const t = (TONO_CITA as Record<string, string>)[estado] ?? TONO_OTROS[estado] ?? ''
  return (t || undefined) as TonoChip | undefined
}

/** Chip con punto (o ícono) + texto: el color nunca va solo. */
export function Chip({ tono, icono: Icono, children }: { tono?: TonoChip; icono?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`pc-chip${tono ? ` pc-chip--${tono}` : ''}`}>
      {Icono && <Icono size={14} aria-hidden="true" />}{children}
    </span>
  )
}

/** Estado de una devolución para el cliente: sin jerga interna («Pendiente manual» se lee «En proceso»). */
export function EstadoDevolucionCliente({ estado }: { estado: string }) {
  if (estado === 'Pendiente manual' || estado === 'Solicitada') return <Chip tono="aviso">En proceso</Chip>
  if (estado === 'Fallida') return <Chip tono="aviso">En revisión</Chip>
  return <ChipEstado estado={estado} />
}

/** Chip de estado. «En camino» (estado derivado, ver `estadoVisible`) lleva su ícono, igual que el paso del progreso. */
export function ChipEstado({ estado }: { estado: string }) {
  if (estado === 'En camino') return <Chip tono="info" icono={Car}>En camino</Chip>
  // En toda la app y en los Términos se habla de «devolución»: el estado interno «Reembolsado» se lee «Devuelto».
  return <Chip tono={tonoDeEstado(estado)}>{estado === 'Reembolsado' ? 'Devuelto' : estado}</Chip>
}

// ── Avatar ───────────────────────────────────────────────────────────────
/**
 * Avatar circular. Con `nombre`: iniciales en tinte azul (personas). Con `icono` o `children`:
 * círculo neutro (mascotas). Decorativo: el nombre siempre está escrito al lado.
 */
export function Avatar({ nombre, src, icono: Icono, tamano = 'md', children }: {
  nombre?: string; /** Foto; sin ella se muestran las iniciales. */ src?: string | null
  icono?: LucideIcon; tamano?: 'sm' | 'md' | 'lg' | 'xl'; children?: ReactNode
}) {
  const clases = ['pc-avatar', nombre && 'pc-avatar--persona', tamano !== 'md' && `pc-avatar--${tamano}`, src && 'pc-avatar--img'].filter(Boolean).join(' ')
  return (
    <span className={clases} aria-hidden="true">
      {src ? <img src={src} alt="" /> : nombre ? iniciales(nombre) : Icono ? <Icono size={tamano === 'lg' ? 28 : 22} /> : children}
    </span>
  )
}

// ── Progreso de la cita ──────────────────────────────────────────────────
const PASOS_CITA: EstadoCita[] = ['Programada', 'Confirmada', 'Realizada']

/**
 * Pasos Programada → Confirmada → Realizada. Cancelada y No atendida son finales alternos:
 * se muestran tras «Programada» (no se afirma una confirmación que quizá no ocurrió).
 */
export function ProgresoCita({ estado, enCamino = false, sinProgramar = false }: {
  estado: EstadoCita
  /** El profesional avisó que va en camino: se intercala el paso «En camino» antes de «Realizada». */
  enCamino?: boolean
  /** La reserva se canceló por el pago: nunca estuvo «Programada», así que ese paso no se marca como cumplido. */
  sinProgramar?: boolean
}) {
  const terminal = estado === 'Cancelada' || estado === 'No atendida'
  const conCamino = enCamino && estado === 'Confirmada'
  const porPagar = estado === 'Pendiente de pago'
  const lista: string[] = porPagar ? ['Pendiente de pago', ...PASOS_CITA] : conCamino ? ['Programada', 'Confirmada', 'En camino', 'Realizada'] : PASOS_CITA
  const actual = conCamino ? 2 : lista.indexOf(estado)
  const pasos: { texto: string; estado: 'hecho' | 'actual' | 'pendiente' | 'cancelado' | 'alerta' }[] = terminal
    ? (sinProgramar && estado === 'Cancelada'
      ? [{ texto: estado, estado: 'cancelado' }]
      : [{ texto: 'Programada', estado: 'hecho' }, { texto: estado, estado: estado === 'Cancelada' ? 'cancelado' : 'alerta' }])
    : lista.map((p, i) => (
      { texto: p, estado: i < actual || estado === 'Realizada' ? 'hecho' : i === actual ? 'actual' : 'pendiente' }
    ))
  return (
    <ol className="pc-progreso" aria-label="Estado de la cita">
      {pasos.map((p, i) => (
        <li key={p.texto} className="pc-progreso__paso" data-estado={p.estado}
          aria-current={p.estado !== 'hecho' && p.estado !== 'pendiente' ? 'step' : undefined}>
          <span className="pc-progreso__punto" aria-hidden="true">
            {p.estado === 'hecho' || p.estado === 'actual' ? <Check size={14} strokeWidth={3} />
              : p.estado === 'cancelado' ? <X size={14} strokeWidth={3} />
                : p.estado === 'alerta' ? <TriangleAlert size={13} strokeWidth={2.5} /> : i + 1}
          </span>
          <span className="pc-progreso__texto">
            {p.texto}{p.estado === 'hecho' && <span className="pc-sr"> (completado)</span>}
            {p.estado === 'actual' && <span className="pc-sr"> (estado actual)</span>}
            {p.estado === 'pendiente' && <span className="pc-sr"> (pendiente)</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

// ── Datos clave-valor ────────────────────────────────────────────────────
/** Lista de datos con filetes: etiqueta a la izquierda, valor a la derecha (apilado en pantallas muy angostas). */
export function Datos({ items }: { items: { etiqueta: ReactNode; valor: ReactNode }[] }) {
  return (
    <dl className="pc-datos pc-datos--filas">
      {items.map((it, i) => (
        <div key={i} className="pc-datos__fila"><dt>{it.etiqueta}</dt><dd>{it.valor}</dd></div>
      ))}
    </dl>
  )
}

// ── Línea de tiempo (historial) ──────────────────────────────────────────
export function LineaTiempo({ etiqueta, children }: { etiqueta?: string; children: ReactNode }) {
  return <ol className="pc-timeline" aria-label={etiqueta}>{children}</ol>
}

/** Evento del historial. `fecha` en formato 'YYYY-MM-DD'; con `soloMes` no se muestra el día (no se sabe) y sin fecha, un guion. */
export function EventoTiempo({ fecha, soloMes = false, titulo, detalle, meta, tono, children }: {
  fecha: string | null; soloMes?: boolean; titulo: ReactNode; detalle?: ReactNode; meta?: ReactNode; tono?: 'exito' | 'aviso' | 'peligro' | 'neutro'; children?: ReactNode
}) {
  return (
    <li className={`pc-timeline__item${tono ? ` pc-timeline__item--${tono}` : ''}`}>
      {fecha ? (
        <time className="pc-timeline__fecha" dateTime={fecha.slice(0, soloMes ? 7 : 10)}>
          <span className="pc-timeline__dia">{soloMes ? mesCorto(fecha) : diaDelMes(fecha)}</span>
          <span className="pc-timeline__mes">{soloMes ? '' : `${mesCorto(fecha)} `}{fecha.slice(0, 4)}</span>
        </time>
      ) : <span className="pc-timeline__fecha"><span className="pc-timeline__dia" aria-hidden="true">–</span><span className="pc-sr">Sin fecha</span></span>}
      <span className="pc-timeline__riel" aria-hidden="true"><span className="pc-timeline__punto" /></span>
      <div className="pc-timeline__cuerpo">
        <span className="pc-timeline__titulo">{titulo}</span>
        {detalle && <p className="pc-timeline__detalle">{detalle}</p>}
        {meta && <span className="pc-timeline__meta">{meta}</span>}
        {children}
      </div>
    </li>
  )
}

// ── Accesos rápidos ──────────────────────────────────────────────────────
export function Accesos({ etiqueta = 'Accesos rápidos', items }: {
  etiqueta?: string; items: { to: string; texto: string; icono: LucideIcon }[]
}) {
  return (
    <nav aria-label={etiqueta}>
      <ul className="pc-accesos">
        {items.map(({ to, texto, icono: Icono }) => (
          <li key={to}>
            <Link className="pc-acceso" to={to}>
              <span className="pc-acceso__icono"><Icono size={20} aria-hidden="true" /></span>
              <span className="pc-acceso__texto">{texto}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// ── Estructura de pantalla ───────────────────────────────────────────────
export function Encabezado({ titulo, sub, volver, acciones }: {
  titulo: string; sub?: ReactNode; volver?: { to: string; texto: string }; acciones?: ReactNode
}) {
  // El título de la pestaña acompaña a la pantalla (útil al compartir y en el historial).
  useEffect(() => { document.title = `${titulo} · PetCare 360°` }, [titulo])
  return (
    <header className="pc-encabezado">
      {volver && (
        <Link className="pc-volver" to={volver.to}><ArrowLeft size={18} aria-hidden="true" />{volver.texto}</Link>
      )}
      <div className="pc-encabezado__fila">
        <h1 className="pc-encabezado__titulo">{titulo}</h1>
        {acciones && <div className="pc-encabezado__acciones">{acciones}</div>}
      </div>
      {sub && <p className="pc-encabezado__sub">{sub}</p>}
    </header>
  )
}

export function Seccion({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section className="pc-seccion" aria-labelledby={id}>
      <div className="pc-seccion__cabeza">
        <h2 className="pc-seccion__titulo" id={id}>{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  )
}

// ── Estados de carga / vacío / error ─────────────────────────────────────
/**
 * Esqueleto de carga con la forma de lo que viene: `lista` (filas con avatar), `tarjetas` (cuadrícula),
 * `tabla` (cabecera + filas) o `detalle` (título y párrafos). Una sola región `role="status"` con el nombre de la carga.
 */
export type VarianteEsqueleto = 'lista' | 'tarjetas' | 'tabla' | 'detalle'

export function Cargando({ filas = 3, etiqueta = 'Cargando', variante = 'lista' }: { filas?: number; etiqueta?: string; variante?: VarianteEsqueleto }) {
  const n = Array.from({ length: filas }, (_, i) => i)
  if (variante === 'lista') {
    return (
      <div className="pc-esqueleto" role="status" aria-label={etiqueta}>
        {n.map((i) => <div key={i} className="pc-esqueleto__bloque" />)}
      </div>
    )
  }
  return (
    <div className={`pc-esq pc-esq--${variante}`} role="status" aria-label={etiqueta}>
      {variante === 'tarjetas' && n.map((i) => (
        <div key={i} className="pc-esq__tarjeta"><span className="pc-esq__linea pc-esq__linea--titulo" /><span className="pc-esq__linea" /><span className="pc-esq__linea pc-esq__linea--corta" /></div>
      ))}
      {variante === 'tabla' && (
        <div className="pc-esq__tabla">
          <span className="pc-esq__cabeza" />
          {n.map((i) => <div key={i} className="pc-esq__fila"><span className="pc-esq__linea pc-esq__linea--titulo" /><span className="pc-esq__linea pc-esq__linea--corta" /><span className="pc-esq__pastilla" /></div>)}
        </div>
      )}
      {variante === 'detalle' && (
        <div className="pc-esq__tarjeta">
          <span className="pc-esq__linea pc-esq__linea--titulo" />
          {n.map((i) => <span key={i} className={`pc-esq__linea${i % 3 === 2 ? ' pc-esq__linea--corta' : ''}`} />)}
        </div>
      )}
    </div>
  )
}

/** Estado vacío. `nivel` fija el encabezado para respetar el orden (h2 suelto, h3 dentro de una Seccion). */
export function Vacio({ icono: Icono, titulo, texto, accion, nivel: Nivel = 'h2' }: {
  icono: LucideIcon; titulo: string; texto?: string; accion?: ReactNode; nivel?: 'h2' | 'h3' | 'h4'
}) {
  return (
    <div className="pc-vacio">
      <div className="pc-vacio__icono"><Icono size={24} aria-hidden="true" /></div>
      <Nivel className="pc-vacio__titulo">{titulo}</Nivel>
      {texto && <p className="pc-vacio__texto">{texto}</p>}
      {accion}
    </div>
  )
}

/** Enlace de regreso para errores sin reintento (p. ej. `{ to: '/personal', texto: 'Volver a la agenda' }`). */
export interface Volver { to: string; texto: string }

/** Solo los fallos transitorios (sin red, 5xx, error inesperado) admiten «Reintentar». */
const esReintentable = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status >= 500

export function ErrorCarga({ error, reintentar, volver }: { error: unknown; reintentar: () => void; volver?: Volver }) {
  const enlace = volver && (
    <Link className="pc-btn pc-btn--secondary" to={volver.to}><ArrowLeft size={18} aria-hidden="true" />{volver.texto}</Link>
  )
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="pc-alerta pc-alerta--info" role="status">
        <SearchX size={18} aria-hidden="true" />
        <div className="pc-alerta__cuerpo">
          <p><strong>No encontramos lo que buscas</strong>Puede que se haya eliminado o que el enlace no sea correcto.</p>
          {enlace}
        </div>
      </div>
    )
  }
  return (
    <div className="pc-alerta pc-alerta--error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div className="pc-alerta__cuerpo">
        <p><strong>No se pudo cargar la información</strong>{mensajeDeError(error)}</p>
        {esReintentable(error) ? <Boton variante="secondary" icono={RotateCw} onClick={reintentar}>Reintentar</Boton> : enlace}
      </div>
    </div>
  )
}

/** Resuelve los tres estados de una consulta y entrega los datos al render. */
export function Consulta<T>({ q, filas, esqueleto, volver, tituloError, children }: {
  q: { data?: T; isPending: boolean; error: unknown; refetch: () => unknown }
  filas?: number
  /** Forma del esqueleto mientras carga (por defecto, lista). */
  esqueleto?: VarianteEsqueleto
  /** Salida ofrecida si el recurso no existe (404) o el error no admite reintento. */
  volver?: Volver
  /** Para pantallas cuyo título (h1) viene de los datos: si la consulta falla se muestra este título para que la pantalla no quede sin encabezado. */
  tituloError?: string
  children: (data: T) => ReactNode
}) {
  if (q.isPending) return <Cargando filas={filas} variante={esqueleto} />
  if (q.error || q.data === undefined) {
    return (
      <>
        {tituloError && <Encabezado titulo={tituloError} />}
        <ErrorCarga error={q.error} reintentar={() => void q.refetch()} volver={volver} />
      </>
    )
  }
  return <>{children(q.data)}</>
}

// ── Pestañas (patrón ARIA Tabs, activación automática) ──────────────────
export interface OpcionPestana<T extends string> { valor: T; texto: ReactNode }

/**
 * Pestañas accesibles: tablist + un único tabpanel con el contenido de la pestaña activa.
 * Tabulador entra a la pestaña activa (tabindex itinerante); ← → Inicio Fin cambian de pestaña.
 * Uso: <Pestanas etiqueta="Citas" opciones={[{ valor: 'proximas', texto: 'Próximas' }, …]}
 *        valor={tab} onCambiar={setTab}>{contenido de la pestaña activa}</Pestanas>
 */
export function Pestanas<T extends string>({ etiqueta, opciones, valor, onCambiar, children }: {
  etiqueta: string; opciones: OpcionPestana<T>[]; valor: T; onCambiar: (v: T) => void; children: ReactNode
}) {
  const base = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const idTab = (i: number) => `${base}-tab-${i}`
  const idPanel = `${base}-panel`
  // En pantallas angostas la tira puede desplazarse: la pestaña activa siempre queda a la vista (solo mueve la tira, nunca la página).
  useEffect(() => {
    const tab = refs.current[opciones.findIndex((o) => o.valor === valor)]
    const tira = tab?.parentElement
    if (!tab || !tira || tira.scrollWidth <= tira.clientWidth) return
    const t = tab.getBoundingClientRect()
    const c = tira.getBoundingClientRect()
    if (t.left < c.left) tira.scrollLeft -= c.left - t.left + 3
    else if (t.right > c.right) tira.scrollLeft += t.right - c.right + 3
  }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps -- solo al cambiar de pestaña, no al redibujar
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const actual = opciones.findIndex((o) => o.valor === valor)
    const n = opciones.length
    const destino = ({ ArrowRight: actual + 1, ArrowLeft: actual - 1 + n, Home: 0, End: n - 1 } as Record<string, number>)[e.key]
    if (destino === undefined) return
    e.preventDefault()
    const i = destino % n
    onCambiar(opciones[i].valor)
    refs.current[i]?.focus()
  }
  return (
    <>
      <div className="pc-tabs" role="tablist" aria-label={etiqueta} onKeyDown={teclas}>
        {opciones.map((o, i) => {
          const activa = o.valor === valor
          return (
            <button key={o.valor} ref={(el) => { refs.current[i] = el }} type="button" role="tab" id={idTab(i)}
              className="pc-tabs__tab" aria-selected={activa} aria-controls={activa ? idPanel : undefined}
              tabIndex={activa ? 0 : -1} onClick={() => onCambiar(o.valor)}>
              {o.texto}
            </button>
          )
        })}
      </div>
      <div className="pc-tabs__panel" role="tabpanel" id={idPanel} aria-labelledby={idTab(Math.max(0, opciones.findIndex((o) => o.valor === valor)))} tabIndex={0}>
        {children}
      </div>
    </>
  )
}

// ── Diálogo modal (elemento nativo: foco atrapado y Escape gratis) ───────
export function Dialogo({ abierto, onCerrar, titulo, children, completo }: {
  abierto: boolean; onCerrar: () => void; titulo: string; children: ReactNode
  /** Contenido largo: ancho y, en el celular, pantalla completa. */
  completo?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])
  return (
    <dialog ref={ref} className={completo ? 'pc-dialogo pc-dialogo--completo' : 'pc-dialogo'} aria-labelledby={id}
      // Solo el cierre de ESTE diálogo: el de uno abierto encima (una confirmación) no cierra el de abajo.
      onClose={(e) => { if (e.target === ref.current) onCerrar() }}
      onClick={(e) => { if (e.target === ref.current) onCerrar() }}>
      {abierto && (
        <div className="pc-dialogo__cuerpo">
          <div className="pc-dialogo__cabeza">
            <h2 className="pc-dialogo__titulo" id={id}>{titulo}</h2>
            <button type="button" className="pc-icon-btn" onClick={onCerrar} aria-label="Cerrar">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

// ── Avisos flotantes (toasts) ────────────────────────────────────────────
interface AvisoActivo { id: number; texto: string; tipo: TipoAviso }
const MAX_AVISOS = 3
const DURACION_AVISO: Record<TipoAviso, number> = { exito: 4000, info: 5000, error: 8000 }
const ICONO_AVISO: Record<TipoAviso, LucideIcon> = { exito: CheckCircle2, info: Info, error: AlertCircle }

/**
 * Pila de avisos (máx. 3). Se cierran solos (más tiempo los errores), se pausan al pasar el puntero o
 * enfocar, y llevan botón «Cerrar». La región es `aria-live`: lo que aparece se anuncia; los errores con prioridad.
 */
export function AvisoProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<AvisoActivo[]>([])
  const temporizadores = useRef(new Map<number, number>())
  const contador = useRef(0)

  const quitar = useCallback((id: number) => {
    window.clearTimeout(temporizadores.current.get(id))
    temporizadores.current.delete(id)
    setAvisos((a) => a.filter((x) => x.id !== id))
  }, [])
  const programar = useCallback((id: number, tipo: TipoAviso) => {
    window.clearTimeout(temporizadores.current.get(id))
    temporizadores.current.set(id, window.setTimeout(() => quitar(id), DURACION_AVISO[tipo]))
  }, [quitar])
  const pausar = (id: number) => { window.clearTimeout(temporizadores.current.get(id)) }

  const avisar = useCallback((texto: string, tipo: TipoAviso = 'exito') => {
    const id = ++contador.current
    setAvisos((a) => [...a.filter((x) => x.texto !== texto), { id, texto, tipo }].slice(-MAX_AVISOS))
    programar(id, tipo)
  }, [programar])
  useEffect(() => () => { temporizadores.current.forEach((t) => window.clearTimeout(t)) }, [])

  return (
    <AvisoContext.Provider value={avisar}>
      {children}
      <div className="pc-avisos" aria-live="polite" aria-relevant="additions" role="region" aria-label="Notificaciones">
        {avisos.map((a) => {
          const Icono = ICONO_AVISO[a.tipo]
          return (
            <div key={a.id} className={`pc-aviso pc-aviso--${a.tipo}`} role={a.tipo === 'error' ? 'alert' : 'status'}
              onMouseEnter={() => pausar(a.id)} onMouseLeave={() => programar(a.id, a.tipo)}
              onFocus={() => pausar(a.id)} onBlur={() => programar(a.id, a.tipo)}>
              <Icono size={18} aria-hidden="true" />
              <span className="pc-aviso__texto">{a.texto}</span>
              <button type="button" className="pc-aviso__cerrar" onClick={() => quitar(a.id)} aria-label="Cerrar aviso">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </AvisoContext.Provider>
  )
}
