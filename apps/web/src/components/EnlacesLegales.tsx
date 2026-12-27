import { Link } from 'react-router'
import '../styles/legal.css'

/** Enlaces a la Política de Tratamiento de Datos y a los Términos y Condiciones. */
export function EnlacesLegales({ className = '', abrirAparte = false }: { className?: string; abrirAparte?: boolean }) {
  // En formularios se abren en otra pestaña para no perder lo que la persona ya escribió.
  const extra = abrirAparte ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  return (
    <nav className={`pc-legal-enlaces ${className}`.trim()} aria-label="Información legal">
      <Link to="/privacidad" {...extra}>Política de datos{abrirAparte && <span className="pc-sr"> (se abre en otra pestaña)</span>}</Link>
      <span aria-hidden="true">·</span>
      <Link to="/terminos" {...extra}>Términos y condiciones{abrirAparte && <span className="pc-sr"> (se abre en otra pestaña)</span>}</Link>
      <span aria-hidden="true">·</span>
      <Link to="/ayuda" {...extra}>Ayuda{abrirAparte && <span className="pc-sr"> (se abre en otra pestaña)</span>}</Link>
    </nav>
  )
}
