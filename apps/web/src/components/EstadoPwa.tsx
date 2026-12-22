import { useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { aplicarActualizacion, usePwa } from '../lib/pwa'

/**
 * Avisos de la PWA, fijos sobre la barra inferior:
 * - Sin conexión: informativo (la app carga desde el shell guardado; los datos siempre vienen de la red).
 * - Versión nueva: el usuario elige cuándo recargar, así nunca se pierde un formulario a medias.
 */
export function EstadoPwa() {
  const { enLinea, actualizacionLista } = usePwa()
  const [pospuesta, setPospuesta] = useState(false)
  const mostrarActualizacion = actualizacionLista && !pospuesta
  if (enLinea && !mostrarActualizacion) return null
  return (
    <div className="pc-pwa-barra">
      {!enLinea && (
        <div className="pc-pwa-aviso" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>Sin conexión. Verás tus datos cuando vuelva internet.</span>
        </div>
      )}
      {mostrarActualizacion && (
        <div className="pc-pwa-aviso" role="status">
          <RefreshCw size={18} aria-hidden="true" />
          <span>Nueva versión disponible. Termina lo que estás haciendo y actualiza.</span>
          <button type="button" className="pc-pwa-aviso__btn" onClick={aplicarActualizacion}>Actualizar</button>
          <button type="button" className="pc-pwa-aviso__btn pc-pwa-aviso__btn--suave" onClick={() => setPospuesta(true)}>Más tarde</button>
        </div>
      )}
    </div>
  )
}
