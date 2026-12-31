import { Route, Routes } from 'react-router'
import Inicio from '../pages/cliente/Inicio'
import { DetalleMascota } from '../pages/cliente/FichaMascota'
import { EditarMascota, ListaMascotas, NuevaMascota } from '../pages/cliente/Mascotas'
import { DetalleCitaCliente, ListaCitas } from '../pages/cliente/Citas'
import Agendar from '../pages/cliente/Agendar'
import { DetallePlan, ListaPlanes } from '../pages/cliente/Planes'
import { ResultadoPago } from '../pages/cliente/Pagos'
import MisSolicitudes from '../pages/ayuda/MisSolicitudes'
import NuevaSolicitud from '../pages/ayuda/NuevaSolicitud'
import Conversacion from '../pages/ayuda/Conversacion'
import Perfil from '../pages/Perfil'
import { Protegida, Raiz } from './comun'

/** Rutas de `/cliente/*` en su propio chunk: quien entra como personal o administrador nunca las descarga. */
export default function AreaCliente() {
  return (
    <Routes>
      <Route element={<Protegida rol="Cliente" />}>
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
        <Route path="pagos/:referencia" element={<ResultadoPago />} />
        <Route path="ayuda" element={<MisSolicitudes />} />
        <Route path="ayuda/nueva" element={<NuevaSolicitud />} />
        <Route path="ayuda/:id" element={<Conversacion />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>
      <Route path="*" element={<Raiz />} />
    </Routes>
  )
}
