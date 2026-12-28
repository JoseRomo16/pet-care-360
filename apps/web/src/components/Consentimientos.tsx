import { useState } from 'react'
import { Link } from 'react-router'
import { AlertCircle, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '../lib/auth-context'
import { erroresPorCampo } from '../lib/api'
import {
  useConsentimientos, useOtorgarConsentimientos, useRetirarConsentimiento, type TipoConsentimiento,
} from '../lib/consentimientos'
import { fechaCorta } from '../lib/format'
import { AlertaError, Boton, Cargando, Seccion } from './ui'
import '../styles/legal.css'

export const SIN_TERMINOS = 'Acepta los Términos y Condiciones para continuar.'
export const SIN_MAYOR_EDAD = 'Debes declarar que eres mayor de 18 años para crear la cuenta.'
export const SIN_AUTORIZACION = 'Necesitamos tu autorización para continuar.'
export const SIN_AUTORIZACION_MASCOTA = 'Necesitamos tu autorización para registrar a tu mascota.'

/** Enlace que abre otra pestaña (para no perder lo escrito en el formulario): lo anuncia a quien usa lector de pantalla. */
function Aparte({ to, children }: { to: string; children: React.ReactNode }) {
  return <Link to={to} target="_blank" rel="noopener noreferrer">{children}<span className="pc-sr"> (se abre en otra pestaña)</span></Link>
}

/** Casilla con su error en línea. Siempre sin marcar de entrada: la autorización debe ser un acto expreso. */
function Casilla({ nombre, marcado, onCambio, error, children }: {
  nombre: string; marcado: boolean; onCambio: (v: boolean) => void; error?: string; children: React.ReactNode
}) {
  const idError = `${nombre}-e`
  return (
    <div className="pc-campo">
      <label className="pc-check">
        <input type="checkbox" name={nombre} checked={marcado} onChange={(e) => onCambio(e.target.checked)}
          aria-invalid={!!error || undefined} aria-describedby={error ? idError : undefined} aria-required="true" />
        <span className="pc-check__texto">{children}</span>
      </label>
      {error && <p className="pc-campo__error" id={idError}><AlertCircle size={16} aria-hidden="true" />{error}</p>}
    </div>
  )
}

export function CasillaTerminos(p: { marcado: boolean; onCambio: (v: boolean) => void; error?: string }) {
  return (
    <Casilla nombre="acepta_terminos" {...p}>
      Acepto los <Aparte to="/terminos">Términos y Condiciones</Aparte> y he leído
      la <Aparte to="/privacidad">Política de Tratamiento de Datos Personales</Aparte>.
    </Casilla>
  )
}

export function CasillaMayorEdad(p: { marcado: boolean; onCambio: (v: boolean) => void; error?: string }) {
  return (
    <Casilla nombre="declara_mayor_edad" {...p}>
      Declaro ser mayor de 18 años.
    </Casilla>
  )
}

export function CasillaDatos(p: { marcado: boolean; onCambio: (v: boolean) => void; error?: string }) {
  return (
    <Casilla nombre="autoriza_datos" {...p}>
      Autorizo el tratamiento de mis datos personales (identificación, contacto, dirección y pagos) para gestionar mi cuenta, mis citas,
      mis pagos y los avisos del servicio, según la <Aparte to="/privacidad">Política de Tratamiento de Datos</Aparte> (Ley 1581 de 2012).
      Sé que puedo conocer, actualizar, rectificar y suprimir mis datos o revocar esta autorización.
    </Casilla>
  )
}

export function CasillaMascota(p: { marcado: boolean; onCambio: (v: boolean) => void; error?: string }) {
  return (
    <Casilla nombre="autoriza_datos_mascota" {...p}>
      Autorizo el tratamiento de los datos de salud de mi mascota (historial clínico, tratamientos, peso, fotos) y de la dirección de la visita,
      para que los profesionales asignados puedan atenderla. Puedo retirar esta autorización en <em>Mi perfil</em>.
      {' '}<Aparte to="/privacidad#autorizacion">Más información</Aparte>.
    </Casilla>
  )
}

/** Pantalla bloqueante: aparece cuando falta aceptar la versión vigente de un documento obligatorio. */
function PantallaReaceptacion({ pendientes }: { pendientes: TipoConsentimiento[] }) {
  const { cerrarSesion } = useAuth()
  const otorgar = useOtorgarConsentimientos()
  const [terminos, setTerminos] = useState(false)
  const [datos, setDatos] = useState(false)
  const [local, setLocal] = useState<{ terminos?: string; datos?: string }>({})
  const falta = erroresPorCampo(otorgar.error)

  function aceptar() {
    const errores = {
      terminos: pendientes.includes('terminos') && !terminos ? SIN_TERMINOS : undefined,
      datos: pendientes.includes('datos_personales') && !datos ? SIN_AUTORIZACION : undefined,
    }
    setLocal(errores)
    if (errores.terminos || errores.datos) {
      // El foco va a la primera casilla con error: el lector de pantalla lee su etiqueta y el error enlazado (aria-describedby).
      const primera = errores.terminos ? 'acepta_terminos' : 'autoriza_datos'
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`input[name="${primera}"]`)?.focus())
      return
    }
    otorgar.mutate({ tipos: pendientes, origen: 'reaceptacion' })
  }

  return (
    <main className="pc-reacepta" id="contenido">
      <div className="pc-reacepta__tarjeta">
        <ShieldCheck size={32} aria-hidden="true" />
        <h1 className="pc-reacepta__titulo">Actualizamos nuestras condiciones</h1>
        <p className="pc-reacepta__texto">
          Para seguir usando PetCare 360° necesitamos que aceptes la versión vigente. Puedes leer los textos antes de continuar.
        </p>
        <AlertaError error={otorgar.error} titulo="No se pudo guardar" />
        <div className="pc-consentimientos">
          {pendientes.includes('terminos') && <CasillaTerminos marcado={terminos} onCambio={setTerminos} error={local.terminos ?? falta.terminos} />}
          {pendientes.includes('datos_personales') && <CasillaDatos marcado={datos} onCambio={setDatos} error={local.datos ?? falta.datos_personales} />}
        </div>
        <Boton bloque cargando={otorgar.isPending} onClick={aceptar}>Aceptar y continuar</Boton>
        <Boton variante="secondary" bloque icono={LogOut} onClick={cerrarSesion}>Cerrar sesión</Boton>
      </div>
    </main>
  )
}

/** Envuelve la app con sesión: si hay consentimientos obligatorios pendientes, solo muestra la pantalla de aceptación. */
export function ExigirConsentimiento({ children }: { children: React.ReactNode }) {
  const { usuario } = useAuth()
  const q = useConsentimientos(!!usuario)
  if (!usuario) return children
  if (q.isPending) return <main className="pc-reacepta" id="contenido"><Cargando filas={2} /></main>
  // Si la consulta falla no se bloquea la app: la API sigue exigiendo cada consentimiento donde es necesario.
  if (q.data?.pendientes.length) return <PantallaReaceptacion pendientes={q.data.pendientes} />
  return children
}

const NOMBRES: Record<TipoConsentimiento, { nombre: string; detalle: string }> = {
  terminos: { nombre: 'Términos y Condiciones y Política de datos', detalle: 'Necesaria para usar tu cuenta.' },
  datos_personales: { nombre: 'Tratamiento de datos personales', detalle: 'Necesaria para usar tu cuenta.' },
  datos_mascota: { nombre: 'Datos de salud de tus mascotas', detalle: 'Historial clínico, tratamientos, peso, fotos y dirección de la visita.' },
}

/** Perfil: estado de cada autorización; la de mascotas se puede retirar o volver a dar. */
export function ConsentimientosPerfil() {
  const q = useConsentimientos()
  const retirar = useRetirarConsentimiento()
  const otorgar = useOtorgarConsentimientos()
  const [confirmar, setConfirmar] = useState(false)
  const { usuario } = useAuth()

  return (
    <Seccion titulo="Mis autorizaciones">
      <div className="pc-card">
        {q.isPending && <Cargando filas={2} />}
        <AlertaError error={q.error ?? retirar.error ?? otorgar.error} titulo="No se pudo actualizar" />
        {/* «Datos de salud de tus mascotas» solo le corresponde a quien registra mascotas: el cliente (QA P3-8). */}
        {q.data?.consentimientos.filter((c) => c.tipo !== 'datos_mascota' || usuario?.rol === 'Cliente').map((c) => (
          <div key={c.tipo} className="pc-consent-fila">
            <div className="pc-consent-fila__cabeza">
              <span className="pc-consent-fila__nombre">{NOMBRES[c.tipo].nombre}</span>
              <span className="pc-consent-fila__detalle">
                {c.vigente ? `Aceptada el ${fechaCorta(c.fecha!)} (versión ${c.version_aceptada})`
                  : c.aceptado ? 'Hay una versión nueva por aceptar' : c.fecha ? 'Retirada' : 'Sin otorgar'}
              </span>
            </div>
            <span className="pc-consent-fila__detalle">{NOMBRES[c.tipo].detalle}</span>
            {c.tipo === 'datos_mascota' && (
              c.vigente ? (
                confirmar ? (
                  <div role="group" aria-label="Confirmar retiro">
                    <p className="pc-campo__ayuda">
                      Si la retiras no podrás registrar mascotas nuevas ni agendar para ellas. Los datos ya guardados se conservan
                      hasta que pidas su supresión (ver <Link to="/privacidad#ejercer">cómo ejercer tus derechos</Link>).
                    </p>
                    <Boton variante="destructive" pequeno cargando={retirar.isPending}
                      onClick={() => retirar.mutate('datos_mascota', { onSettled: () => setConfirmar(false) })}>Sí, retirar</Boton>{' '}
                    <Boton variante="secondary" pequeno onClick={() => setConfirmar(false)}>Cancelar</Boton>
                  </div>
                ) : <Boton variante="secondary" pequeno className="pc-alinear-inicio" onClick={() => setConfirmar(true)}>Retirar autorización</Boton>
              ) : (
                <Boton variante="secondary" pequeno className="pc-alinear-inicio" cargando={otorgar.isPending}
                  onClick={() => otorgar.mutate({ tipos: ['datos_mascota'], origen: 'perfil' })}>Autorizar de nuevo</Boton>
              )
            )}
          </div>
        ))}
        <p className="pc-campo__ayuda">
          Para retirar las demás autorizaciones o pedir la supresión de tu cuenta, escríbenos desde el canal de la{' '}
          <Link to="/privacidad#ejercer">Política de datos</Link>.
        </p>
      </div>
    </Seccion>
  )
}
