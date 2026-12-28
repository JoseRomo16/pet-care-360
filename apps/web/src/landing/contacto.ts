/**
 * DATOS DE CONTACTO Y SITIO DE LA PORTADA — ÚNICO LUGAR PARA COMPLETARLOS.
 *
 * Todo lo que quede vacío ('') NO se muestra (ni en la portada ni en /ayuda ni en el detalle de la cita): solo se pintan los
 * canales que tengan valor. No pongas datos de prueba ni inventes teléfonos.
 *
 * `sitioUrl` es la ÚNICA fuente de la dirección pública: vite.config.ts la usa al compilar para escribir el canonical, og:*
 * y el JSON-LD de index.html, y robots.txt y sitemap.xml (en esos archivos va el marcador __SITIO_URL__). Al cambiar de
 * dominio basta con cambiarla aquí. Este archivo no importa nada: lo lee también la configuración de Vite.
 */
interface Contacto {
  sitioUrl: string; correo: string; telefono: string; whatsapp: string; direccion: string
  razonSocial: string; nit: string; redes: Record<string, string>
}

export const CONTACTO: Contacto = {
  /** Dirección pública de la web, sin «/» final. Cuando haya dominio propio, cámbiala aquí. */
  sitioUrl: 'https://petcare-web-765h.onrender.com',
  /** Correo de soporte y atención (el mismo del responsable de datos en legal/responsable.ts). */
  correo: 'petcare360.soporte@gmail.com',
  /** Teléfono visible, formato libre. Ej.: '+57 300 000 0000'. Pendiente: el negocio aún no define un número. */
  telefono: '',
  /** Solo dígitos con indicativo, para el enlace a WhatsApp. Ej.: '573000000000'. Pendiente, igual que el teléfono. */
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
