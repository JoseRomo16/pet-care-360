import { Link } from 'react-router'
import { MapPin, UserRound } from 'lucide-react'
import type { EstadoCita } from '../lib/types'
import { fechaLarga, hora } from '../lib/format'
import { Avatar, ChipEstado } from './ui'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * Tarjeta de la próxima visita a domicilio: qué, cuándo, quién y dónde se leen de un vistazo.
 * Toda la tarjeta es el enlace; el «botón» es su señal visual. `estado` y `profesional` son opcionales.
 */
export function Visita({
  to, fecha, horaInicio, titulo, detalle, direccion, accion = 'Ver detalle de la visita',
  estado, profesional, etiqueta = 'Próxima visita',
}: {
  to: string; fecha: string; horaInicio: string; titulo: string; detalle: string; direccion: string; accion?: string
  /** Muestra el chip de estado en la cabecera. */
  estado?: EstadoCita
  /** Muestra avatar de iniciales con nombre y oficio en lugar de la línea `detalle`. */
  profesional?: { nombre: string; oficio?: string }
  etiqueta?: string
}) {
  const cuando = fechaLarga(fecha)
  return (
    <Link to={to} className="pc-visita" aria-label={`${titulo}, ${cuando} a las ${hora(horaInicio)}, ${accion}`}>
      <span className="pc-visita__cabeza">
        <span className="pc-visita__etiqueta">{etiqueta}</span>
        {estado && <ChipEstado estado={estado} />}
      </span>
      <span className="pc-visita__titulo">{titulo}</span>
      <span className="pc-visita__cuando">{mayus(cuando)}, {hora(horaInicio)}</span>
      <span className="pc-visita__meta">
        {profesional ? (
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
