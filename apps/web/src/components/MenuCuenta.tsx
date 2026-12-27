import { Menu } from '@base-ui/react/menu'
import { Check, LogOut, Monitor, Moon, Sun, UserRound, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { OPCIONES_TEMA, useTema, type PreferenciaTema } from '../lib/tema'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import { nombreCorto } from '../lib/format'
import type { Rol } from '../lib/types'
import { AvatarUsuario } from './AvatarUsuario'

const ICONO: Record<PreferenciaTema, LucideIcon> = { claro: Sun, oscuro: Moon, sistema: Monitor }
const NOMBRE_ROL: Record<Rol, string> = { Cliente: 'Cliente', Personal: 'Equipo de atención', Administrador: 'Administración' }

/**
 * Menú de cuenta de la barra superior (móvil): quién eres, apariencia y cerrar sesión en un solo lugar.
 * Base UI Menu: teclado completo (flechas, Inicio/Fin, escribir para saltar, Esc), foco devuelto al botón.
 */
export function MenuCuenta({ rol }: { rol: Rol }) {
  const { usuario, cerrarSesion } = useAuth()
  const { preferencia, elegir } = useTema()
  if (!usuario) return null
  return (
    <Menu.Root>
      <Menu.Trigger className="pc-cuenta__boton" aria-label={`Menú de cuenta de ${nombreCorto(usuario.nombres)}`}>
        <AvatarUsuario tamano="sm" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" collisionPadding={8}>
          <Menu.Popup className="pc-menu">
            <div className="pc-menu__cabeza">
              <span className="pc-menu__nombre">{usuario.nombres} {usuario.apellidos}</span>
              <span className="pc-menu__detalle">{usuario.correo}</span>
              <span className="pc-menu__detalle">{NOMBRE_ROL[rol]}</span>
            </div>
            <Menu.Separator className="pc-menu__separador" />
            <Menu.LinkItem className="pc-menu__item" render={<Link to={`${inicioDeRol(rol)}/perfil`} />}>
              <UserRound size={18} aria-hidden="true" /><span>Mi perfil</span>
            </Menu.LinkItem>
            <Menu.Separator className="pc-menu__separador" />
            <Menu.Group>
              <Menu.GroupLabel className="pc-menu__grupo">Apariencia</Menu.GroupLabel>
              <Menu.RadioGroup value={preferencia} onValueChange={(v) => elegir(v as PreferenciaTema)}>
                {OPCIONES_TEMA.map(({ valor, texto }) => {
                  const Icono = ICONO[valor]
                  return (
                    <Menu.RadioItem key={valor} value={valor} closeOnClick={false} className="pc-menu__item">
                      <Icono size={18} aria-hidden="true" />
                      <span>{texto}</span>
                      <Menu.RadioItemIndicator className="pc-menu__marca"><Check size={16} aria-hidden="true" /></Menu.RadioItemIndicator>
                    </Menu.RadioItem>
                  )
                })}
              </Menu.RadioGroup>
            </Menu.Group>
            <Menu.Separator className="pc-menu__separador" />
            <Menu.Item className="pc-menu__item pc-menu__item--salir" onClick={cerrarSesion}>
              <LogOut size={18} aria-hidden="true" /><span>Cerrar sesión</span>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
