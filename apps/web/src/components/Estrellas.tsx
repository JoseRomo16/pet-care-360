import { Star } from 'lucide-react'

const TEXTO = ['', 'Muy mala', 'Mala', 'Regular', 'Buena', 'Excelente']

/** Grupo de radios accesible (flechas del teclado) con apariencia de estrellas. */
export function Estrellas({ valor, onCambio, nombre = 'puntaje' }: { valor: number; onCambio: (n: number) => void; nombre?: string }) {
  return (
    <fieldset className="pc-estrellas">
      <legend className="pc-campo__label">¿Cómo fue la atención?</legend>
      <div className="pc-estrellas__fila">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={`pc-estrella${n <= valor ? ' pc-estrella--activa' : ''}`}>
            <input type="radio" name={nombre} value={n} checked={valor === n} onChange={() => onCambio(n)} aria-label={`${n} de 5, ${TEXTO[n]}`} />
            <span><Star size={30} fill={n <= valor ? 'currentColor' : 'none'} aria-hidden="true" /></span>
          </label>
        ))}
      </div>
      <span className="pc-muted" aria-hidden="true" style={{ font: 'var(--pc-text-body-sm)', minHeight: '1.5em' }}>{TEXTO[valor]}</span>
    </fieldset>
  )
}

export function EstrellasFijas({ puntaje }: { puntaje: number }) {
  return (
    <span role="img" aria-label={`${puntaje} de 5 estrellas`} style={{ display: 'inline-flex', color: 'var(--pc-coral-action)' }}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={18} fill={n <= puntaje ? 'currentColor' : 'none'} aria-hidden="true" />)}
    </span>
  )
}
