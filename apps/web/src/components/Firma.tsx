import { useId, useRef, useState, type ChangeEvent } from 'react'
import { AlertCircle, Trash2 } from 'lucide-react'
import { ApiError, erroresPorCampo, mensajeDeError } from '../lib/api'
import { useGuardarFirma, useMiFirma, type MiFirma } from '../lib/formulas'
import { Confirmar } from './kit'
import { Boton, Consulta, Seccion } from './ui'
import { useAviso } from './aviso-context'
import '../styles/formulas.css'

// Firma del veterinario: la imagen que se imprime en sus fórmulas (Mi perfil, solo Personal).

const MAX_BYTES = 200 * 1024

const aDataUrl = (archivo: File) => new Promise<string>((ok, mal) => {
  const lector = new FileReader()
  lector.onload = () => ok(lector.result as string)
  lector.onerror = () => mal(lector.error)
  lector.readAsDataURL(archivo)
})

function AjusteFirma({ firma }: { firma: MiFirma }) {
  const guardar = useGuardarFirma()
  const quitar = useGuardarFirma()
  const avisar = useAviso()
  const entrada = useRef<HTMLInputElement>(null)
  const id = useId()
  const [aviso, setAviso] = useState<string>()
  const [quitando, setQuitando] = useState(false)
  const error = aviso ?? (guardar.error ? erroresPorCampo(guardar.error).imagen ?? mensajeDeError(guardar.error) : undefined)
  const cerrar = () => { setQuitando(false); quitar.reset() }

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (!archivo || guardar.isPending) return
    setAviso(undefined)
    guardar.reset()
    if (!['image/png', 'image/jpeg'].includes(archivo.type)) return setAviso('Elige una imagen PNG o JPG.')
    if (archivo.size > MAX_BYTES) return setAviso('La imagen pesa demasiado: máximo 200 KB. Recórtala o redúcela y vuelve a elegirla.')
    try {
      guardar.mutate(await aDataUrl(archivo), { onSuccess: () => avisar('Firma guardada') })
    } catch {
      setAviso('No pudimos abrir esta imagen. Prueba con otra.')
    }
  }

  return (
    <div className="pc-card pc-firma">
      <p className="pc-perfil__detalle" id={`${id}-ayuda`}>
        Se imprime en tus fórmulas junto a tu nombre y tu tarjeta profesional. PNG o JPG de hasta 200 KB. Cambiarla no altera las fórmulas ya emitidas.
      </p>
      {firma.imagen && <img className="pc-firma__vista" src={firma.imagen} alt="Tu firma guardada" />}
      <div className="pc-campo">
        <label className="pc-campo__label" htmlFor={id}>Imagen de tu firma</label>
        <input ref={entrada} id={id} type="file" accept="image/png,image/jpeg" className="pc-firma__archivo"
          aria-describedby={[error && `${id}-error`, `${id}-ayuda`].filter(Boolean).join(' ')} aria-invalid={!!error || undefined}
          aria-busy={guardar.isPending || undefined} onChange={(e) => void elegir(e)} />
        {guardar.isPending && <p className="pc-campo__ayuda" role="status">Guardando la imagen…</p>}
        {error && (
          <p className="pc-campo__error" id={`${id}-error`} role="alert"><AlertCircle size={16} aria-hidden="true" />{error}</p>
        )}
      </div>
      {firma.tiene_firma && (
        <Boton variante="peligro" icono={Trash2} className="pc-alinear-inicio" onClick={() => setQuitando(true)}>Quitar firma</Boton>
      )}
      <Confirmar abierto={quitando} onCerrar={cerrar} titulo="¿Quitar tu firma?"
        texto="No podrás emitir fórmulas hasta que subas otra. Las ya emitidas no cambian."
        etiquetaConfirmar="Quitar firma" etiquetaCancelar="Conservar" cargando={quitar.isPending} error={quitar.error}
        onConfirmar={() => quitar.mutate(null, {
          onSuccess: () => {
            cerrar()
            avisar('Firma eliminada')
            // El botón «Quitar firma» desaparece: el foco pasa al campo de la imagen.
            requestAnimationFrame(() => entrada.current?.focus())
          },
        })} />
    </div>
  )
}

/** La sección completa se oculta a quien no es veterinario (la API responde 403). */
export function Firma() {
  const q = useMiFirma()
  if (q.isPending || (q.error instanceof ApiError && q.error.status === 403)) return null
  return (
    <Seccion titulo="Tu firma">
      <Consulta q={q}>{(firma) => <AjusteFirma firma={firma} />}</Consulta>
    </Seccion>
  )
}
