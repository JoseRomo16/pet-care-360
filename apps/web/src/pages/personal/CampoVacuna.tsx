import { useEffect } from 'react'
import { useHistorialMascota } from '../../lib/queries'
import { MAX_OTRA_VACUNA, OTRA_VACUNA, opcionesDeVacuna } from '../../lib/vacunas'
import type { Especie } from '../../lib/types'
import { Campo, Cargando, Selector } from '../../components/ui'

/**
 * «Vacuna» al registrar una vacunación (QA P2-9): se elige de una lista —primero las que la mascota ya tiene— en vez de escribirla.
 * Así una nueva aplicación cuenta como la misma vacuna y la anterior deja de figurar «Vencida». «Otra» permite escribir el nombre.
 * Es un componente controlado por el formulario: `valor` es la opción elegida y `otra` el nombre escrito.
 */
export function CampoVacuna({ idMascota, nombreMascota, especie, valor, otra, onValor, onOtra, error }: {
  idMascota: number; nombreMascota: string; especie: Especie
  valor: string | undefined; otra: string; onValor: (v: string) => void; onOtra: (v: string) => void; error?: string
}) {
  const historial = useHistorialMascota(idMascota)
  const aplicadas = historial.data?.vacunas ?? []
  const { ya, otras } = opcionesDeVacuna(especie, aplicadas.map((v) => v.nombre))
  const listo = !historial.isPending
  // Sin elegir nada todavía, se propone la más urgente (el historial ya trae lo vencido primero); si no hay, queda por elegir.
  useEffect(() => { if (listo && valor === undefined) onValor(ya[0] ?? '') }, [listo, valor, ya, onValor])
  if (!listo) return <Cargando filas={1} etiqueta="Cargando las vacunas de la mascota" />
  const actual = valor ?? ''
  return (
    <>
      <Selector label="Vacuna" value={actual} error={error}
        ayuda={ya.length ? `Primero, las que ${nombreMascota} ya tiene registradas.` : undefined}
        onChange={(e) => onValor(e.target.value)}>
        <option value="" disabled>Elige la vacuna</option>
        {ya.length > 0 && <optgroup label={`Ya aplicadas a ${nombreMascota}`}>{ya.map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
        {otras.length > 0 && <optgroup label="Otras vacunas">{otras.map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
        <option value={OTRA_VACUNA}>Otra (escribir el nombre)</option>
      </Selector>
      {actual === OTRA_VACUNA && (
        <Campo label="Nombre de la vacuna" value={otra} maxLength={MAX_OTRA_VACUNA} onChange={(e) => onOtra(e.target.value)}
          ayuda="Ej.: Bordetella. Si no empieza por «Vacuna», se la ponemos." />
      )}
    </>
  )
}
