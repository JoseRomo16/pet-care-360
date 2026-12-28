import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Isotipo } from '../../components/ui'
import { EnlacesLegales } from '../../components/EnlacesLegales'
import { LEGAL_COMPLETO, PENDIENTES_LEGIBLES, RESPONSABLE, VERSIONES_LEGALES, esPendiente } from '../../legal/responsable'
import '../../styles/legal.css'

export interface SeccionLegal { id: string; titulo: string; contenido: ReactNode }

/** Dato del responsable; si falta, se resalta para que no pase inadvertido antes de publicar. */
export function Dato({ de }: { de: keyof typeof RESPONSABLE }) {
  const v = RESPONSABLE[de]
  return esPendiente(v) ? <mark className="pc-legal__pendiente">[{v}]</mark> : <strong>{v}</strong>
}

/** Página pública de un documento legal: encabezado, versión, índice y secciones numeradas. */
export function LegalPagina({ titulo, documento, resumen, secciones, otro }: {
  titulo: string; documento?: keyof typeof VERSIONES_LEGALES; resumen: string; secciones: SeccionLegal[]; otro: { to: string; texto: string }
}) {
  const { hash } = useLocation()
  useEffect(() => {
    document.title = `${titulo} · PetCare 360°`
    // Con #sección (enlaces desde otras pantallas) se baja a esa sección; si no, arriba.
    const destino = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    if (destino) destino.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [titulo, hash])

  return (
    <div className="pc-legal">
      <a className="pc-skip" href="#legal-contenido">Saltar al contenido</a>
      <header className="pc-legal__barra">
        <Link to="/" className="pc-legal__marca" aria-label="PetCare 360°, ir al inicio">
          <Isotipo size={24} />PETCARE 360°
        </Link>
        <Link to="/acceso" className="pc-legal__volver"><ArrowLeft size={18} aria-hidden="true" />Ir a la app</Link>
      </header>
      <main className="pc-legal__cuerpo" id="legal-contenido" tabIndex={-1}>
        <h1 className="pc-legal__titulo">{titulo}</h1>
        {documento && <p className="pc-legal__version">Versión {VERSIONES_LEGALES[documento].version} · Vigente desde el {VERSIONES_LEGALES[documento].vigencia}</p>}
        <p className="pc-legal__resumen">{resumen}</p>
        {documento && !LEGAL_COMPLETO && (
          <p className="pc-legal__aviso" role="note" data-testid="legal-pendientes">
            Borrador en revisión: faltan por completar estos datos de la empresa (resaltados abajo): {PENDIENTES_LEGIBLES.join(', ')}.
          </p>
        )}

        <nav className="pc-legal__indice" aria-labelledby="legal-indice">
          <h2 id="legal-indice" className="pc-legal__indice-titulo">Contenido</h2>
          <ol>
            {secciones.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.titulo}</a></li>)}
          </ol>
        </nav>

        <div className="pc-legal__texto">
          {secciones.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`}>
              <h2 id={`${s.id}-t`}>{i + 1}. {s.titulo}</h2>
              {s.contenido}
            </section>
          ))}
        </div>

        <p className="pc-legal__otro"><Link to={otro.to}>{otro.texto}</Link></p>
      </main>
      <footer className="pc-legal__pie">
        <EnlacesLegales />
        <span>© PetCare 360°</span>
      </footer>
    </div>
  )
}
