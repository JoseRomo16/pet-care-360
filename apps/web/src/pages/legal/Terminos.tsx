import { Link } from 'react-router'
import { Dato, LegalPagina, type SeccionLegal } from './LegalPagina'

const SECCIONES: SeccionLegal[] = [
  {
    id: 'aceptacion', titulo: 'Quiénes somos y aceptación',
    contenido: (
      <>
        <p>
          Estos Términos y Condiciones regulan el uso de la aplicación y el sitio web PetCare 360° y la contratación de servicios para mascotas a
          domicilio (consultas veterinarias, vacunas, baño y peluquería) a través de ellos. El servicio lo presta <Dato de="razonSocial" />,
          NIT <Dato de="nit" />, con domicilio en <Dato de="domicilio" /> («PetCare 360°»).
        </p>
        <p>Al crear tu cuenta marcas una casilla para confirmar que aceptas estos Términos y que leíste la <Link to="/privacidad">Política de Tratamiento de Datos Personales</Link>. Si no estás de acuerdo, no uses la plataforma.</p>
      </>
    ),
  },
  {
    id: 'cuenta', titulo: 'Tu cuenta',
    contenido: (
      <ul>
        <li>Debes ser mayor de 18 años y tener capacidad legal para contratar.</li>
        <li>Debes dar datos verdaderos, completos y actualizados, y activar tu cuenta con el enlace que enviamos a tu correo.</li>
        <li>Eres responsable de la confidencialidad de tu contraseña y de lo que ocurra con tu cuenta. Avísanos de inmediato si sospechas un uso no autorizado.</li>
        <li>Una persona, una cuenta. No puedes ceder ni vender tu cuenta.</li>
        <li>Podemos suspender o cerrar cuentas por incumplimiento de estos Términos, fraude, uso abusivo o riesgo para el personal o las mascotas, informándote el motivo.</li>
      </ul>
    ),
  },
  {
    id: 'servicios', titulo: 'Los servicios',
    contenido: (
      <>
        <p>Los servicios disponibles, su duración y precio se muestran en la app antes de que confirmes. Las atenciones las prestan profesionales (veterinarios y estilistas) del equipo de PetCare 360° o aliados, que actúan con su propio criterio técnico y profesional.</p>
        <p>
          <strong>Dónde atendemos.</strong> Por ahora solo prestamos el servicio a domicilio en: <Dato de="zonasCobertura" />. Puedes tener una cuenta
          viviendo en otra ciudad, pero no podemos programar ni cobrar visitas fuera de esa zona: la ciudad de la visita se elige al agendar.
        </p>
        {/* La anticipación (2 horas) la fija CITA_ANTELACION_MIN en la API; si cambia, hay que actualizar este texto y subir la versión. */}
        <p>
          <strong>Horarios.</strong> La disponibilidad depende de la agenda del profesional. Las visitas se reservan con al menos 2 horas de anticipación.
          Entre una visita y la siguiente de un mismo profesional dejamos un margen para el traslado, así que algunos horarios que parecen libres no se ofrecen; ese margen no se suma a la duración del servicio que ves ni se te cobra.
          Una cita queda <em>Programada</em> cuando la solicitas y <em>Confirmada</em> cuando un profesional la acepta.
        </p>
      </>
    ),
  },
  {
    id: 'visitas', titulo: 'Visitas a domicilio',
    contenido: (
      <>
        <p>Para que la visita se pueda realizar, te comprometes a:</p>
        <ul>
          <li>Indicar una dirección correcta y completa, con indicaciones de acceso, y estar disponible (o una persona adulta de confianza) en el horario acordado.</li>
          <li>Disponer de un espacio seguro, iluminado y adecuado para la atención.</li>
          <li>Informar antes de la visita si tu mascota es agresiva, ha mordido, tiene miedo intenso o condiciones médicas relevantes, y tener a mano su carné de vacunación si lo tienes.</li>
          <li>Tener a la mascota controlada y sin alimento cuando el profesional lo indique.</li>
          <li>Tratar al profesional con respeto. Puede suspender la atención, sin devolución del valor del servicio ya iniciado, si hay riesgo para su integridad, la de las personas o la de los animales.</li>
        </ul>
        <p>Cuando el profesional sale hacia tu domicilio, la app puede mostrar el estado «En camino». Es una referencia: el tiempo real puede variar por tráfico, clima u otras causas.</p>
      </>
    ),
  },
  {
    // ⚠️ REVISIÓN LEGAL PENDIENTE (Ley 1480 de 2011, Estatuto del Consumidor): las reglas de inasistencia (sin devolución, el uso del
    // plan se descuenta) y de cancelación a 2 horas fueron decididas por el negocio (QA PR A) y deben validarlas antes de abrir
    // al público (la política está activa por defecto; ver POLITICA_NO_ATENDIDA_ACTIVA en DEPLOYMENT.md).
    // ⚠️ También para el abogado (QA PR B): reprogramar CONSERVA el pago o el uso del plan y no devuelve nada, ni aunque reprograme
    // el equipo; decisión del negocio. Es una nota interna: no debe mostrarse en la página.
    id: 'cancelaciones', titulo: 'Cancelaciones, reprogramación e inasistencia',
    contenido: (
      <>
        <ul>
          <li><strong>Cancelar o reprogramar:</strong> puedes hacerlo desde la app hasta 2 horas antes de la hora de inicio de la visita. Si cancelas a tiempo se te devuelve el valor pagado o el uso de tu plan. Si reprogramas, conservas el pago o el uso de tu plan para el nuevo horario.</li>
          <li><strong>Con menos de 2 horas de antelación</strong> ya no es posible cancelar ni reprogramar desde la app, porque el profesional ya está organizando su ruta. Si tienes una emergencia, <Link to="/ayuda">escríbenos</Link>: la administración revisará tu caso y, si corresponde, cancelará la visita y te devolverá el valor o el uso con el motivo registrado.</li>
          <li><strong>Si cancelamos nosotros:</strong> si el profesional o la administración cancela la visita antes de que empiece, siempre se te devuelve el valor pagado o el uso de tu plan, te avisamos con el motivo y puedes elegir un nuevo horario. Si lo que cambia es el horario (la reprogramamos), conservas el pago o el uso de tu plan para la nueva fecha.</li>
          <li><strong>Inasistencia (no-show):</strong> el profesional llega a la hora acordada y, si nadie recibe la visita, te llama y espera 15 minutos. Si pasado ese tiempo no es posible realizar la visita, queda registrada como <em>No atendida</em> por ausencia del cliente: no se devuelve el valor pagado y, si la visita estaba cubierta por un plan, se descuenta ese uso del plan. No se cobra ningún valor adicional.</li>
          <li><strong>Si el profesional no asistió</strong> o la administración autoriza una excepción (por ejemplo, una emergencia comprobada), se devuelve el valor pagado o el uso del plan. Si crees que hubo un error, <Link to="/ayuda">escríbenos</Link>.</li>
          <li><strong>Atención pagada por separado:</strong> cuando corresponde devolución, registramos la devolución del valor pagado. Si el pago fue con tarjeta intentamos anularlo en la pasarela; en los demás casos nuestro equipo la procesa y te avisa por correo. El banco puede tardar unos días en reflejarla. Una cita cancelada por falta de pago no genera cobro.</li>
          <li><strong>Atención cubierta por un plan:</strong> cuando corresponde devolución, el uso vuelve al plan mientras este siga vigente por fecha (si ya venció, la administración puede ampliar su vigencia). No se devuelve dinero del plan.</li>
          <li>Las condiciones de cancelación de planes y suscripciones están en la sección de pagos.</li>
        </ul>
        <p>Más detalle y cómo contactarnos: <Link to="/ayuda">Ayuda</Link>.</p>
      </>
    ),
  },
  {
    id: 'pagos', titulo: 'Precios, pagos y planes',
    contenido: (
      <>
        <ul>
          <li>Los precios se muestran en pesos colombianos (COP). Verás el valor total antes de confirmar un pago.</li>
          <li>Los pagos se procesan a través de la pasarela <Dato de="pasarelaPagos" />. PetCare 360° no almacena el número completo de tu tarjeta. Los datos de pago se rigen además por los términos de la pasarela.</li>
          <li>Los <strong>planes</strong> dan acceso a un conjunto de servicios por un periodo. Las condiciones (vigencia, servicios incluidos, renovación) se muestran al contratar. Si el plan se renueva automáticamente, lo verás claramente antes de pagar y podrás cancelar la renovación desde la app antes de la fecha de cobro.</li>
          <li>Si un pago es rechazado o queda pendiente, la compra o cita puede no confirmarse hasta que se complete.</li>
        </ul>
        <p>
          <strong>Retracto y reversión del pago (Ley 1480 de 2011).</strong> Cuando contratas por medios electrónicos tienes derecho a retractarte
          dentro de los 5 días hábiles siguientes a la compra, salvo cuando el servicio ya se prestó con tu consentimiento o la ley lo exceptúe, y a pedir la reversión del pago en los casos del artículo 51 (fraude, operación no solicitada, producto o servicio no recibido o no conforme).
          Escríbenos a <Dato de="correoSoporte" /> y te respondemos dentro de los plazos legales.
        </p>
      </>
    ),
  },
  {
    id: 'salud', titulo: 'Salud de la mascota y límites de responsabilidad',
    contenido: (
      <>
        <ul>
          <li>La plataforma organiza citas y guarda el historial. <strong>No reemplaza una urgencia veterinaria.</strong> Si tu mascota está en riesgo vital, acude de inmediato a una clínica de urgencias.</li>
          <li>El criterio clínico, el diagnóstico y los tratamientos son del profesional que atiende. La información que tú das (edad, peso, vacunas, enfermedades, comportamiento) es responsabilidad tuya; si es inexacta, el resultado puede verse afectado.</li>
          <li>Toda atención veterinaria o estética tiene riesgos inherentes (reacciones a vacunas o medicamentos, estrés, cambios de comportamiento). El profesional te informará los relevantes y, cuando aplique, te pedirá tu aceptación.</li>
          <li>Respondemos por los daños que se deriven de nuestra culpa o la de los profesionales que prestan el servicio, en los términos de la ley. No respondemos por hechos que no nos sean imputables (información falsa, incumplimiento de las indicaciones, enfermedades preexistentes no informadas, caso fortuito o fuerza mayor) ni por fallas ajenas a nosotros como cortes de internet o de los proveedores de la plataforma.</li>
          <li>Nada de lo aquí dicho limita los derechos irrenunciables que tienes como consumidor ni la responsabilidad que la ley no permite excluir (por ejemplo, la derivada de dolo o culpa grave).</li>
        </ul>
      </>
    ),
  },
  {
    id: 'uso', titulo: 'Uso adecuado de la plataforma',
    contenido: (
      <>
        <p>No puedes: suplantar a otra persona, usar datos ajenos sin permiso, intentar acceder a cuentas o información que no te corresponde, interferir con la seguridad o el funcionamiento de la plataforma, usar medios automatizados para extraer datos, ni publicar contenido ilícito u ofensivo (incluidos comentarios y calificaciones).</p>
        <p>Las fotos y textos que subas deben ser tuyos o contar con permiso. Nos autorizas a usarlos únicamente para prestarte el servicio dentro de la plataforma.</p>
      </>
    ),
  },
  {
    id: 'propiedad', titulo: 'Propiedad intelectual',
    contenido: <p>La marca, el diseño, el software y los contenidos de PetCare 360° son de su titular o están licenciados. Te damos una licencia personal, limitada, revocable y no exclusiva para usar la app según estos Términos. No puedes copiarla, modificarla ni distribuirla.</p>,
  },
  {
    id: 'disponibilidad', titulo: 'Disponibilidad del servicio digital',
    contenido: <p>Procuramos que la plataforma esté disponible de forma continua, pero puede haber interrupciones por mantenimiento o causas ajenas. Podemos modificar o retirar funciones avisándote cuando el cambio te afecte de manera importante.</p>,
  },
  {
    id: 'datos', titulo: 'Datos personales',
    contenido: <p>Tratamos tus datos según la <Link to="/privacidad">Política de Tratamiento de Datos Personales</Link>, donde también encuentras cómo ejercer tus derechos (conocer, actualizar, rectificar, suprimir y revocar). La autorización de datos de tus mascotas, sus fotos y la dirección de la visita se solicita por separado.</p>,
  },
  {
    id: 'pqrs', titulo: 'Peticiones, quejas y reclamos',
    contenido: (
      <>
        <p>Escríbenos a <Dato de="correoSoporte" /> o al <Dato de="telefono" /> (<Dato de="horarioAtencion" />). Responderemos dentro de los plazos legales.</p>
        <p>Si no estás conforme con la respuesta, puedes acudir a la Superintendencia de Industria y Comercio (SIC) como autoridad de protección al consumidor y de datos personales.</p>
      </>
    ),
  },
  {
    id: 'cambios', titulo: 'Cambios a los Términos',
    contenido: <p>Podemos actualizar estos Términos. Mostramos la versión y la fecha de vigencia arriba. Si el cambio es sustancial, te pediremos aceptar la nueva versión en tu próximo ingreso; los cambios no afectan las citas ya confirmadas.</p>,
  },
  {
    id: 'ley', titulo: 'Ley aplicable y jurisdicción',
    contenido: <p>Estos Términos se rigen por las leyes de la República de Colombia. Las controversias se resolverán ante los jueces competentes de <Dato de="ciudadJurisdiccion" />, sin perjuicio de tu derecho como consumidor de acudir a la SIC o a la jurisdicción que la ley te permita.</p>,
  },
]

export default function Terminos() {
  return (
    <LegalPagina
      titulo="Términos y Condiciones"
      documento="terminos"
      resumen="Las reglas para usar PetCare 360°: tu cuenta, cómo funcionan las visitas a domicilio, los pagos, las cancelaciones y hasta dónde llega nuestra responsabilidad."
      secciones={SECCIONES}
      otro={{ to: '/privacidad', texto: 'Leer también la Política de Tratamiento de Datos Personales' }}
    />
  )
}
