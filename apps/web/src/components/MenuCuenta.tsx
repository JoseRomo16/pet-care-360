import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { Check, Inbox, LifeBuoy, LogOut, Monitor, Moon, Sun, Undo2, UserRound, UsersRound, type LucideIcon } from 'lucide-react'
import { OPCIONES_TEMA, useTema, type PreferenciaTema } from '../lib/tema'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import { useResumenAyuda, type ResumenPersona } from '../lib/ayuda'
import { nombreCorto } from '../lib/format'
import type { Rol } from '../lib/types'
import { AvatarUsuario } from './AvatarUsuario'

const ICONO: Record<PreferenciaTema, LucideIcon> = { claro: Sun, oscuro: Moon, sistema: Monitor }
const NOMBRE_ROL: Record<Rol, string> = { Cliente: 'Cliente', Personal: 'Equipo de atención', Administrador: 'Administración' }

/**
 * Menú de cuenta de la barra superior (móvil): quién eres, tu perfil, apariencia y cerrar sesión.
 * Patrón WAI-ARIA «menu button», sin dependencias (el menú siempre cuelga de la esquina de la barra, no necesita
 * motor de posicionamiento): Enter/Espacio/↓ abre, ↑ ↓ Inicio Fin recorren, Esc cierra y devuelve el foco,
 * Tab o un clic fuera lo cierran.
 */
export function MenuCuenta({ rol }: { rol: Rol }) {
  const { usuario, cerrarSesion } = useAuth()
  const { preferencia, elegir } = useTema()
  const [abierto, setAbierto] = useState(false)
  const raiz = useRef<HTMLSpanElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const idMenu = useId()
  // Cuántas respuestas nuevas tiene quien escribió (el administrador tiene su bandeja y su tarjeta en el Panel).
  const ayuda = useResumenAyuda<ResumenPersona>({ activo: rol !== 'Administrador' })
  const nuevas = rol === 'Administrador' ? 0 : (ayuda.data?.respuestas_nuevas ?? 0)

  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
  const cerrar = (devolverFoco = true) => { setAbierto(false); if (devolverFoco) boton.current?.focus() }

  useEffect(() => { if (abierto) items()[0]?.focus() }, [abierto])
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierto])

  if (!usuario) return null

  const alTeclaMenu = (e: KeyboardEvent<HTMLDivElement>) => {
    const lista = items()
    const i = lista.indexOf(document.activeElement as HTMLElement)
    const mover = (n: number) => { e.preventDefault(); lista[(n + lista.length) % lista.length]?.focus() }
    if (e.key === 'ArrowDown') mover(i + 1)
    else if (e.key === 'ArrowUp') mover(i - 1)
    else if (e.key === 'Home') mover(0)
    else if (e.key === 'End') mover(lista.length - 1)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar() }
    else if (e.key === 'Tab') cerrar(false)
  }

  return (
    <span className="pc-cuenta" ref={raiz}>
      <button ref={boton} type="button" className="pc-cuenta__boton" aria-haspopup="menu" aria-expanded={abierto}
        aria-controls={abierto ? idMenu : undefined} aria-label={`Menú de cuenta de ${nombreCorto(usuario.nombres)}${nuevas > 0 ? ', tienes respuestas nuevas a tus solicitudes de ayuda' : ''}`}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !abierto) { e.preventDefault(); setAbierto(true) } }}>
        <AvatarUsuario tamano="sm" />
        {nuevas > 0 && <span className="pc-cuenta__punto" aria-hidden="true" />}
      </button>
      {abierto && (
        <div ref={menu} id={idMenu} className="pc-menu" role="menu" aria-label="Cuenta" onKeyDown={alTeclaMenu}>
          <div className="pc-menu__cabeza">
            <span className="pc-menu__nombre">{usuario.nombres} {usuario.apellidos}</span>
            <span className="pc-menu__detalle">{usuario.correo}</span>
            <span className="pc-menu__detalle">{NOMBRE_ROL[rol]}</span>
          </div>
          <div className="pc-menu__separador" role="separator" />
          {/* Destinos de la administración que no caben en la barra inferior del celular («Solicitudes de ayuda» va más abajo). */}
          {rol === 'Administrador' && (
            <>
              <Link role="menuitem" className="pc-menu__item" to="/admin/clientes" onClick={() => cerrar(false)}>
                <UsersRound size={18} aria-hidden="true" /><span>Clientes</span>
              </Link>
              <Link role="menuitem" className="pc-menu__item" to="/admin/devoluciones" onClick={() => cerrar(false)}>
                <Undo2 size={18} aria-hidden="true" /><span>Devoluciones</span>
              </Link>
            </>
          )}
          <Link role="menuitem" className="pc-menu__item" to={`${inicioDeRol(rol)}/perfil`} onClick={() => cerrar(false)}>
            <UserRound size={18} aria-hidden="true" /><span>Mi perfil</span>
          </Link>
          <Link role="menuitem" className="pc-menu__item" to="/ayuda" onClick={() => cerrar(false)}>
            <LifeBuoy size={18} aria-hidden="true" /><span>Ayuda</span>
          </Link>
          <Link role="menuitem" className="pc-menu__item" to={`${inicioDeRol(rol)}/ayuda`} onClick={() => cerrar(false)}>
            <Inbox size={18} aria-hidden="true" /><span>{rol === 'Administrador' ? 'Solicitudes de ayuda' : 'Mis solicitudes'}</span>
            {nuevas > 0 && <span className="pc-menu__aviso">{nuevas === 1 ? '1 nueva' : `${nuevas} nuevas`}</span>}
          </Link>
          <div className="pc-menu__separador" role="separator" />
          <div role="group" aria-labelledby={`${idMenu}-ap`}>
            <div className="pc-menu__grupo" id={`${idMenu}-ap`}>Apariencia</div>
            {OPCIONES_TEMA.map(({ valor, texto }) => {
              const Icono = ICONO[valor]
              const activo = preferencia === valor
              return (
                <button key={valor} type="button" role="menuitemradio" aria-checked={activo} className="pc-menu__item" onClick={() => elegir(valor)}>
                  <Icono size={18} aria-hidden="true" /><span>{texto}</span>
                  {activo && <span className="pc-menu__marca"><Check size={16} aria-hidden="true" /></span>}
                </button>
              )
            })}
          </div>
          <div className="pc-menu__separador" role="separator" />
          <button type="button" role="menuitem" className="pc-menu__item pc-menu__item--salir" onClick={cerrarSesion}>
            <LogOut size={18} aria-hidden="true" /><span>Cerrar sesión</span>
          </button>
        </div>
      )}
    </span>
  )
}
