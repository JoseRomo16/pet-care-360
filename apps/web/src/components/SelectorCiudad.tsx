import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { buscarCiudad, listaLegible } from '../lib/ciudades'
import { useConfiguracion } from '../lib/configuracion'
import { Selector } from './ui'

/**
 * Ciudad como SELECTOR, nunca texto libre (informe QA P1-4). La lista sale de la API (GET /configuracion): con UNA sola
 * ciudad no se muestra selector y se informa «Atendemos en Pasto»; con varias, se elige. Una cuenta con una ciudad
 * antigua escrita a mano (fuera de la lista) la conserva como opción, para que pueda editar otros datos sin tocarla.
 *
 * Funciona en formularios (`name`, lo lee FormData) y controlado (`valor` + `onCambio`, como en Agendar).
 */
export function SelectorCiudad({ name = 'ciudad', label = 'Ciudad', valor = '', onCambio, error, ayuda }: {
  name?: string; label?: string
  /** Ciudad actual: la guardada en el perfil o la que se va eligiendo. Vacía en el registro. */
  valor?: string
  onCambio?: (ciudad: string) => void
  error?: string; ayuda?: string
}) {
  const { data, isPending, isError } = useConfiguracion()
  const [interno, setInterno] = useState(valor)
  const actual = onCambio ? valor : interno
  const ciudades = data?.ciudades ?? []
  const oficial = buscarCiudad(actual, ciudades)
  // Valor que se envía: el nombre oficial si coincide («pasto » → «Pasto»); si no, lo que ya tenía la cuenta.
  const seleccionada = oficial ?? actual.trim()
  const opciones = oficial || !seleccionada ? ciudades : [...ciudades, seleccionada]

  if (isPending || isError) {
    return (
      <Selector label={label} name={name} disabled aria-busy={isPending} value="" onChange={() => {}} ayuda={isError ? 'No pudimos cargar las ciudades. Recarga la página.' : undefined} error={error}>
        <option value="">{isPending ? 'Cargando ciudades…' : 'No disponible'}</option>
      </Selector>
    )
  }

  // Una sola ciudad y nada antiguo que conservar: no hay nada que elegir, solo se informa.
  if (opciones.length === 1) {
    return (
      <div className="pc-ciudad-unica">
        <input type="hidden" name={name} value={opciones[0]} />
        <p className="pc-ciudad-unica__texto" data-testid="ciudad-unica"><MapPin size={16} aria-hidden="true" /><span>Atendemos en <strong>{opciones[0]}</strong>.</span></p>
        {error && <p className="pc-campo__error" role="alert">{error}</p>}
      </div>
    )
  }

  return (
    <Selector label={label} name={name} value={seleccionada} error={error}
      ayuda={ayuda ?? `Por ahora atendemos en ${listaLegible(ciudades)}.`}
      onChange={(e) => { setInterno(e.target.value); onCambio?.(e.target.value) }}>
      {!seleccionada && <option value="">Elige la ciudad</option>}
      {opciones.map((c) => (
        <option key={c} value={c}>{buscarCiudad(c, ciudades) ? c : `${c} (por ahora sin cobertura)`}</option>
      ))}
    </Selector>
  )
}
