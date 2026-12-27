import { expect } from '@playwright/test'
import { MAILPIT_URL } from './entorno'

interface Resumen { ID: string; Subject: string; To: { Address: string }[] }
interface Mensaje { ID: string; Subject: string; Text: string; HTML: string }

/** Espera (sondeando Mailpit, sin pausas fijas) un correo para `para` cuyo asunto cumpla `asunto`. */
export async function esperarCorreo(para: string, asunto: RegExp): Promise<Mensaje> {
  let id = ''
  await expect.poll(async () => {
    const r = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`)
    const { messages = [] } = (await r.json()) as { messages?: Resumen[] }
    id = messages.find((m) => asunto.test(m.Subject))?.ID ?? ''
    return id
  }, { message: `no llegó a Mailpit un correo para ${para} con asunto ${asunto}`, timeout: 20_000 }).not.toBe('')
  const r = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`)
  return (await r.json()) as Mensaje
}

/** Primer enlace del correo cuya ruta empiece por `ruta` (p. ej. «/activar»). Devuelve ruta + query, relativa a la web. */
export function enlaceDelCorreo(m: Mensaje, ruta: string): string {
  const texto = `${m.Text}\n${m.HTML}`
  const hallado = texto.match(new RegExp(`https?://[^\\s"'<>)]+?(${ruta}[^\\s"'<>)]*)`))
  if (!hallado) throw new Error(`El correo «${m.Subject}» no trae un enlace a ${ruta}`)
  return hallado[1].replace(/&amp;/g, '&')
}

export const activacionDe = async (correo: string) =>
  enlaceDelCorreo(await esperarCorreo(correo, /Activa tu cuenta/), '/activar')

/** Invitación a un profesional creado por la administración (enlace con `modo=crear`). */
export const invitacionDe = async (correo: string) =>
  enlaceDelCorreo(await esperarCorreo(correo, /Activa tu acceso/), '/activar')
