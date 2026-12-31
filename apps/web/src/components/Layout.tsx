import { NavLink, Navigate, Outlet, useLocation } from 'react-router'
import {
  CalendarDays, ClipboardList, History, Home, LayoutDashboard, LifeBuoy, LogOut, PawPrint, Tags, Undo2, UserRound, Users, UsersRound, Wallet, type LucideIcon,
} from 'lucide-react'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import { useResumenAyuda, type ResumenPersona } from '../lib/ayuda'
import type { Rol } from '../lib/types'
import { nombreCorto } from '../lib/format'
import { Isotipo } from './ui'
import { AvatarUsuario } from './AvatarUsuario'
import { BotonTema } from './BotonTema'
import { MenuCuenta } from './MenuCuenta'

interface ItemNav { to: string; texto: string; icono: LucideIcon; exacto?: boolean; /** No va en la barra inferior móvil (llega por el menú de cuenta): con 6 destinos las etiquetas no caben. */ soloEscritorio?: boolean; /** Otras rutas que también marcan el destino como actual. */ incluye?: string; /** Lleva el punto de «respuestas nuevas» de Necesito ayuda. */ ayuda?: boolean }

// ≤ 5 destinos por rol (barra inferior móvil); el resto se alcanza desde el contenido.
const NAV: Record<Rol, ItemNav[]> = {
  Cliente: [
    { to: '/cliente', texto: 'Inicio', icono: Home, exacto: true },
    { to: '/cliente/mascotas', texto: 'Mascotas', icono: PawPrint },
    { to: '/cliente/citas', texto: 'Citas', icono: CalendarDays },
    { to: '/cliente/planes', texto: 'Planes', icono: Tags },
    { to: '/cliente/perfil', texto: 'Perfil', icono: UserRound },
    // En móvil se llega desde el menú de cuenta («Mis solicitudes»); en escritorio, desde la barra lateral.
    { to: '/cliente/ayuda', texto: 'Ayuda', icono: LifeBuoy, soloEscritorio: true, ayuda: true },
  ],
  Personal: [
    { to: '/personal', texto: 'Agenda', icono: CalendarDays, exacto: true, incluye: '/personal/citas' },
    { to: '/personal/historial', texto: 'Historial', icono: History },
    { to: '/personal/perfil', texto: 'Perfil', icono: UserRound },
    { to: '/personal/ayuda', texto: 'Ayuda', icono: LifeBuoy, soloEscritorio: true, ayuda: true },
  ],
  Administrador: [
    { to: '/admin', texto: 'Panel', icono: LayoutDashboard, exacto: true },
    { to: '/admin/citas', texto: 'Citas', icono: ClipboardList },
    // En móvil se llega desde el menú de cuenta y desde el Panel, igual que a Devoluciones y a Ayuda: con 6 destinos las etiquetas no caben.
    { to: '/admin/clientes', texto: 'Clientes', icono: UsersRound, soloEscritorio: true },
    { to: '/admin/finanzas', texto: 'Finanzas', icono: Wallet },
    { to: '/admin/catalogo', texto: 'Catálogo', icono: Tags },
    // En móvil se llega desde el Panel («Devoluciones por resolver») y desde Finanzas: con 6 destinos las etiquetas no caben.
    { to: '/admin/devoluciones', texto: 'Devoluciones', icono: Undo2, soloEscritorio: true },
    // Idem: en móvil se llega desde el Panel («Solicitudes de ayuda por atender») y desde el menú de cuenta.
    { to: '/admin/ayuda', texto: 'Ayuda', icono: LifeBuoy, soloEscritorio: true },
    { to: '/admin/personal', texto: 'Personal', icono: Users },
    { to: '/admin/perfil', texto: 'Perfil', icono: UserRound, soloEscritorio: true },
  ],
}

const NOMBRE_ROL: Record<Rol, string> = { Cliente: 'Cliente', Personal: 'Equipo de atención', Administrador: 'Administración' }

/**
 * Protege un grupo de rutas por rol y pinta la estructura.
 * Móvil (< 1024): barra superior (marca + salir) + pestañas fijas abajo. Escritorio: barra lateral de 240 px.
 * Ambas comparten la misma lista de destinos (un único <nav>).
 */
export function Layout({ rol }: { rol: Rol }) {
  const { usuario, cerrarSesion } = useAuth()
  const ubicacion = useLocation()
  // Respuestas nuevas a las solicitudes de ayuda de quien está dentro (el administrador tiene su bandeja y su tarjeta en el Panel).
  const resumenAyuda = useResumenAyuda<ResumenPersona>({ activo: !!usuario && rol !== 'Administrador' })
  const nuevasAyuda = rol === 'Administrador' ? 0 : (resumenAyuda.data?.respuestas_nuevas ?? 0)
  if (!usuario) return <Navigate to="/acceso" replace state={{ desde: ubicacion.pathname }} />
  if (usuario.rol !== rol) return <Navigate to={inicioDeRol(usuario.rol)} replace />

  return (
    <div className="pc-app" data-rol={rol}>
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <header className="pc-topbar">
        <NavLink to={inicioDeRol(rol)} end className="pc-topbar__marca" aria-label="PetCare 360°, ir al inicio">
          <span className="pc-topbar__isotipo"><Isotipo size={24} /></span>PETCARE 360°
        </NavLink>
        <div className="pc-topbar__acciones">
          <MenuCuenta rol={rol} />
        </div>
      </header>
      <aside className="pc-lateral">
        <NavLink to={inicioDeRol(rol)} end className="pc-lateral__marca" aria-label="PetCare 360°, ir al inicio">
          <span className="pc-lateral__isotipo"><Isotipo size={24} /></span>PETCARE 360°
        </NavLink>
        <nav className="pc-nav" aria-label="Principal">
          <div className="pc-nav__grupo">
            {NAV[rol].map(({ to, texto, icono: Icono, exacto, incluye, soloEscritorio, ayuda }) => (
              <NavLink key={to} to={to} end={exacto && !(incluye && ubicacion.pathname.startsWith(incluye))}
                className={`pc-nav__item${soloEscritorio ? ' pc-nav__item--escritorio' : ''}`}>
                <span className="pc-nav__icono">
                  <Icono size={24} aria-hidden="true" />
                  {ayuda && nuevasAyuda > 0 && <span className="pc-nav__punto" aria-hidden="true" />}
                </span>
                <span className="pc-nav__texto">{texto}</span>
                {ayuda && nuevasAyuda > 0 && <span className="pc-sr">{nuevasAyuda === 1 ? '1 respuesta nueva' : `${nuevasAyuda} respuestas nuevas`}</span>}
              </NavLink>
            ))}
          </div>
        </nav>
        <div className="pc-lateral__usuario">
          <div className="pc-lateral__persona">
            <AvatarUsuario tamano="sm" />
            <span>
              <span className="pc-lateral__nombre">{nombreCorto(usuario.nombres)}</span>
              <span className="pc-lateral__rol">{NOMBRE_ROL[rol]}</span>
            </span>
          </div>
          <BotonTema conTexto className="pc-lateral__salir" />
          <button type="button" className="pc-lateral__salir" onClick={cerrarSesion}>
            <LogOut size={18} aria-hidden="true" />Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="pc-main" id="contenido" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  )
}
