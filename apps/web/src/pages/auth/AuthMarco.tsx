import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Isotipo } from '../../components/ui'

/**
 * Marco de acceso: tarjeta centrada de 400 px sobre el lienzo en tableta y escritorio,
 * a todo lo ancho en móvil. `compacto` omite la frase de apoyo (formularios largos como el registro).
 */
export function AuthMarco({ titulo, compacto, children }: { titulo: string; compacto?: boolean; children: ReactNode }) {
  useEffect(() => { document.title = `${titulo} · PetCare 360°` }, [titulo])
  return (
    <div className="pc-auth">
      <main className="pc-auth__tarjeta">
        <div className="pc-auth__cabeza">
          <div className="pc-auth__marca"><Isotipo size={28} />PETCARE 360°</div>
          <h1 className="pc-auth__titulo">{titulo}</h1>
          {!compacto && <p className="pc-auth__sub">El cuidado de tu mascota llega a tu puerta.</p>}
        </div>
        {children}
      </main>
    </div>
  )
}
