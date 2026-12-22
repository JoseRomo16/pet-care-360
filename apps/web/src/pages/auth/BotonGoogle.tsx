import { useEffect, useRef, useState } from 'react'
import { config } from '../../lib/config'
import { Alerta } from '../../components/ui'

// Google Identity Services: el botón oficial entrega un ID token que verifica la API.
const SCRIPT = 'https://accounts.google.com/gsi/client'

interface Gis {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void
  renderButton: (el: HTMLElement, o: Record<string, string | number>) => void
}
declare global {
  interface Window { google?: { accounts: { id: Gis } } }
}

let carga: Promise<Gis> | null = null
let alRecibir: (credential: string) => void = () => {}

/** Carga el script una sola vez e inicializa el cliente. */
function cargarGis(clientId: string): Promise<Gis> {
  carga ??= new Promise<Gis>((resolver, rechazar) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = () => {
      const gis = window.google?.accounts.id
      if (!gis) return rechazar(new Error('GIS no disponible'))
      gis.initialize({ client_id: clientId, callback: (r) => alRecibir(r.credential) })
      resolver(gis)
    }
    s.onerror = () => {
      carga = null // permite reintentar al volver a la pantalla
      s.remove()
      rechazar(new Error('No se pudo cargar Google'))
    }
    document.head.appendChild(s)
  })
  return carga
}

export function BotonGoogle({ clientId = config.googleClientId, onCredential }: {
  clientId?: string | null
  onCredential: (credential: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [fallo, setFallo] = useState(false)

  useEffect(() => { alRecibir = onCredential }, [onCredential])

  useEffect(() => {
    if (!clientId) return
    let vivo = true
    cargarGis(clientId).then((gis) => {
      const el = ref.current
      if (!vivo || !el) return
      el.replaceChildren()
      gis.renderButton(el, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill',
        logo_alignment: 'center', locale: 'es', width: Math.min(400, Math.max(200, el.clientWidth)),
      })
    }, () => { if (vivo) setFallo(true) })
    return () => { vivo = false }
  }, [clientId])

  if (!clientId) return null
  if (fallo) return <Alerta tipo="aviso">No se pudo cargar el acceso con Google. Puedes continuar con tu correo.</Alerta>
  return <div className="pc-google__boton" ref={ref} />
}
