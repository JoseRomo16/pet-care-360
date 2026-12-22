import { Navigate } from 'react-router'
import { Layout } from '../components/Layout'
import { ExigirConsentimiento } from '../components/Consentimientos'
import { inicioDeRol, useAuth } from '../lib/auth-context'
import type { Rol } from '../lib/types'

/** Estructura por rol; si falta aceptar la versión vigente de los documentos legales, lo primero es esa pantalla. */
export function Protegida({ rol }: { rol: Rol }) {
  return <ExigirConsentimiento><Layout rol={rol} /></ExigirConsentimiento>
}

/** Con sesión, al inicio del rol; sin ella, al acceso. */
export function Raiz() {
  const { usuario } = useAuth()
  return <Navigate to={usuario ? inicioDeRol(usuario.rol) : '/acceso'} replace />
}
