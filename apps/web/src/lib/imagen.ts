// Recorte y reducción de la foto de perfil en el navegador (la API recibe máximo 60 KB).
export const LADO_FOTO = 256
const MAX_BYTES = 60 * 1024

/** Encuadre: acercamiento (≥1) y posición del recorte de 0 a 1 en cada eje. */
export interface Encuadre { zoom: number; x: number; y: number }

export function dibujarEncuadre(canvas: HTMLCanvasElement, img: ImageBitmap, { zoom, x, y }: Encuadre) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const lado = Math.min(img.width, img.height) / zoom
  ctx.fillStyle = '#fff' // las transparencias no deben quedar negras en JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (img.width - lado) * x, (img.height - lado) * y, lado, lado, 0, 0, canvas.width, canvas.height)
}

const aBlob = (c: HTMLCanvasElement, tipo: string, calidad: number) =>
  new Promise<Blob | null>((ok) => c.toBlob(ok, tipo, calidad))

/** El lienzo como base64 WebP (o JPEG si el navegador no sabe codificar WebP). */
export async function exportarFoto(canvas: HTMLCanvasElement): Promise<string> {
  for (const calidad of [0.85, 0.7, 0.55, 0.4]) {
    let blob = await aBlob(canvas, 'image/webp', calidad)
    if (blob?.type !== 'image/webp') blob = await aBlob(canvas, 'image/jpeg', calidad)
    if (blob && blob.size <= MAX_BYTES) {
      const url = await new Promise<string>((ok, mal) => {
        const lector = new FileReader()
        lector.onload = () => ok(lector.result as string)
        lector.onerror = () => mal(lector.error)
        lector.readAsDataURL(blob)
      })
      return url.slice(url.indexOf(',') + 1)
    }
  }
  throw new Error('No se pudo reducir la imagen')
}
