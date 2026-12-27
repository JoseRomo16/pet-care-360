import { cloneElement, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement } from 'react'
import type { LucideIcon } from 'lucide-react'

/*
 * Tooltip propio (sin dependencias): WCAG 1.4.13 — aparece con puntero (tras una pausa) o con el foco de teclado,
 * se puede cerrar con Esc sin mover el foco y no desaparece al pasar el puntero sobre ella.
 * No usa Base UI a propósito: el posicionamiento con floating-ui añadiría ~35 kB gzip a cada área por dos pistas.
 */
export function Tooltip({ texto, children, alinear = 'fin' }: {
  texto: string; children: ReactElement<Record<string, unknown>>
  /** Lado donde se ancla respecto al control: 'fin' evita que se salga por el borde derecho de la pantalla. */
  alinear?: 'centro' | 'inicio' | 'fin'
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const abrir = (demora: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setVisible(true), demora) }
  const cerrar = () => { window.clearTimeout(timer.current); setVisible(false) }

  useEffect(() => {
    if (!visible) return
    const alTecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar() } }
    document.addEventListener('keydown', alTecla, true)
    return () => document.removeEventListener('keydown', alTecla, true)
  }, [visible])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <span className="pc-tip" onMouseEnter={() => abrir(400)} onMouseLeave={cerrar}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) abrir(0) }} onBlur={cerrar}>
      {cloneElement(children, { 'aria-describedby': visible ? id : undefined })}
      {visible && <span role="tooltip" id={id} className={`pc-tooltip pc-tooltip--${alinear}`}>{texto}</span>}
    </span>
  )
}

/** Botón solo con ícono: nombre accesible obligatorio (`etiqueta`) y pista con el mismo texto. */
export function BotonIcono({ etiqueta, icono: Icono, onClick, className = '', tamano = 20, ...rest }: {
  etiqueta: string; icono: LucideIcon; onClick?: () => void; className?: string; tamano?: number
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'aria-label'>) {
  return (
    <Tooltip texto={etiqueta}>
      <button type="button" className={`pc-icon-btn ${className}`.trim()} aria-label={etiqueta} onClick={onClick} {...rest}>
        <Icono size={tamano} aria-hidden="true" />
      </button>
    </Tooltip>
  )
}
