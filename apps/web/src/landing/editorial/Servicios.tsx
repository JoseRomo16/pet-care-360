import { lazy, Suspense, useState } from 'react'
import { Palabras } from '../ui/Movimiento'
import { TarjetaViva } from '../ui/TarjetaViva'
import type { ServicioVista } from '../catalogo'

const DetalleServicio = lazy(() => import('./DetalleServicio'))

export function Servicios({ servicios, onReservar, aviso }: { servicios: ServicioVista[]; onReservar: (nombre: string) => void; aviso: string }) {
  const [abierto, setAbierto] = useState<ServicioVista | null>(null)
  return (
    <section className="e-seccion" id="servicios" aria-labelledby="e-h-servicios">
      <div className="e-ancho">
        <h2 id="e-h-servicios" className="e-titulo"><Palabras texto="Lo que llega a tu casa" /></h2>
        <ul className="e-tarjetas">
          {servicios.map((s, i) => (
            <li key={s.id}>
              <TarjetaViva className={`e-tarjeta e-tarjeta--${i % 4}`}>
                <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(s)}>
                  <span className="e-rotulo">{s.min} min · {s.quien}</span>
                  <span className="e-tarjeta__nombre">{s.nombre}</span>
                  <span className="e-tarjeta__pie"><strong>{s.precio}</strong><span className="e-tarjeta__mas" aria-hidden="true">+</span></span>
                </button>
              </TarjetaViva>
            </li>
          ))}
        </ul>
        <p className="e-nota">Precios en pesos colombianos (COP).</p>
        <p className="e-nota" role="status">{aviso}</p>
      </div>
      {abierto && <Suspense fallback={null}><DetalleServicio servicio={abierto} onCerrar={() => setAbierto(null)} onReservar={onReservar} /></Suspense>}
    </section>
  )
}
