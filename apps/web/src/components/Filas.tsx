import { Link } from 'react-router'
import { Cat, ChevronRight, Dog, PawPrint } from 'lucide-react'
import type { Cita, Especie } from '../lib/types'
import { fechaLarga, horaPartes } from '../lib/format'
import { ChipEstado } from './ui'

export function IconoEspecie({ especie, size = 22 }: { especie: Especie; size?: number }) {
  const Icono = especie === 'Canino' ? Dog : especie === 'Felino' ? Cat : PawPrint
  return <Icono size={size} aria-hidden="true" />
}

/** Fila de cita reutilizada por los tres roles. `conFecha` muestra el día (listas largas). */
export function FilaCita({ cita, to, conFecha = true, mostrar = 'personal' }: {
  cita: Cita; to: string; conFecha?: boolean; mostrar?: 'personal' | 'mascota'
}) {
  return (
    <li>
      <Link to={to} className="pc-fila">
        <span className="pc-fila__hora">{horaPartes(cita.hora_inicio).valor}<small>{horaPartes(cita.hora_inicio).sufijo}</small></span>
        <span className="pc-fila__cuerpo">
          <span className="pc-fila__titulo">{cita.servicio}</span>
          <span className="pc-fila__meta">
            <span><IconoEspecie especie={cita.especie} size={15} />{cita.mascota}</span>
            {conFecha && <span>{fechaLarga(cita.fecha)}</span>}
            <span>{mostrar === 'personal' ? cita.personal : cita.direccion_atencion}</span>
          </span>
        </span>
        <span className="pc-fila__fin">
          <ChipEstado estado={cita.estado} />
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </li>
  )
}
