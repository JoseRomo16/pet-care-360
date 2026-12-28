import { Dato, LegalPagina, type SeccionLegal } from './LegalPagina'

const SECCIONES: SeccionLegal[] = [
  {
    id: 'responsable', titulo: 'Quién es el responsable de tus datos',
    contenido: (
      <>
        <p>
          Esta Política de Tratamiento de Datos Personales explica cómo recolectamos, usamos, guardamos y protegemos tu
          información en PetCare 360°, de acuerdo con la Ley 1581 de 2012, el Decreto 1377 de 2013 (compilado en el
          Decreto 1074 de 2015) y las demás normas colombianas sobre protección de datos personales (habeas data).
        </p>
        <ul>
          <li>Razón social: <Dato de="razonSocial" /></li>
          <li>NIT: <Dato de="nit" /></li>
          <li>Domicilio: <Dato de="domicilio" /></li>
          <li>Correo para datos personales: <Dato de="correoDatos" /></li>
          <li>Teléfono: <Dato de="telefono" /></li>
          <li>Área encargada de atender solicitudes: <Dato de="areaDatos" /></li>
          <li>Registro Nacional de Bases de Datos: <Dato de="registroRNBD" /></li>
        </ul>
        <p>En adelante, «PetCare 360°», «nosotros» o «el Responsable». «Tú» eres el titular de los datos.</p>
      </>
    ),
  },
  {
    id: 'datos', titulo: 'Qué datos recolectamos',
    contenido: (
      <>
        <ul>
          <li><strong>Identificación y contacto:</strong> nombres, apellidos, tipo y número de documento, correo electrónico, celular, dirección y ciudad.</li>
          <li><strong>Cuenta:</strong> contraseña (solo guardamos una huella cifrada, nunca la contraseña), rol, estado, fecha de registro y, si usas «Continuar con Google», el identificador, el correo y el nombre que Google nos entrega.</li>
          <li><strong>Foto de perfil</strong>, si decides subirla.</li>
          <li><strong>Datos de tus mascotas:</strong> nombre, especie, raza, sexo, fecha de nacimiento, peso, color, esterilización, condiciones médicas, fotos, historial de visitas, tratamientos, medicamentos y controles.</li>
          <li><strong>Datos del servicio:</strong> citas, dirección y ciudad de la visita (la eliges al agendar; puede diferir de la de tu perfil), observaciones, estado de la visita, calificaciones y mensajes del servicio.</li>
          <li><strong>Pagos:</strong> plan o servicio contratado, valor, fecha, estado y referencia del pago. Los datos de tu tarjeta o cuenta los procesa la pasarela de pagos; PetCare 360° no almacena el número completo de la tarjeta.</li>
          <li><strong>Datos técnicos mínimos:</strong> registros de seguridad (por ejemplo, intentos de ingreso fallidos) y preferencias de la app (tema, avisos).</li>
        </ul>
        <p>
          <strong>Datos de salud de las mascotas.</strong> La ley protege como «sensibles» los datos de las personas, no los de los
          animales. Aun así, el historial clínico de tu mascota, sus fotos y la dirección de tu casa revelan aspectos de tu vida
          privada. Por eso los tratamos con el mismo cuidado y te pedimos una autorización separada, específica y opcional de retirar.
        </p>
        <p>No te pedimos datos sensibles tuyos (salud propia, origen racial, orientación política, biométricos, etc.). Si algún día los necesitáramos, te pediremos autorización expresa y te diremos que no estás obligado a darlos.</p>
      </>
    ),
  },
  {
    id: 'finalidades', titulo: 'Para qué usamos tus datos',
    contenido: (
      <>
        <ol>
          <li>Crear y administrar tu cuenta, verificar tu correo y mantener la seguridad de la plataforma.</li>
          <li>Agendar, confirmar, reprogramar, cancelar y prestar las visitas a domicilio (consultas, vacunas, baño y peluquería), incluida la asignación de un profesional y la comunicación de su llegada.</li>
          <li>Registrar el historial de salud de tus mascotas para que los profesionales que las atiendan tengan el contexto necesario y tú puedas consultarlo.</li>
          <li>Gestionar planes, suscripciones, cobros, facturación y soporte de pagos.</li>
          <li>Enviarte avisos del servicio (activación, recordatorios de citas, controles y vacunas, cambios de estado) según las preferencias que configures en tu perfil.</li>
          <li>Atender consultas, peticiones, quejas y reclamos, y medir la calidad del servicio (por ejemplo, calificaciones).</li>
          <li>Cumplir obligaciones legales, contables, tributarias y requerimientos de autoridades competentes.</li>
          <li>Prevenir fraudes y usos indebidos, y defender nuestros derechos.</li>
          <li>Mejorar la plataforma con información agregada o anonimizada.</li>
        </ol>
        <p>No vendemos tus datos ni los usamos para publicidad de terceros. Si en el futuro quisiéramos enviarte promociones, te pediremos una autorización aparte y podrás retirarla cuando quieras.</p>
      </>
    ),
  },
  {
    id: 'autorizacion', titulo: 'Tu autorización',
    contenido: (
      <>
        <p>Tratamos tus datos con tu autorización previa, expresa e informada, que te pedimos con casillas separadas, sin marcar de antemano:</p>
        <ul>
          <li><strong>Términos y Condiciones y esta Política</strong> (obligatoria para usar la cuenta).</li>
          <li><strong>Tratamiento de tus datos personales</strong> para las finalidades anteriores (obligatoria para usar la cuenta).</li>
          <li><strong>Datos de salud de tus mascotas, sus fotos y la dirección de la visita</strong> (la pedimos cuando registras tu primera mascota; sin ella no podemos registrar mascotas ni atenderlas).</li>
        </ul>
        <p>
          Guardamos constancia de cada autorización: quién la dio, cuál fue, qué versión del documento aceptó y cuándo. No guardamos tu
          dirección IP para este fin. Si actualizamos los documentos de forma importante, te pediremos aceptar la nueva versión la próxima vez que ingreses.
          Puedes consultar y, en el caso de las mascotas, retirar tu autorización desde <em>Mi perfil</em>.
        </p>
        <p>Los datos de tus mascotas y de la visita son necesarios para prestar el servicio; si retiras esa autorización no podremos registrar nuevas mascotas ni agendar atenciones para ellas.</p>
      </>
    ),
  },
  {
    id: 'derechos', titulo: 'Tus derechos como titular',
    contenido: (
      <>
        <p>Según el artículo 8 de la Ley 1581 de 2012, tienes derecho a:</p>
        <ul>
          <li><strong>Conocer</strong> los datos que tenemos sobre ti y cómo los usamos.</li>
          <li><strong>Actualizar</strong> tus datos cuando cambien.</li>
          <li><strong>Rectificar</strong> datos inexactos, incompletos o que induzcan a error.</li>
          <li><strong>Suprimir</strong> tus datos o <strong>revocar</strong> la autorización, cuando no se respeten los principios y garantías legales o ya no sean necesarios, salvo que exista un deber legal o contractual de conservarlos.</li>
          <li>Pedir <strong>prueba de la autorización</strong> que nos diste.</li>
          <li>Ser <strong>informado</strong>, previa solicitud, del uso que hemos dado a tus datos.</li>
          <li>Presentar <strong>quejas</strong> ante la Superintendencia de Industria y Comercio (SIC) por infracciones a la ley, una vez agotado el trámite ante nosotros.</li>
          <li>Acceder de forma gratuita a tus datos personales.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'ejercer', titulo: 'Cómo ejercer tus derechos',
    contenido: (
      <>
        <p>Dentro de la app, en <em>Mi perfil</em>, puedes corregir tus datos de contacto, cambiar tu contraseña, ver tus autorizaciones, retirar la de mascotas y <em>descargar una copia de tus datos</em> (incluye el historial de tus autorizaciones).</p>
        <p>Para consultas, reclamos, supresión de datos o revocatoria, escríbenos a <Dato de="correoDatos" /> o contáctanos en <Dato de="telefono" /> indicando tu nombre, documento, correo de la cuenta y qué solicitas. Podemos pedirte verificar tu identidad.</p>
        <ul>
          <li><strong>Consultas:</strong> las respondemos en máximo 10 días hábiles. Si necesitamos más tiempo, te avisamos el motivo y la nueva fecha, que no superará 5 días hábiles adicionales.</li>
          <li><strong>Reclamos</strong> (corrección, actualización, supresión o revocatoria): los atendemos en máximo 15 días hábiles. Si faltan datos, te los pediremos dentro de los 5 días siguientes; si el reclamo es completo, lo marcamos «reclamo en trámite» y, si no podemos resolverlo en ese plazo, te informamos y lo resolvemos en máximo 8 días hábiles adicionales.</li>
        </ul>
        <p>La supresión o revocatoria no procede cuando tengas un deber legal o contractual de permanecer en nuestras bases de datos (por ejemplo, soportes de pagos).</p>
      </>
    ),
  },
  {
    id: 'conservacion', titulo: 'Cuánto tiempo conservamos tus datos',
    contenido: (
      <>
        <p>Conservamos tus datos mientras tu cuenta esté activa y el tiempo necesario para cumplir las finalidades de esta política. Después, los suprimimos o anonimizamos, salvo lo que debamos guardar por ley (por ejemplo, soportes contables y tributarios) o para defender nuestros derechos en un proceso, por el tiempo que esas normas exijan.</p>
        <p>Si pides cerrar tu cuenta, eliminamos o anonimizamos tus datos dentro de los plazos de la sección anterior, salvo los que la ley nos obligue a conservar.</p>
      </>
    ),
  },
  {
    id: 'seguridad', titulo: 'Cómo protegemos tus datos',
    contenido: (
      <>
        <p>Aplicamos medidas técnicas, humanas y administrativas razonables: conexión cifrada (HTTPS), contraseñas almacenadas con cifrado irreversible, control de acceso por roles (cada persona solo ve lo que necesita), registros de seguridad, límites contra intentos abusivos y bases de datos con acceso restringido.</p>
        <p>Ningún sistema es infalible. Si ocurre un incidente de seguridad que afecte tus datos, lo gestionaremos conforme a la ley, te informaremos cuando corresponda y lo reportaremos a la SIC. Protege tu cuenta con una contraseña única y no la compartas.</p>
      </>
    ),
  },
  {
    id: 'terceros', titulo: 'Con quién compartimos tus datos y transferencias internacionales',
    contenido: (
      <>
        <p>Solo compartimos tus datos con quienes los necesitan para prestar el servicio, bajo acuerdos que exigen confidencialidad y seguridad (encargados del tratamiento):</p>
        <ul>
          <li><strong>Profesionales de atención</strong> (veterinarios y estilistas) asignados a tus citas: ven los datos de la visita, tu mascota y la dirección únicamente de las citas que atienden.</li>
          <li><strong>Supabase:</strong> base de datos y almacenamiento de la información de la plataforma.</li>
          <li><strong>Render:</strong> alojamiento de la aplicación web y de la API.</li>
          <li><strong>Google:</strong> inicio de sesión con «Continuar con Google» (solo si eliges usarlo). Google trata esos datos según su propia política de privacidad.</li>
          <li><strong>Proveedor de correo:</strong> <Dato de="proveedorCorreo" />, para enviarte activaciones, recordatorios y avisos.</li>
          <li><strong>Pasarela de pagos:</strong> <Dato de="pasarelaPagos" />, para procesar tus pagos; trata los datos de pago bajo su propia responsabilidad y estándares de seguridad.</li>
          <li><strong>Autoridades</strong> cuando una norma o una orden judicial lo exija.</li>
        </ul>
        <p>
          Algunos de estos proveedores tienen servidores fuera de Colombia, por lo que tus datos pueden ser transferidos o transmitidos
          internacionalmente. Lo hacemos con proveedores que ofrecen niveles adecuados de protección y obligaciones contractuales de
          seguridad, conforme al artículo 26 de la Ley 1581 de 2012 y a las instrucciones de la SIC. Al aceptar esta política autorizas esas transmisiones necesarias para el servicio.
        </p>
      </>
    ),
  },
  {
    id: 'menores', titulo: 'Menores de edad',
    contenido: (
      <p>
        PetCare 360° es para personas mayores de 18 años: la cuenta y los pagos deben estar a nombre de un adulto. No recolectamos
        intencionalmente datos de niños, niñas o adolescentes. Si crees que un menor nos entregó datos, escríbenos y los eliminaremos.
      </p>
    ),
  },
  {
    id: 'almacenamiento', titulo: 'Cookies y almacenamiento en tu dispositivo',
    contenido: (
      <>
        <p>No usamos cookies de publicidad ni de seguimiento de terceros. La app guarda en tu dispositivo, mediante el almacenamiento local del navegador, solo lo necesario para funcionar:</p>
        <ul>
          <li>Tu <strong>sesión</strong> (un token de acceso y tus datos básicos) para que no tengas que ingresar en cada visita; se borra al cerrar sesión.</li>
          <li>Tu preferencia de <strong>tema</strong> (claro, oscuro o del sistema).</li>
          <li>Archivos de la aplicación en caché (PWA) para que cargue más rápido y se pueda instalar. No se guardan tus datos personales de la API en esa caché.</li>
        </ul>
        <p>Si usas «Continuar con Google», Google puede instalar sus propias cookies técnicas durante ese inicio de sesión. Puedes borrar el almacenamiento desde la configuración de tu navegador; si lo haces, tendrás que iniciar sesión de nuevo.</p>
      </>
    ),
  },
  {
    id: 'cambios', titulo: 'Cambios a esta política',
    contenido: (
      <p>
        Podemos actualizar esta política por cambios normativos o del servicio. La versión y la fecha de vigencia aparecen arriba. Cuando el cambio sea
        sustancial, te lo informaremos y te pediremos aceptar la nueva versión; las versiones anteriores que aceptaste quedan registradas.
      </p>
    ),
  },
  {
    id: 'contacto', titulo: 'Contacto y autoridad de control',
    contenido: (
      <>
        <p>Canal de datos personales: <Dato de="correoDatos" />. Atención: <Dato de="horarioAtencion" />.</p>
        <p>Autoridad de protección de datos: Superintendencia de Industria y Comercio (SIC), <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">www.sic.gov.co<span className="pc-sr"> (se abre en otra pestaña)</span></a>.</p>
      </>
    ),
  },
]

export default function Privacidad() {
  return (
    <LegalPagina
      titulo="Política de Tratamiento de Datos Personales"
      documento="privacidad"
      resumen="Qué datos tuyos y de tu mascota usamos, para qué, con quién los compartimos y cómo puedes conocerlos, corregirlos o pedir que los borremos."
      secciones={SECCIONES}
      otro={{ to: '/terminos', texto: 'Leer también los Términos y Condiciones' }}
    />
  )
}
