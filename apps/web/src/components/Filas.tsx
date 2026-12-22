import { Link } from 'react-router'
import { Cat, ChevronRight, Dog, PawPrint } from 'lucide-react'
import { estadoVisible } from '../lib/citas'
import type { Cita, Especie } from '../lib/types'
import { fechaFila, horaPartes } from '../lib/format'
import { ChipEstado } from './ui'

export function IconoEspecie({ especie, size = 22 }: { especie: Especie; size?: number }) {
  const Icono = especie === 'Canino' ? Dog : especie === 'Felino' ? Cat : PawPrint
  return <Icono size={size} aria-hidden="true" />
}

/**
 * Fila de cita reutilizada por los tres roles. `conFecha` muestra el día (listas largas);
 * `conMascota={false}` la omite cuando la lista ya es de una sola mascota.
 * En pantallas estrechas el estado baja bajo el título para que la fila no se parta en 4–5 líneas.
 */
export function FilaCita({ cita, to, conFecha = true, conMascota = true, mostrar = 'personal' }: {
  cita: Cita; to: string; conFecha?: boolean; conMascota?: boolean; mostrar?: 'personal' | 'mascota'
}) {
  return (
    <li>
      <Link to={to} className="pc-fila">
        <span className="pc-fila__hora">{horaPartes(cita.hora_inicio).valor}<small>{horaPartes(cita.hora_inicio).sufijo}</small></span>
        <span className="pc-fila__cuerpo">
          <span className="pc-fila__titulo">{cita.servicio}</span>
          <span className="pc-fila__meta">
            {conMascota && <span><IconoEspecie especie={cita.especie} size={15} />{cita.mascota}</span>}
            {conFecha && <span>{fechaFila(cita.fecha)}</span>}
            <span>{mostrar === 'personal' ? cita.personal : cita.direccion_atencion}</span>
          </span>
          <span className="pc-fila__estado"><ChipEstado estado={estadoVisible(cita)} /></span>
        </span>
        <span className="pc-fila__fin">
          <span className="pc-fila__estado-lateral"><ChipEstado estado={estadoVisible(cita)} /></span>
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </li>
  )
}
