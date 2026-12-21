import { useAuth } from '../lib/auth-context'
import { nombreCorto } from '../lib/format'
import { useFoto } from '../lib/perfil'
import { Avatar } from './ui'
import '../styles/perfil.css'

/** Avatar del usuario en sesión: su foto, o sus iniciales si no tiene. */
export function AvatarUsuario({ tamano }: { tamano?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const { usuario } = useAuth()
  const foto = useFoto()
  if (!usuario) return null
  return <Avatar nombre={`${nombreCorto(usuario.nombres)} ${usuario.apellidos}`} src={foto.data?.foto} tamano={tamano} />
}
