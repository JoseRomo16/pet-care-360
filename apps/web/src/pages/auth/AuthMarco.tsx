import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { CalendarDays, ClipboardList, House, type LucideIcon } from 'lucide-react'
import { Isotipo } from '../../components/ui'

const PUNTOS: { icono: LucideIcon; titulo: string; texto: string }[] = [
  { icono: House, titulo: 'Visitas a domicilio', texto: 'Consultas, vacunas, baño y paseos en la dirección que elijas.' },
  { icono: ClipboardList, titulo: 'Historial de cada visita', texto: 'Qué se hizo, medicamentos, recomendaciones y próximo control.' },
  { icono: CalendarDays, titulo: 'Agenda para el equipo', texto: 'Veterinarios, estilistas y cuidadores ven sus visitas del día en el teléfono.' },
]

/**
 * Portada navy con la promesa del servicio + panel claro con el formulario.
 * `compacto`: en móvil la portada se reduce a la marca (formularios largos como el registro).
 */
export function AuthMarco({ titulo, compacto, children }: { titulo: string; compacto?: boolean; children: ReactNode }) {
  useEffect(() => { document.title = `${titulo} · PetCare 360°` }, [titulo])
  return (
    <div className="pc-auth">
      <div className={`pc-auth__portada${compacto ? ' pc-auth__portada--compacta' : ''}`}>
        <div className="pc-auth__marca"><Isotipo size={32} />PetCare 360°</div>
        <p className="pc-auth__lema">El cuidado de tu mascota llega a tu puerta.</p>
        <p className="pc-auth__bajada">Consultas, vacunas, baño y paseos a domicilio, con profesionales verificados.</p>
        <ul className="pc-auth__puntos">
          {PUNTOS.map(({ icono: Icono, titulo: t, texto }) => (
            <li key={t} className="pc-auth__punto">
              <span className="pc-auth__punto-icono"><Icono size={20} aria-hidden="true" /></span>
              <span><strong>{t}</strong>{texto}</span>
            </li>
          ))}
        </ul>
      </div>
      <main className="pc-auth__panel">
        <div className="pc-auth__contenido">
          <h1 className="pc-auth__titulo">{titulo}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}
