import { useState } from 'react'
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { OPCIONES_TEMA, useTema, type PreferenciaTema } from '../lib/tema'

const ICONO: Record<PreferenciaTema, LucideIcon> = { claro: Sun, oscuro: Moon, sistema: Monitor }
const SIGUIENTE: Record<PreferenciaTema, PreferenciaTema> = { claro: 'oscuro', oscuro: 'sistema', sistema: 'claro' }
const NOMBRE: Record<PreferenciaTema, string> = { claro: 'Claro', oscuro: 'Oscuro', sistema: 'Sistema' }

/**
 * Selector de apariencia.
 * - Por defecto (`variante="ciclo"`): un botón que recorre Claro → Oscuro → Sistema; el ícono y la etiqueta muestran la
 *   opción activa. `conTexto` agrega la etiqueta visible (barra lateral); sin ella queda un botón de ícono con tooltip.
 * - `variante="segmentado"`: tres botones con aria-pressed (ajustes del perfil).
 */
export function BotonTema({
  variante = 'ciclo', conTexto, className = '',
}: { variante?: 'ciclo' | 'segmentado'; conTexto?: boolean; className?: string }) {
  const { preferencia, elegir } = useTema()
  // Región viva hermana del botón (un role=status dentro de un botón con aria-label no se anuncia de forma fiable).
  // Vacía al montar: solo habla tras una acción de la persona.
  const [anuncio, setAnuncio] = useState('')

  if (variante === 'segmentado') {
    return (
      <><div className={`pc-tema-seg ${className}`.trim()} role="group" aria-label="Apariencia">
        {OPCIONES_TEMA.map(({ valor, texto }) => {
          const Icono = ICONO[valor]
          return (
            <button key={valor} type="button" className="pc-tema-seg__op" aria-pressed={preferencia === valor} onClick={() => { elegir(valor); setAnuncio(`Apariencia ${texto.toLowerCase()}`) }}>
              <Icono size={18} aria-hidden="true" />{texto}
            </button>
          )
        })}
      </div>
      <span className="pc-sr" role="status">{anuncio}</span></>
    )
  }

  const Icono = ICONO[preferencia]
  const sig = SIGUIENTE[preferencia]
  const etiqueta = `Apariencia: ${NOMBRE[preferencia]}. Cambiar a ${NOMBRE[sig].toLowerCase()}`
  return (
    <>
    <button
      type="button"
      className={`pc-boton-tema${conTexto ? ' pc-boton-tema--texto' : ''} ${className}`.trim()}
      onClick={() => { elegir(sig); setAnuncio(`Apariencia ${NOMBRE[sig].toLowerCase()}`) }}
      aria-label={etiqueta}
      title={etiqueta}
    >
      <Icono size={conTexto ? 18 : 20} aria-hidden="true" />
      {conTexto && <span>Apariencia: {NOMBRE[preferencia]}</span>}
    </button>
    <span className="pc-sr" role="status">{anuncio}</span>
    </>
  )
}
