import { useCallback, useEffect, useState } from 'react'
import { ApiError, getHealth } from './lib/api'
import './App.css'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'ok'; servicio: string }
  | { tipo: 'error'; mensaje: string }

// Íconos vectoriales de trazo (DESIGN.md §11.8): el estado nunca se comunica solo con color.
function IconoOk() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />
    </svg>
  )
}
function IconoError() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" />
    </svg>
  )
}

export default function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })

  // Consulta la API y publica el resultado. El estado solo cambia en callbacks de la
  // promesa (nunca de forma síncrona dentro del efecto).
  const consultar = useCallback((signal?: AbortSignal) => {
    getHealth(signal)
      .then((h) => setEstado({ tipo: 'ok', servicio: h.service }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setEstado({ tipo: 'error', mensaje: err instanceof ApiError ? err.message : 'Error inesperado' })
      })
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    consultar(ctrl.signal)
    return () => ctrl.abort()
  }, [consultar])

  const reintentar = () => {
    setEstado({ tipo: 'cargando' })
    consultar()
  }

  return (
    <main className="pc-shell">
      <header className="pc-header">
        <span className="pc-logo" aria-hidden="true" />
        <h1 className="pc-brand">PETCARE 360°</h1>
      </header>

      <section className="pc-card" aria-labelledby="estado-titulo">
        <h2 id="estado-titulo" className="pc-card-title">Estado del servicio</h2>

        <p className="pc-status" role="status" aria-live="polite" aria-busy={estado.tipo === 'cargando'}>
          {estado.tipo === 'cargando' && <span>Verificando conexión con la API…</span>}
          {estado.tipo === 'ok' && (
            <span className="pc-chip pc-chip--success"><IconoOk /> Conectado a {estado.servicio}</span>
          )}
          {estado.tipo === 'error' && (
            <span className="pc-chip pc-chip--danger"><IconoError /> Sin conexión: {estado.mensaje}</span>
          )}
        </p>

        <button
          type="button"
          className="pc-button"
          onClick={reintentar}
          disabled={estado.tipo === 'cargando'}
        >
          Verificar de nuevo
        </button>
      </section>
    </main>
  )
}
