import { Link } from 'react-router'
import { MapPin, UserRound } from 'lucide-react'
import { fechaLarga, hora, horaDeInstante, nombreCorto } from '../lib/format'
import { inicioDeVisita, type EstadoVisible } from '../lib/citas'
import { useAhora } from '../lib/useAhora'
import { Avatar, ChipEstado } from './ui'
import '../styles/salud.css'

/** Margen antes de decir que llega tarde: un minuto de redondeo no es un retraso. */
const TOLERANCIA_MS = 60_000

/**
 * Aviso en vivo «va en camino» (como el seguimiento de un domicilio): quién viene (sus iniciales),
 * a qué hora llega y una línea de avance de `desde` a `llegada` que se recalcula cada 30 s. Si la
 * llegada estimada pasa de la hora acordada (`fecha` + `horaInicio`), lo dice sin rodeos. El texto
 * vive en una región `status` (aria-live polite): solo se anuncia cuando cambia la hora estimada.
 */
export function EstadoEnCamino({ profesional, desde, llegada, fecha, horaInicio }: {
  profesional: string; desde: string; llegada: string
  /** Fecha y hora acordadas de la visita: con ellas se avisa si la llegada se retrasa. */
  fecha?: string; horaInicio?: string
}) {
  const ahora = useAhora(30_000)
  const ini = Date.parse(desde)
  const fin = Date.parse(llegada)
  const total = Math.max(1, fin - ini)
  const avance = Math.min(100, Math.max(0, Math.round(((ahora - ini) / total) * 100)))
  const faltan = Math.ceil((fin - ahora) / 60_000)
  const quien = nombreCorto(profesional)
  const horaLlegada = horaDeInstante(llegada)
  const tarde = fecha && horaInicio ? fin - inicioDeVisita(fecha, horaInicio) > TOLERANCIA_MS : false
  return (
    <span className="pc-encamino">
      <span className="pc-encamino__fila">
        <span className="pc-encamino__icono"><Avatar nombre={profesional} /></span>
        <span className="pc-encamino__texto" role="status">
          <strong className="pc-encamino__titulo">{quien} va en camino</strong>
          <span className={`pc-encamino__llegada${tarde ? ' pc-encamino__llegada--tarde' : ''}`}>
            {faltan <= 0 ? <>Está por llegar (estimado <span className="pc-numerico">{horaLlegada}</span>)</>
              : tarde ? <>Llegará más tarde de la hora acordada, hacia las <span className="pc-numerico">{horaLlegada}</span></>
                : <>Llega hacia las <span className="pc-numerico">{horaLlegada}</span></>}
          </span>
        </span>
        {faltan > 0 && <span className="pc-encamino__faltan pc-numerico">{faltan} min</span>}
      </span>
      <progress className="pc-encamino__barra" max={100} value={avance}
        aria-label={`Avance del trayecto de ${quien}`} aria-valuetext={faltan > 1 ? `Faltan unos ${faltan} minutos` : faltan === 1 ? 'Falta 1 minuto' : 'Por llegar'} />
    </span>
  )
}

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * Tarjeta de la próxima visita a domicilio: qué, cuándo, quién y dónde se leen de un vistazo.
 * Toda la tarjeta es el enlace; el «botón» es su señal visual. `estado` y `profesional` son opcionales.
 */
export function Visita({
  to, fecha, horaInicio, titulo, detalle, direccion, accion = 'Ver detalle de la visita',
  estado, profesional, enCamino,
}: {
  to: string; fecha: string; horaInicio: string; titulo: string; detalle: string; direccion: string; accion?: string
  /** Muestra el chip de estado junto al título (estado visible: «En camino» incluido). */
  estado?: EstadoVisible
  /** Muestra avatar de iniciales con nombre y oficio en lugar de la línea `detalle`. */
  profesional?: { nombre: string; oficio?: string }
  /** Aviso «va en camino» del profesional (instantes ISO-8601). */
  enCamino?: { profesional: string; desde: string; llegada: string }
}) {
  const cuando = fechaLarga(fecha)
  const aviso = enCamino ? `, ${nombreCorto(enCamino.profesional)} va en camino y llega hacia las ${horaDeInstante(enCamino.llegada)}` : ''
  const tarde = enCamino ? Date.parse(enCamino.llegada) - inicioDeVisita(fecha, horaInicio) > TOLERANCIA_MS : false
  return (
    <Link to={to} className={`pc-visita${enCamino ? ' pc-visita--en-camino' : ''}`}
      aria-label={`${titulo}, ${cuando} a las ${hora(horaInicio)}${aviso}${tarde ? ', más tarde de la hora acordada' : ''}, ${accion}`}>
      <span className="pc-visita__cabeza">
        <span className="pc-visita__titulo">{titulo}</span>
        {estado && <ChipEstado estado={estado} />}
      </span>
      <span className="pc-visita__cuando">{mayus(cuando)}, {hora(horaInicio)}</span>
      {enCamino && <EstadoEnCamino {...enCamino} fecha={fecha} horaInicio={horaInicio} />}
      <span className="pc-visita__meta">
        {/* Con el aviso «en camino» el profesional ya aparece arriba (iniciales y nombre): no se repite. */}
        {enCamino ? null : profesional ? (
          <span className="pc-visita__linea">
            <Avatar nombre={profesional.nombre} tamano="sm" />
            <span className="pc-visita__detalle">
              <strong>{profesional.nombre}</strong>
              {profesional.oficio && <span>{profesional.oficio}</span>}
            </span>
          </span>
        ) : (
          <span className="pc-visita__linea"><UserRound size={20} aria-hidden="true" /><span className="pc-visita__detalle">{detalle}</span></span>
        )}
        <span className="pc-visita__linea"><MapPin size={20} aria-hidden="true" /><span className="pc-visita__detalle">{direccion}</span></span>
      </span>
      <span className="pc-visita__ver pc-btn pc-btn--primary">{accion}</span>
    </Link>
  )
}
