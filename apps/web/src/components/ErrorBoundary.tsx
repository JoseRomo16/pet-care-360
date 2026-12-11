import { Component, type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

/** Último recurso ante un fallo de render: mensaje claro y recarga, nunca pantalla en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <main className="pc-main" style={{ paddingTop: 'var(--pc-space-10)' }}>
        <div className="pc-vacio">
          <div className="pc-vacio__icono"><AlertCircle size={26} aria-hidden="true" /></div>
          <h1 className="pc-vacio__titulo">Algo falló al mostrar esta pantalla</h1>
          <p className="pc-vacio__texto">Tus datos están a salvo. Recarga la aplicación para continuar.</p>
          <button type="button" className="pc-btn pc-btn--primary" onClick={() => window.location.assign('/')}>Recargar</button>
        </div>
      </main>
    )
  }
}
