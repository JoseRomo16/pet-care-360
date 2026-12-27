import { useEffect } from 'react'
import { Compass } from 'lucide-react'
import { BotonEnlace, Isotipo } from '../components/ui'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import '../styles/noencontrada.css'

/** Página 404 para rutas desconocidas: título claro, enlace de regreso según haya sesión y sin indexar. */
export default function NoEncontrada() {
  const { usuario } = useAuth()

  useEffect(() => {
    const titulo = document.title
    document.title = 'Página no encontrada · PetCare 360°'
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    const creada = !meta
    const previo = meta?.content
    if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta) }
    meta.content = 'noindex'
    return () => {
      document.title = titulo
      if (creada) meta?.remove()
      else if (meta && previo !== undefined) meta.content = previo
    }
  }, [])

  return (
    <main className="pc-404" id="contenido">
      <Isotipo size={40} />
      <Compass size={48} aria-hidden="true" className="pc-404__icono" />
      <h1 className="pc-404__titulo">No encontramos esta página</h1>
      <p className="pc-404__texto">El enlace puede estar incompleto o la página ya no existe. Vuelve al inicio y sigue desde ahí.</p>
      {usuario
        ? <BotonEnlace to={inicioDeRol(usuario.rol)}>Ir a mi inicio</BotonEnlace>
        : <BotonEnlace to="/acceso">Ir a iniciar sesión</BotonEnlace>}
      {!usuario && <BotonEnlace to="/" variante="secondary">Ir a la portada</BotonEnlace>}
    </main>
  )
}
