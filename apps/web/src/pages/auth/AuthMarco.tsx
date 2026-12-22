import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { CalendarDays, ClipboardList, House, type LucideIcon } from 'lucide-react'
import { Isotipo } from '../../components/ui'
import { EnlacesLegales } from '../../components/EnlacesLegales'
import { BotonTema } from '../../components/BotonTema'

const PUNTOS: { icono: LucideIcon; titulo: string; texto: string }[] = [
  { icono: House, titulo: 'Visitas a domicilio', texto: 'Consultas, vacunas, baño y peluquería en la dirección que elijas.' },
  { icono: ClipboardList, titulo: 'Historial de cada visita', texto: 'Qué se hizo, medicamentos y próximo control.' },
  { icono: CalendarDays, titulo: 'Agenda para el equipo', texto: 'Veterinarios y cuidadores ven sus visitas del día.' },
]

/** Huella: almohadilla y cuatro dedos (mismo dibujo que el isotipo). */
function Huella({ x, y, giro, escala = 1, color }: { x: number; y: number; giro: number; escala?: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro}) scale(${escala})`} fill={color}>
      <ellipse cx="0" cy="7" rx="10" ry="8.5" />
      <circle cx="-11.5" cy="-6" r="4.2" />
      <circle cx="-4.2" cy="-12.5" r="4.2" />
      <circle cx="4.2" cy="-12.5" r="4.2" />
      <circle cx="11.5" cy="-6" r="4.2" />
    </g>
  )
}

/**
 * Ilustración de marca: la casa (el servicio llega a domicilio) dentro del anillo de 360°,
 * con un rastro de huellas que llega a la puerta. Solo formas simples, colores de la paleta.
 */
function Ilustracion() {
  return (
    <svg className="pc-auth__ilustracion" viewBox="0 0 360 260" aria-hidden="true" focusable="false">
      <circle cx="210" cy="128" r="104" fill="#1F3B57" />
      <circle cx="210" cy="128" r="118" fill="none" stroke="#2E86AB" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
      <path d="M210 10a118 118 0 0 1 112 82" fill="none" stroke="#E8734A" strokeWidth="5" strokeLinecap="round" />
      <circle cx="322" cy="92" r="7" fill="#E8734A" />
      {/* Casa */}
      <path d="M150 128 210 78l60 50" fill="none" stroke="#E8734A" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M162 124 210 86l48 38v62a6 6 0 0 1-6 6h-84a6 6 0 0 1-6-6Z" fill="#FAF6F3" />
      <rect x="196" y="146" width="28" height="46" rx="14" fill="#16324A" />
      <rect x="230" y="132" width="18" height="18" rx="4" fill="#2E86AB" />
      <rect x="172" y="132" width="18" height="18" rx="4" fill="#2E86AB" />
      {/* Corazón sobre la puerta */}
      <path d="M210 122c-4-6-13-4-13 3 0 6 13 12 13 12s13-6 13-12c0-7-9-9-13-3Z" fill="#E8734A" />
      {/* Suelo */}
      <path d="M118 192h184" stroke="#2E86AB" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      {/* Rastro de huellas hacia la puerta */}
      <Huella x={40} y={232} giro={-58} escala={0.8} color="#F2B544" />
      <Huella x={78} y={214} giro={-64} escala={0.8} color="#F2B544" />
      <Huella x={116} y={226} giro={-70} escala={0.8} color="#F2B544" />
      <Huella x={152} y={206} giro={-76} escala={0.8} color="#F2B544" />
    </svg>
  )
}

/**
 * Marco de acceso. Escritorio: panel de marca navy (lema, ilustración, puntos) a la izquierda y
 * tarjeta del formulario sobre el lienzo cálido a la derecha. Móvil: franja navy con la marca y el lema
 * y la tarjeta encima, de borde redondeado. `compacto` (registro): en móvil la franja queda solo en la marca.
 */
export function AuthMarco({ titulo, compacto, children }: { titulo: string; compacto?: boolean; children: ReactNode }) {
  useEffect(() => { document.title = `${titulo} · PetCare 360°` }, [titulo])
  return (
    <div className={`pc-auth${compacto ? ' pc-auth--compacto' : ''}`}>
      <aside className="pc-auth__portada" aria-label="PetCare 360°">
        <div className="pc-auth__marca"><Isotipo size={32} />PETCARE 360°</div>
        <p className="pc-auth__lema">El cuidado de tu mascota llega a tu puerta.</p>
        <p className="pc-auth__bajada">Consultas, vacunas, baño y peluquería a domicilio, con veterinarios y estilistas del equipo.</p>
        <Ilustracion />
        <ul className="pc-auth__puntos">
          {PUNTOS.map(({ icono: Icono, titulo: t, texto }) => (
            <li key={t} className="pc-auth__punto">
              <span className="pc-auth__punto-icono"><Icono size={20} aria-hidden="true" /></span>
              <span><strong>{t}</strong>{texto}</span>
            </li>
          ))}
        </ul>
      </aside>
      <BotonTema className="pc-icon-btn pc-auth__tema" />
      <main className="pc-auth__panel">
        <div className="pc-auth__tarjeta">
          <h1 className="pc-auth__titulo">{titulo}</h1>
          {children}
          <EnlacesLegales className="pc-legal-enlaces--pie" />
        </div>
      </main>
    </div>
  )
}
