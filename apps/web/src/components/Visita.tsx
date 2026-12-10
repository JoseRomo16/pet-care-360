import { Link } from 'react-router'
import { MapPin } from 'lucide-react'
import { fechaLarga, hora, horaPartes } from '../lib/format'

/**
 * Elemento firma: la próxima visita a domicilio. La hora es protagonista y un trazo
 * punteado dibuja el camino del profesional hasta la casa (la promesa del servicio).
 */
export function Visita({ to, fecha, horaInicio, titulo, detalle, direccion, accion = 'Ver detalle de la visita' }: {
  to: string; fecha: string; horaInicio: string; titulo: string; detalle: string; direccion: string; accion?: string
}) {
  const cuando = fechaLarga(fecha)
  return (
    <Link to={to} className="pc-visita" aria-label={`${titulo}, ${cuando} a las ${hora(horaInicio)}. ${accion}`}>
      <div>
        <div className="pc-visita__cuando">Tu próxima visita es {cuando}</div>
        <div className="pc-visita__hora">{horaPartes(horaInicio).valor}<span className="pc-visita__sufijo">{horaPartes(horaInicio).sufijo}</span></div>
        <div className="pc-visita__quien">{titulo}</div>
        <div className="pc-visita__donde" style={{ opacity: .92 }}>{detalle}</div>
        <div className="pc-visita__donde"><MapPin size={16} aria-hidden="true" />{direccion}</div>
        <span className="pc-visita__ver">{accion}</span>
      </div>
      <svg className="pc-visita__ruta" viewBox="0 0 104 160" aria-hidden="true" fill="none" preserveAspectRatio="xMidYMid meet">
        <path className="pc-visita__trazo" d="M20 148 C 20 110, 84 112, 76 78 S 30 52, 52 34" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="20" cy="148" r="6" fill="currentColor" opacity=".9" />
        <g className="pc-visita__casa" transform="translate(36 6)">
          <path d="M2 15 16 3l14 12v14a1.5 1.5 0 0 1-1.5 1.5h-25A1.5 1.5 0 0 1 2 29Z" fill="currentColor" />
          <rect x="12" y="19" width="8" height="11" rx="1" fill="#FFFFFF" opacity=".9" />
        </g>
      </svg>
    </Link>
  )
}
