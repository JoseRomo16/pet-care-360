import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Isotipo } from '../../components/ui'

/** Portada navy con la promesa del servicio + panel claro con el formulario. */
export function AuthMarco({ titulo, children }: { titulo: string; children: ReactNode }) {
  useEffect(() => { document.title = `${titulo} · PetCare 360°` }, [titulo])
  return (
    <div className="pc-auth">
      <div className="pc-auth__portada">
        <div className="pc-auth__marca"><Isotipo size={32} />PetCare 360°</div>
        <p className="pc-auth__lema" style={{ fontFamily: 'var(--pc-font-heading)', fontWeight: 600, margin: 0 }}>
          El cuidado de tu mascota llega a tu puerta.
        </p>
        <p className="pc-auth__bajada">Consultas, vacunas, baño y paseos a domicilio, con profesionales verificados.</p>
      </div>
      <main className="pc-auth__panel">
        <div className="pc-auth__contenido">
          <h1 style={{ font: 'var(--pc-text-h1)', color: 'var(--pc-navy)' }}>{titulo}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}
