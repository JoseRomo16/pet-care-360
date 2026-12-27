import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { FocoRuta } from './components/FocoRuta'
import { useAuth } from './lib/auth-context'
import Acceso from './pages/auth/Acceso'
import Registro from './pages/auth/Registro'
import RegistroGoogle from './pages/auth/RegistroGoogle'
import Activar from './pages/auth/Activacion'
import { Recuperar, Restablecer } from './pages/auth/Recuperar'
import { Raiz } from './areas/comun'

// Cada área va en su propio chunk: quien entra como cliente no descarga el código de administración,
// y la portada y las pantallas de acceso (lo que se abre en frío) no cargan nada de la app con sesión.
// Las pantallas de autenticación van en el chunk principal a propósito: pesan ~10 KB y un chunk aparte
// solo añadiría un viaje de red antes del primer pintado.
const Landing = lazy(() => import('./landing/Landing'))
const Privacidad = lazy(() => import('./pages/legal/Privacidad'))
const Terminos = lazy(() => import('./pages/legal/Terminos'))
const Ayuda = lazy(() => import('./pages/legal/Ayuda'))
const AreaCliente = lazy(() => import('./areas/AreaCliente'))
const AreaPersonal = lazy(() => import('./areas/AreaPersonal'))
const AreaAdmin = lazy(() => import('./areas/AreaAdmin'))
const NoEncontrada = lazy(() => import('./pages/NoEncontrada'))

/** Mientras baja el chunk de una ruta: marco vacío con el color de fondo (sin salto de diseño) y aviso para lectores de pantalla. */
function CargandoRuta() {
  return <div className="pc-ruta-cargando" role="status" aria-label="Cargando pantalla" />
}

/** «/»: con sesión, al inicio del rol; la app instalada va directo al acceso; el resto ve la portada. */
function Portada() {
  const { usuario } = useAuth()
  if (usuario || window.matchMedia('(display-mode: standalone)').matches) return <Raiz />
  return <Landing />
}

export default function App() {
  return (
    <>
      <FocoRuta />
      <Suspense fallback={<CargandoRuta />}>
        <Routes>
          <Route path="/" element={<Portada />} />
          <Route path="/privacidad" element={<Privacidad />} />
          <Route path="/terminos" element={<Terminos />} />
          <Route path="/ayuda" element={<Ayuda />} />
          <Route path="/acceso" element={<Acceso />} />
          <Route path="/registro" element={<Registro />} />
          <Route path="/registro/google" element={<RegistroGoogle />} />
          <Route path="/activar" element={<Activar />} />
          <Route path="/recuperar" element={<Recuperar />} />
          <Route path="/restablecer" element={<Restablecer />} />

          <Route path="/cliente/*" element={<AreaCliente />} />
          <Route path="/personal/*" element={<AreaPersonal />} />
          <Route path="/admin/*" element={<AreaAdmin />} />

          <Route path="*" element={<NoEncontrada />} />
        </Routes>
      </Suspense>
    </>
  )
}
