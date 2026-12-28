import { Route, Routes } from 'react-router'
import Agenda, { AtencionCita } from '../pages/personal/Agenda'
import Historial from '../pages/personal/Historial'
import MisSolicitudes from '../pages/ayuda/MisSolicitudes'
import NuevaSolicitud from '../pages/ayuda/NuevaSolicitud'
import Conversacion from '../pages/ayuda/Conversacion'
import Perfil from '../pages/Perfil'
import { Protegida, Raiz } from './comun'

/** Rutas de `/personal/*` en su propio chunk. */
export default function AreaPersonal() {
  return (
    <Routes>
      <Route element={<Protegida rol="Personal" />}>
        <Route index element={<Agenda />} />
        <Route path="citas/:id" element={<AtencionCita />} />
        <Route path="historial" element={<Historial />} />
        <Route path="ayuda" element={<MisSolicitudes />} />
        <Route path="ayuda/nueva" element={<NuevaSolicitud />} />
        <Route path="ayuda/:id" element={<Conversacion />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>
      <Route path="*" element={<Raiz />} />
    </Routes>
  )
}
