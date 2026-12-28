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
    id: 'urgencia', titulo: 'Si tu mascota está en una urgencia',
    contenido: (
      <>
        <p>Si tu mascota está en riesgo vital, <strong>acude de inmediato a una clínica veterinaria de urgencias</strong>. PetCare 360° organiza visitas a domicilio programadas y guarda el historial: no reemplaza una urgencia veterinaria y no da diagnósticos ni recomienda medicamentos.</p>
        <p>Los canales de esta página no son para urgencias: no esperes una respuesta para actuar.</p>
      </>
    ),
  },
  {
    id: 'reservar', titulo: 'Dónde atendemos y cuándo reservar',
    contenido: <Reservar />,
  },
  {
    id: 'agendar', titulo: 'Cómo agendar y pagar una visita',
    contenido: (
      <>
        <ol>
          <li>Entra a <strong>Citas</strong> y toca <strong>Programar cita</strong>.</li>
          <li>Elige la mascota y el servicio, y después el día y la hora entre los horarios que muestra la app.</li>
          <li>Revisa los detalles, confirma la dirección de la visita y, si quieres, deja indicaciones para el profesional.</li>
          <li>Toca <strong>Confirmar cita con mi plan</strong> si la cubre tu plan, o <strong>Continuar al pago</strong> para pagar solo esa atención en la página segura de la pasarela de pagos. PetCare 360° no guarda los datos de tu tarjeta.</li>
        </ol>
        <p>Al aprobarse el pago, tu cita queda <em>Programada</em>. Pasa a <em>Confirmada</em> cuando el profesional asignado la acepta. Los precios y los servicios los ves siempre en la app antes de confirmar.</p>
      </>
    ),
  },
  {
    id: 'pago-pendiente', titulo: 'Pago pendiente o rechazado',
    contenido: (
      <ul>
        <li>Si saliste de la página de pago sin terminar, tu horario sigue apartado un tiempo limitado: entra a <strong>Citas</strong>, abre la cita y toca <strong>Ir a pagar</strong>. Verás «Tu pago está pendiente» con la hora límite y el botón <strong>Continuar al pago</strong>. Es el mismo pago: no se cobra dos veces.</li>
        <li>Si ves «Estamos confirmando tu pago», la pasarela aún no lo confirma (por ejemplo, en transferencias PSE). No pagues otra vez: el horario se conserva mientras se resuelve.</li>
        <li>Si el pago es rechazado o se acaba el tiempo, la cita se cancela sin cobro y el horario se libera. La app te lo explica y te ofrece <strong>Elegir otro horario</strong>; tus indicaciones quedan guardadas en el detalle de la cita.</li>
      </ul>
    ),
  },
  {
    id: 'planes', titulo: 'Planes y usos',
    contenido: (
      <ul>
        <li>Entra a <Link to="/cliente/planes">Planes</Link> para ver cada plan, lo que incluye y su precio. Un plan es para una mascota y se paga en la página segura de la pasarela.</li>
        <li>En <strong>Tus planes</strong> ves el estado (Vigente, Agotado o Vencido), hasta cuándo vale y cuántos usos te quedan por servicio.</li>
        <li>Para usar el plan, programa la cita con <strong>Programar con mi plan</strong> o elige usar tu plan en el último paso de la reserva.</li>
        <li>Para cambiar de plan, la app te avisa que el actual se cierra y sus usos restantes dejan de estar disponibles, y te pide confirmarlo antes de pagar.</li>
        <li>Para retracto, renovación o devolución del dinero de un plan, lee los <Link to="/terminos">Términos y Condiciones</Link> y escríbenos desde la app.</li>
      </ul>
    ),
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
    id: 'visita', titulo: 'El día de la visita',
    contenido: (
      <ul>
        <li>Recibes recordatorios por correo (puedes apagarlos en <strong>Perfil</strong>, en <strong>Avisos por correo</strong>).</li>
        <li>Cuando el profesional sale hacia tu casa, tu cita muestra «va en camino» con una hora estimada que él mismo indica: es una referencia, no un seguimiento en vivo.</li>
        <li>Prepara un espacio seguro, ten a tu mascota controlada y avisa si es agresiva o tiene condiciones médicas relevantes. Los detalles están en los <Link to="/terminos">Términos y Condiciones</Link>.</li>
        <li>Al terminar, abre la cita realizada y toca <strong>Enviar calificación</strong> si quieres calificar la atención. El tratamiento queda en el historial de tu mascota.</li>
      </ul>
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
        <li>El estado puede ser <em>En proceso</em> (ya se pidió), <em>En revisión</em> (una persona de la administración la resuelve, sin que tengas que hacer nada) o <em>Procesada</em> (ya se devolvió). Si tarda más de lo esperado, escríbenos desde la app en la categoría «Pagos».</li>
      </ul>
    ),
  },
  {
    id: 'cuenta', titulo: 'Tu cuenta y tu contraseña',
    contenido: (
      <ul>
        <li>Después de crear tu cuenta recibes un correo para activarla. Si no llega, revisa «no deseados» y, en la pantalla de acceso, toca <strong>Reenviar enlace de activación</strong> (el enlace vence, y solo sirve el último).</li>
        <li>Si olvidaste tu contraseña, toca <strong>¿Olvidaste tu contraseña?</strong> en la pantalla de acceso y sigue el enlace que te llega por correo.</li>
        <li>Para cambiarla estando dentro, entra a <strong>Perfil</strong>, en <strong>Seguridad</strong>.</li>
        <li>El correo y el documento no se pueden cambiar desde la app: escríbenos desde la app.</li>
      </ul>
    ),
  },
  {
    id: 'mascotas', titulo: 'Tus mascotas y su historial',
    contenido: (
      <ul>
        <li>En <strong>Mascotas</strong> registras a tus mascotas y ves el historial de cada una: vacunas, peso y tratamientos de cada visita.</li>
        <li>Al registrar la primera mascota te pedimos tu autorización para tratar sus datos de salud. Puedes retirarla en <strong>Perfil</strong>, en <strong>Mis autorizaciones</strong>; sin ella no puedes registrar mascotas nuevas ni agendar citas.</li>
        <li>Cada vacuna aparece como <em>Al día</em>, <em>Por vencer</em> o <em>Vencida</em> según la fecha de su próximo refuerzo.</li>
      </ul>
    ),
  },
  {
    id: 'datos', titulo: 'Tus datos personales',
    contenido: (
      <ul>
        <li>En <strong>Perfil</strong> corriges tus datos de contacto, cambias tu foto, eliges qué avisos recibir por correo y, en <strong>Privacidad</strong>, descargas una copia de tus datos.</li>
        <li>Para consultar, corregir o pedir la supresión de tus datos, escríbenos desde la app y elige la categoría «Mis datos personales». El plazo de respuesta lo muestra la app y está en la <Link to="/privacidad#ejercer">Política de tratamiento de datos</Link>.</li>
        <li>La supresión no procede cuando hay un deber legal o contractual de conservar los datos (por ejemplo, soportes de pagos).</li>
      </ul>
    ),
  },
  {
    id: 'instalar', titulo: 'Instalar la app en el celular',
    contenido: (
      <p>Con la sesión iniciada, entra a <strong>Perfil</strong> y busca <strong>Instalar la app</strong>. Si tu navegador lo permite verás el botón «Instalar app»; en iPhone y iPad se hace desde Safari con <strong>Compartir</strong> y <strong>Añadir a pantalla de inicio</strong>. Tus datos personales no se guardan en el teléfono para uso sin conexión.</p>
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

/** Ayuda para clientes: preguntas frecuentes, política de cancelación explicada sin letra pequeña y canales de contacto disponibles. */
export default function Ayuda() {
  return (
    <LegalPagina
      titulo="Ayuda"
      resumen="Respuestas a las preguntas más frecuentes: qué hacer en una urgencia, cómo agendar y pagar, planes, cancelar o reprogramar, el día de la visita, devoluciones, tu cuenta, tus mascotas, tus datos y cómo contactarnos."
      secciones={SECCIONES}
      otro={{ to: '/terminos', texto: 'Leer los Términos y Condiciones' }}
    />
  )
}
