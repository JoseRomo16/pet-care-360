/**
 * DATOS DE CONTACTO Y SITIO DE LA PORTADA — ÚNICO LUGAR PARA COMPLETARLOS.
 *
 * ⚠️ PENDIENTE DE LLENAR POR EL NEGOCIO. Todo lo que quede vacío ('') NO se muestra en la portada
 * (ni se inventa): el pie solo pinta los canales que tengan valor. No pongas datos de prueba.
 *
 * Al definir el dominio real, además de `sitioUrl` reemplaza «https://petcare360.example» en
 * index.html (canonical, og:*, JSON-LD), public/robots.txt y public/sitemap.xml.
 */
interface Contacto {
  sitioUrl: string; correo: string; telefono: string; whatsapp: string; direccion: string
  razonSocial: string; nit: string; redes: Record<string, string>
}

export const CONTACTO: Contacto = {
  /** Dominio público definitivo, sin «/» final. Ej.: 'https://www.tudominio.co' */
  sitioUrl: '',
  /** Correo de atención. Ej.: 'hola@tudominio.co' */
  correo: '',
  /** Teléfono visible, formato libre. Ej.: '+57 300 000 0000' */
  telefono: '',
  /** Solo dígitos con indicativo, para el enlace a WhatsApp. Ej.: '573000000000' */
  whatsapp: '',
  /** Dirección u oficina (si aplica). */
  direccion: '',
  /** Razón social completa y NIT (aparecen en el pie solo si ambos tienen valor). */
  razonSocial: '',
  nit: '',
  /** Redes: URL completa; vacío = no se muestra el enlace. */
  redes: {
    instagram: '',
    facebook: '',
    tiktok: '',
  },
}

export function hayContacto(): boolean {
  const c = CONTACTO
  return Boolean(c.correo || c.telefono || c.whatsapp || c.direccion)
}
