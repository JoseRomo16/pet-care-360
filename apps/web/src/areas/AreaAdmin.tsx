import { Route, Routes } from 'react-router'
import Panel, { CitasAdmin, DetalleCitaAdmin } from '../pages/admin/Panel'
import NuevaCita from '../pages/admin/NuevaCita'
import Devoluciones from '../pages/admin/Devoluciones'
import Finanzas from '../pages/admin/finanzas/Finanzas'
import Catalogo from '../pages/admin/Catalogo'
import Calificaciones from '../pages/admin/Calificaciones'
import PersonalAdmin from '../pages/admin/PersonalAdmin'
import BandejaAyuda from '../pages/admin/BandejaAyuda'
import Clientes from '../pages/admin/Clientes'
import ClienteDetalle from '../pages/admin/ClienteDetalle'
import Conversacion from '../pages/ayuda/Conversacion'
import Perfil from '../pages/Perfil'
import { Protegida, Raiz } from './comun'

/** Rutas de `/admin/*` en su propio chunk. */
export default function AreaAdmin() {
  return (
    <Routes>
      <Route element={<Protegida rol="Administrador" />}>
        <Route index element={<Panel />} />
        <Route path="citas" element={<CitasAdmin />} />
        <Route path="citas/nueva" element={<NuevaCita />} />
        <Route path="citas/:id" element={<DetalleCitaAdmin />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="clientes/:id" element={<ClienteDetalle />} />
        <Route path="catalogo" element={<Catalogo />} />
        <Route path="finanzas" element={<Finanzas />} />
        <Route path="devoluciones" element={<Devoluciones />} />
        <Route path="personal" element={<PersonalAdmin />} />
        <Route path="ayuda" element={<BandejaAyuda />} />
        <Route path="ayuda/:id" element={<Conversacion admin />} />
        <Route path="personal/calificaciones" element={<Calificaciones />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>
      <Route path="*" element={<Raiz />} />
    </Routes>
  )
}
