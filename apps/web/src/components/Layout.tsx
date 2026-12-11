import { NavLink, Navigate, Outlet, useLocation } from 'react-router'
import {
  CalendarDays, ClipboardList, Home, LayoutDashboard, LogOut, PawPrint, Tags, UserRound, Users, type LucideIcon,
} from 'lucide-react'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import type { Rol } from '../lib/types'
import { nombreCorto } from '../lib/format'
import { Isotipo } from './ui'

interface ItemNav { to: string; texto: string; icono: LucideIcon; exacto?: boolean; /** Otras rutas que también marcan el destino como actual. */ incluye?: string }

// ≤ 5 destinos por rol (barra inferior móvil); el resto se alcanza desde el contenido.
const NAV: Record<Rol, ItemNav[]> = {
  Cliente: [
    { to: '/cliente', texto: 'Inicio', icono: Home, exacto: true },
    { to: '/cliente/mascotas', texto: 'Mascotas', icono: PawPrint },
    { to: '/cliente/citas', texto: 'Citas', icono: CalendarDays },
    { to: '/cliente/planes', texto: 'Planes', icono: Tags },
    { to: '/cliente/perfil', texto: 'Perfil', icono: UserRound },
  ],
  Personal: [
    { to: '/personal', texto: 'Agenda', icono: CalendarDays, exacto: true, incluye: '/personal/citas' },
    { to: '/personal/perfil', texto: 'Perfil', icono: UserRound },
  ],
  Administrador: [
    { to: '/admin', texto: 'Panel', icono: LayoutDashboard, exacto: true },
    { to: '/admin/citas', texto: 'Citas', icono: ClipboardList },
    { to: '/admin/catalogo', texto: 'Catálogo', icono: Tags },
    { to: '/admin/personal', texto: 'Personal', icono: Users },
    { to: '/admin/perfil', texto: 'Perfil', icono: UserRound },
  ],
}

const NOMBRE_ROL: Record<Rol, string> = { Cliente: 'Cliente', Personal: 'Equipo de atención', Administrador: 'Administración' }

/** Protege un grupo de rutas por rol y pinta la estructura (barra superior + navegación). */
export function Layout({ rol }: { rol: Rol }) {
  const { usuario, cerrarSesion } = useAuth()
  const ubicacion = useLocation()
  if (!usuario) return <Navigate to="/acceso" replace state={{ desde: ubicacion.pathname }} />
  if (usuario.rol !== rol) return <Navigate to={inicioDeRol(usuario.rol)} replace />

  return (
    <div className="pc-app" data-rol={rol}>
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <header className="pc-topbar">
        <NavLink to={inicioDeRol(rol)} end className="pc-topbar__marca" aria-label="PetCare 360°, ir al inicio">
          <span className="pc-topbar__isotipo"><Isotipo size={26} /></span>PetCare 360°
        </NavLink>
        <div className="pc-topbar__rol">
          <div><strong>{nombreCorto(usuario.nombres)}</strong></div>
          <div>{NOMBRE_ROL[rol]}</div>
        </div>
        <button type="button" className="pc-icon-btn" onClick={cerrarSesion} aria-label="Cerrar sesión" title="Cerrar sesión">
          <LogOut size={20} aria-hidden="true" />
        </button>
      </header>
      <nav className="pc-nav" aria-label="Principal">
        <div className="pc-nav__grupo">
          {NAV[rol].map(({ to, texto, icono: Icono, exacto, incluye }) => (
            <NavLink key={to} to={to} end={exacto && !(incluye && ubicacion.pathname.startsWith(incluye))} className="pc-nav__item">
              <Icono size={22} aria-hidden="true" />{texto}
            </NavLink>
          ))}
        </div>
      </nav>
      <main className="pc-main" id="contenido" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  )
}
