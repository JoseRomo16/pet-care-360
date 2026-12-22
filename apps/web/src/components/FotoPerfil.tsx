import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { useFoto, useGuardarFoto, useQuitarFoto } from '../lib/perfil'
import { dibujarEncuadre, exportarFoto, LADO_FOTO, type Encuadre } from '../lib/imagen'
import { AvatarUsuario } from './AvatarUsuario'
import { AlertaError, Alerta, Boton, Dialogo } from './ui'
import { useAviso } from './aviso-context'

const CENTRADO: Encuadre = { zoom: 1, x: 0.5, y: 0.5 }
const MAX_ORIGEN = 15 * 1024 * 1024
const limitar = (n: number) => Math.min(1, Math.max(0, n))

function Recorte({ img, onCancelar, onListo }: { img: ImageBitmap; onCancelar: () => void; onListo: () => void }) {
  const [enc, setEnc] = useState(CENTRADO)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const arrastre = useRef<{ px: number; py: number } | null>(null)
  const guardar = useGuardarFoto()
  const [fallo, setFallo] = useState(false)

  useEffect(() => { if (lienzo.current) dibujarEncuadre(lienzo.current, img, enc) }, [img, enc])

  function mover(e: PointerEvent<HTMLCanvasElement>) {
    const a = arrastre.current
    if (!a) return
    const dx = e.clientX - a.px
    const dy = e.clientY - a.py
    arrastre.current = { px: e.clientX, py: e.clientY }
    const lado = Math.min(img.width, img.height) / enc.zoom
    const escala = lado / e.currentTarget.clientWidth // píxeles de origen por píxel en pantalla
    setEnc((p) => ({
      ...p,
      x: img.width > lado ? limitar(p.x - (dx * escala) / (img.width - lado)) : p.x,
      y: img.height > lado ? limitar(p.y - (dy * escala) / (img.height - lado)) : p.y,
    }))
  }

  async function confirmar() {
    setFallo(false)
    try {
      guardar.mutate(await exportarFoto(lienzo.current!), { onSuccess: onListo })
    } catch { setFallo(true) }
  }

  const control = (etiqueta: string, clave: keyof Encuadre, min: number, max: number) => (
    <label className="pc-recorte__control">
      <span>{etiqueta}</span>
      <input type="range" min={min} max={max} step={0.01} value={enc[clave]}
        onChange={(e) => { const v = Number(e.target.value); setEnc((p) => ({ ...p, [clave]: v })) }} />
    </label>
  )

  return (
    <div className="pc-recorte">
      <canvas ref={lienzo} className="pc-recorte__lienzo" width={LADO_FOTO} height={LADO_FOTO}
        role="img" aria-label="Vista previa de tu foto"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { px: e.clientX, py: e.clientY } }}
        onPointerMove={mover}
        onPointerUp={() => { arrastre.current = null }}
        onPointerCancel={() => { arrastre.current = null }} />
      <p className="pc-campo__ayuda">Arrastra la imagen para encuadrarla o usa los controles.</p>
      {control('Acercar', 'zoom', 1, 4)}
      {control('Mover a los lados', 'x', 0, 1)}
      {control('Mover arriba o abajo', 'y', 0, 1)}
      <AlertaError error={guardar.error} titulo="No se pudo guardar la foto" />
      {fallo && <Alerta tipo="aviso">No pudimos procesar esta imagen. Prueba con otra.</Alerta>}
      <div className="pc-acciones">
        <Boton cargando={guardar.isPending} onClick={() => void confirmar()}>Guardar foto</Boton>
        <Boton variante="secondary" onClick={onCancelar}>Cancelar</Boton>
      </div>
    </div>
  )
}

/** Foto de perfil con las acciones de subir, reemplazar y quitar. */
export function FotoPerfil() {
  const foto = useFoto()
  const quitar = useQuitarFoto()
  const avisar = useAviso()
  const entrada = useRef<HTMLInputElement>(null)
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const [error, setError] = useState<string>()

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (!archivo) return
    setError(undefined)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > MAX_ORIGEN) {
      setError('Elige una imagen JPG, PNG o WebP de máximo 15 MB.')
      return
    }
    try {
      setImg(await createImageBitmap(archivo, { imageOrientation: 'from-image' }))
    } catch {
      setError('No pudimos abrir esta imagen. Prueba con otra.')
    }
  }

  const tiene = !!foto.data?.foto
  return (
    <div className="pc-foto">
      <AvatarUsuario tamano="xl" />
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" className="pc-sr" tabIndex={-1}
        aria-hidden="true" onChange={(e) => void elegir(e)} />
      <div className="pc-foto__acciones">
        <Boton variante="secondary" pequeno icono={Camera} onClick={() => entrada.current?.click()}>
          {tiene ? 'Cambiar foto' : 'Subir foto'}
        </Boton>
        {tiene && (
          <Boton variante="ghost" pequeno icono={Trash2} cargando={quitar.isPending}
            onClick={() => quitar.mutate(undefined, { onSuccess: () => avisar('Foto eliminada') })}>
            Quitar
          </Boton>
        )}
      </div>
      {error && <p className="pc-campo__error" role="alert">{error}</p>}
      <AlertaError error={quitar.error} titulo="No se pudo quitar la foto" />
      <Dialogo abierto={!!img} onCerrar={() => setImg(null)} titulo="Ajusta tu foto">
        {img && <Recorte img={img} onCancelar={() => setImg(null)} onListo={() => { setImg(null); avisar('Foto actualizada') }} />}
      </Dialogo>
    </div>
  )
}
