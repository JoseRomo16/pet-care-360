import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { inicioDeRol, useAuth } from './lib/auth-context'
import Acceso from './pages/auth/Acceso'
import Registro from './pages/auth/Registro'
import { Recuperar, Restablecer } from './pages/auth/Recuperar'
import Activar from './pages/auth/Activacion'
import RegistroGoogle from './pages/auth/RegistroGoogle'
import Inicio from './pages/cliente/Inicio'
import { DetalleMascota, EditarMascota, ListaMascotas, NuevaMascota } from './pages/cliente/Mascotas'
import { DetalleCitaCliente, ListaCitas } from './pages/cliente/Citas'
import Agendar from './pages/cliente/Agendar'
import { DetallePlan, ListaPlanes } from './pages/cliente/Planes'
import Perfil from './pages/Perfil'
import Agenda, { AtencionCita } from './pages/personal/Agenda'
import Panel, { CitasAdmin, DetalleCitaAdmin } from './pages/admin/Panel'
import Catalogo from './pages/admin/Catalogo'
import PersonalAdmin from './pages/admin/PersonalAdmin'

// La portada pública va en su propio chunk: quien ya tiene sesión nunca la descarga.
const Landing = lazy(() => import('./landing/Landing'))

/** «/»: con sesión, al inicio del rol; la app instalada va directo al acceso; el resto ve la portada. */
function Portada() {
  const { usuario } = useAuth()
  if (usuario || window.matchMedia('(display-mode: standalone)').matches) return <Raiz />
  return <Suspense fallback={null}><Landing /></Suspense>
}

function Raiz() {
  const { usuario } = useAuth()
  return <Navigate to={usuario ? inicioDeRol(usuario.rol) : '/acceso'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Portada />} />
      <Route path="/acceso" element={<Acceso />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/registro/google" element={<RegistroGoogle />} />
      <Route path="/activar" element={<Activar />} />
      <Route path="/recuperar" element={<Recuperar />} />
      <Route path="/restablecer" element={<Restablecer />} />

      <Route path="/cliente" element={<Layout rol="Cliente" />}>
        <Route index element={<Inicio />} />
        <Route path="mascotas" element={<ListaMascotas />} />
        <Route path="mascotas/nueva" element={<NuevaMascota />} />
        <Route path="mascotas/:id" element={<DetalleMascota />} />
        <Route path="mascotas/:id/editar" element={<EditarMascota />} />
        <Route path="citas" element={<ListaCitas />} />
        <Route path="citas/:id" element={<DetalleCitaCliente />} />
        <Route path="agendar" element={<Agendar />} />
        <Route path="planes" element={<ListaPlanes />} />
        <Route path="planes/:id" element={<DetallePlan />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>

      <Route path="/personal" element={<Layout rol="Personal" />}>
        <Route index element={<Agenda />} />
        <Route path="citas/:id" element={<AtencionCita />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>

      <Route path="/admin" element={<Layout rol="Administrador" />}>
        <Route index element={<Panel />} />
        <Route path="citas" element={<CitasAdmin />} />
        <Route path="citas/:id" element={<DetalleCitaAdmin />} />
        <Route path="catalogo" element={<Catalogo />} />
        <Route path="personal" element={<PersonalAdmin />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>

      <Route path="*" element={<Raiz />} />
    </Routes>
  )
}
