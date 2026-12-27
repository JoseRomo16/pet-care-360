import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import './index.css'
import './styles/app.css'
import './styles/kit.css'
import './styles/cliente.css'
import './styles/operacion.css'
import './styles/personal.css'
import './styles/acceso.css'
import './styles/pagos.css'
import './styles/tema.css'
import './styles/a11y.css'
import './styles/movil.css'
import App from './App'
import { AuthProvider } from './lib/auth'
import { TemaProvider } from './lib/tema-provider'
import { AvisoProvider } from './components/ui'
import { ApiError } from './lib/api'
import { ErrorBoundary } from './components/ErrorBoundary'
import { EstadoPwa } from './components/EstadoPwa'
import { iniciarPwa } from './lib/pwa'
import { iniciarTeclado } from './lib/teclado'

iniciarPwa()
iniciarTeclado()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Los 4xx son definitivos (permiso, no encontrado): reintentar solo fallos de red o 5xx.
      retry: (n, err) => n < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
     <TemaProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <AvisoProvider>
              <App />
              <EstadoPwa />
            </AvisoProvider>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
     </TemaProvider>
    </ErrorBoundary>
  </StrictMode>,
)
