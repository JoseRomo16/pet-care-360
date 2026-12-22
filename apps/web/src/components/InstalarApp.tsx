import { useState } from 'react'
import { Download, Share, SquarePlus, X } from 'lucide-react'
import { Link } from 'react-router'
import { esIOS, estaInstalada, instalar, silenciarSugerencia, sugerenciaSilenciada, usePwa } from '../lib/pwa'
import { Boton, Seccion } from './ui'

/** Perfil › «Instalar la app». Oculto si ya se abre desde el ícono o si el navegador no permite instalar. */
export function InstalarApp() {
  const { puedeInstalar } = usePwa()
  const [resultado, setResultado] = useState<'aceptada' | 'rechazada'>()
  if (estaInstalada()) return null
  const ios = esIOS()
  if (!puedeInstalar && !ios && !resultado) return null

  async function pulsar() {
    const r = await instalar()
    if (r !== 'no-disponible') setResultado(r)
  }

  return (
    <Seccion titulo="Instalar la app">
      <div className="pc-card pc-instalar" id="instalar">
        <p className="pc-perfil__detalle">
          Ábrela desde el ícono de tu pantalla de inicio, a pantalla completa y más rápido. Tus datos personales no se guardan
          en el teléfono para uso sin conexión.
        </p>
        {resultado === 'aceptada' && <p className="pc-perfil__detalle" role="status">Listo: busca «PetCare 360» en tus aplicaciones.</p>}
        {resultado === 'rechazada' && <p className="pc-perfil__detalle" role="status">Sin problema, puedes instalarla cuando quieras.</p>}
        {puedeInstalar && <Boton icono={Download} onClick={() => void pulsar()}>Instalar app</Boton>}
        {!puedeInstalar && ios && (
          <ol className="pc-instalar__pasos">
            <li>Abre esta página en <strong>Safari</strong>.</li>
            <li>Toca <strong>Compartir</strong> <Share size={16} aria-hidden="true" className="pc-instalar__icono" /> en la barra de Safari.</li>
            <li>Elige <strong>Añadir a pantalla de inicio</strong> <SquarePlus size={16} aria-hidden="true" className="pc-instalar__icono" />.</li>
            <li>Confirma con <strong>Añadir</strong>.</li>
          </ol>
        )}
      </div>
    </Seccion>
  )
}

/** Sugerencia discreta (una línea, descartable 30 días) en el inicio del cliente; solo si el navegador ofrece instalar. */
export function SugerenciaInstalar() {
  const { puedeInstalar } = usePwa()
  const [oculta, setOculta] = useState(sugerenciaSilenciada)
  if (!puedeInstalar || oculta || estaInstalada()) return null
  return (
    <div className="pc-sugerencia">
      <Download size={18} aria-hidden="true" />
      <span>Instala la app para abrirla desde tu pantalla de inicio. <Link to="/cliente/perfil#instalar">Cómo</Link></span>
      <button type="button" className="pc-icon-btn" aria-label="Ocultar sugerencia" onClick={() => { silenciarSugerencia(); setOculta(true) }}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
