import { Link } from 'react-router'
import { CONTACTO } from '../../landing/contacto'
import { inicioDeRol, useAuth } from '../../lib/auth-context'
import { listaLegible } from '../../lib/ciudades'
import { textoMinutos, useConfiguracion } from '../../lib/configuracion'
import { LegalPagina, type SeccionLegal } from './LegalPagina'

/**
 * Canales de contacto: SOLO los que estén configurados en `landing/contacto.ts` (ahí se completan los datos reales).
 * Si no hay ninguno, se indica que el canal se está habilitando (los correos de la app son automáticos: no se responden; ver «Responder a los correos» en apps/api/specs/features/09-notificaciones.md).
 */
function Contacto() {
  const c = CONTACTO
  const canales = [
    c.correo && <li key="correo">Correo: <a href={`mailto:${c.correo}`}>{c.correo}</a></li>,
    c.whatsapp && <li key="wa">WhatsApp: <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noopener noreferrer">escríbenos <span className="pc-sr">(se abre en otra pestaña)</span></a></li>,
    c.telefono && <li key="tel">Teléfono: <a href={`tel:${c.telefono.replace(/[^\d+]/g, '')}`}>{c.telefono}</a></li>,
    c.direccion && <li key="dir">Oficina: {c.direccion}</li>,
  ].filter(Boolean)
  return canales.length > 0
    ? <ul>{canales}</ul>
    : <p><strong>Estamos habilitando nuestro canal de contacto.</strong> Los correos de la app son automáticos: no respondas a ellos.</p>
}

/** «¿No encontraste lo que buscabas?»: quien tiene sesión escribe desde la app; quien no, inicia sesión o usa el correo de abajo. */
function Escribirnos() {
  const { usuario } = useAuth()
  if (usuario && usuario.rol !== 'Administrador') {
    return (
      <>
        <p>Escríbenos desde la app: cuéntanos qué pasó y la respuesta la ves en <strong>Mis solicitudes</strong> y también te llega por correo.</p>
        <p><Link className="pc-btn pc-btn--primary" to={`${inicioDeRol(usuario.rol)}/ayuda/nueva`}>Necesito ayuda</Link></p>
      </>
    )
  }
  return <p>Si tienes una cuenta, <Link to="/acceso">inicia sesión</Link> y escríbenos desde la app. Si no puedes entrar, usa el correo que aparece abajo.</p>
}

/** Dónde atendemos y con cuánta anticipación se reserva: los valores salen de la API (no se repiten aquí como números fijos). */
function Reservar() {
  const { data } = useConfiguracion()
  if (!data) return <p>Cargando…</p>
  return (
    <ul>
      <li>Por ahora solo atendemos en <strong>{listaLegible(data.ciudades)}</strong>. Si tu cuenta es de otra ciudad puedes usar la app, pero no podemos programar visitas fuera de esa zona.</li>
      <li>Las visitas se reservan con al menos <strong>{textoMinutos(data.cita_antelacion_min)}</strong> de anticipación: los horarios más cercanos no aparecen.</li>
      <li>Entre una visita y la siguiente del mismo profesional dejamos {textoMinutos(data.cita_traslado_min)} para el traslado, por eso algunos horarios aparecen ocupados aunque no tengan cita.</li>
    </ul>
  )
}

const SECCIONES: SeccionLegal[] = [
  {
    id: 'reservar', titulo: 'Dónde atendemos y cuándo reservar',
    contenido: <Reservar />,
  },
  {
    id: 'cancelar', titulo: 'Cancelar o reprogramar una cita',
    contenido: (
      <>
        <ul>
          <li>Entra a <strong>Citas</strong>, abre la cita y toca <strong>Cancelar</strong> o <strong>Reprogramar</strong>. Puedes hacerlo <strong>hasta 2 horas antes</strong> de la hora de inicio.</li>
          <li>Si cancelas a tiempo, se te devuelve el valor pagado o el uso de tu plan. Si reprogramas, conservas el pago o el uso para el nuevo horario.</li>
          <li>Con <strong>menos de 2 horas</strong> ya no es posible desde la app, porque el profesional ya está en ruta. Si tienes una emergencia, escríbenos (abajo): la administración revisa tu caso y, si corresponde, cancela la visita y te devuelve el valor o el uso.</li>
          <li>Si cancelamos nosotros (el profesional o la administración), siempre se te devuelve el valor o el uso y te avisamos con el motivo.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'nadie-abre', titulo: 'Qué pasa si nadie abre la puerta',
    contenido: (
      <>
        <p>El profesional llega a la hora acordada, te llama y espera <strong>15 minutos</strong>. Si pasado ese tiempo no es posible realizar la visita, queda como <em>No atendida</em> por ausencia del cliente: <strong>no se devuelve el valor pagado</strong> y, si usabas un plan, <strong>se descuenta ese uso</strong>. No se cobra nada adicional.</p>
        <p>Si el profesional no llegó, o tuviste una emergencia comprobada, la administración puede devolverte el valor o el uso: escríbenos.</p>
      </>
    ),
  },
  {
    id: 'devoluciones', titulo: 'Cómo se devuelve el dinero',
    contenido: (
      <ul>
        <li>Si pagaste con <strong>tarjeta</strong>, intentamos anular el pago en la pasarela y vuelve al mismo medio. Según tu banco puede tardar unos días en verse reflejado.</li>
        <li>En los demás medios, nuestro equipo registra la devolución y te avisa por correo cuando está lista.</li>
        <li>Si usabas un <strong>plan</strong>, no se devuelve dinero: el uso vuelve al plan mientras siga vigente (si ya venció, la administración puede ampliar su vigencia).</li>
        <li>Puedes ver el estado de una devolución en el detalle de tu cita y en <Link to="/cliente/planes">Planes y pagos</Link>.</li>
      </ul>
    ),
  },
  {
    id: 'necesito-ayuda', titulo: '¿No encontraste lo que buscabas?',
    contenido: <Escribirnos />,
  },
  {
    id: 'contacto', titulo: 'Cómo contactarnos',
    contenido: <Contacto />,
  },
]

/** Ayuda para clientes: política de cancelación explicada sin letra pequeña y canales de contacto disponibles. */
export default function Ayuda() {
  return (
    <LegalPagina
      titulo="Ayuda"
      resumen="Dónde atendemos, con cuánta anticipación reservar, cómo cancelar o reprogramar, qué pasa si nadie abre la puerta, cómo se devuelve el dinero y cómo contactarnos."
      secciones={SECCIONES}
      otro={{ to: '/terminos', texto: 'Leer los Términos y Condiciones' }}
    />
  )
}
