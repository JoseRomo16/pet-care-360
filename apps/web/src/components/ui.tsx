import { AvisoContext } from './aviso-context'
import {
  useCallback, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type KeyboardEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link } from 'react-router'
import { AlertCircle, ArrowLeft, CheckCircle2, Info, RotateCw, SearchX, X, type LucideIcon } from 'lucide-react'
import { ApiError, erroresPorCampo, mensajeDeError } from '../lib/api'
import type { EstadoCita } from '../lib/types'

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
type Variante = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'rol'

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
interface CampoBase { label: string; error?: string; ayuda?: string; opcional?: boolean }

function useCampo(error?: string, ayuda?: string) {
  const id = useId()
  const descr = [error && `${id}-e`, ayuda && `${id}-a`].filter(Boolean).join(' ') || undefined
  return { id, descr }
}

function Envoltura({ id, label, opcional, error, ayuda, children }: CampoBase & { id: string; children: ReactNode }) {
  return (
    <div className="pc-campo">
      <label className="pc-campo__label" htmlFor={id}>
        {label} {opcional && <span className="pc-campo__opcional">(opcional)</span>}
      </label>
      {children}
      {ayuda && <p className="pc-campo__ayuda" id={`${id}-a`}>{ayuda}</p>}
      {error && (
        <p className="pc-campo__error" id={`${id}-e`}>
          <AlertCircle size={16} aria-hidden="true" />{error}
        </p>
      )}
    </div>
  )
}

export function Campo({ label, error, ayuda, opcional, ...rest }: CampoBase & InputHTMLAttributes<HTMLInputElement>) {
  const { id, descr } = useCampo(error, ayuda)
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} opcional={opcional}>
      <input id={id} className="pc-campo__control" aria-invalid={!!error || undefined} aria-describedby={descr}
        required={!opcional} {...rest} />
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

export function AreaTexto({ label, error, ayuda, opcional, ...rest }: CampoBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, descr } = useCampo(error, ayuda)
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} opcional={opcional}>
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
                <button type="button" className="pc-resumen-errores__enlace" onClick={() => irAlCampo(nombre)}>{mensaje}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function Alerta({ tipo = 'info', children }: { tipo?: 'info' | 'exito'; children: ReactNode }) {
  const Icono = tipo === 'exito' ? CheckCircle2 : Info
  return (
    <div className={`pc-alerta pc-alerta--${tipo}`} role="status">
      <Icono size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

// ── Chips de estado ──────────────────────────────────────────────────────
const TONO_CITA: Record<EstadoCita, string> = {
  Programada: 'info', Confirmada: 'exito', Realizada: '', Cancelada: 'peligro', 'No atendida': 'aviso',
}

export function ChipEstado({ estado }: { estado: string }) {
  const tono = (TONO_CITA as Record<string, string>)[estado]
    ?? ({ Activo: 'exito', Activa: 'exito', Disponible: 'exito', Inactivo: '', Inactiva: '', Vencida: 'aviso', Fallecida: '' } as Record<string, string>)[estado]
    ?? ''
  return <span className={`pc-chip${tono ? ` pc-chip--${tono}` : ''}`}>{estado}</span>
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
export function Cargando({ filas = 3, etiqueta = 'Cargando' }: { filas?: number; etiqueta?: string }) {
  return (
    <div className="pc-esqueleto" role="status" aria-label={etiqueta}>
      {Array.from({ length: filas }, (_, i) => <div key={i} className="pc-esqueleto__bloque" />)}
    </div>
  )
}

/** Estado vacío. `nivel` fija el encabezado para respetar el orden (h2 suelto, h3 dentro de una Seccion). */
export function Vacio({ icono: Icono, titulo, texto, accion, nivel: Nivel = 'h2' }: {
  icono: LucideIcon; titulo: string; texto?: string; accion?: ReactNode; nivel?: 'h2' | 'h3' | 'h4'
}) {
  return (
    <div className="pc-vacio">
      <div className="pc-vacio__icono"><Icono size={26} aria-hidden="true" /></div>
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
export function Consulta<T>({ q, filas, volver, children }: {
  q: { data?: T; isPending: boolean; error: unknown; refetch: () => unknown }
  filas?: number
  /** Salida ofrecida si el recurso no existe (404) o el error no admite reintento. */
  volver?: Volver
  children: (data: T) => ReactNode
}) {
  if (q.isPending) return <Cargando filas={filas} />
  if (q.error || q.data === undefined) return <ErrorCarga error={q.error} reintentar={() => void q.refetch()} volver={volver} />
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
export function Dialogo({ abierto, onCerrar, titulo, children }: {
  abierto: boolean; onCerrar: () => void; titulo: string; children: ReactNode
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
    <dialog ref={ref} className="pc-dialogo" aria-labelledby={id} onClose={onCerrar}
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

// ── Aviso flotante (confirmación de acciones) ────────────────────────────
export function AvisoProvider({ children }: { children: ReactNode }) {
  const [texto, setTexto] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const avisar = useCallback((t: string) => {
    window.clearTimeout(timer.current)
    setTexto(t)
    timer.current = window.setTimeout(() => setTexto(null), 3500)
  }, [])
  return (
    <AvisoContext.Provider value={avisar}>
      {children}
      <div aria-live="polite" className="pc-sr">{texto}</div>
      {texto && (
        <div className="pc-aviso" aria-hidden="true">
          <CheckCircle2 size={18} />{texto}
        </div>
      )}
    </AvisoContext.Provider>
  )
}
