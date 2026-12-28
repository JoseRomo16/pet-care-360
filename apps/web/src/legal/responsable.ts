/**
 * Datos del Responsable del Tratamiento y versión de los documentos legales.
 *
 * ÚNICO lugar donde se escriben los datos de la empresa. Todo lo que dice «POR COMPLETAR»
 * debe reemplazarse por el dato real ANTES de publicar: ninguno se inventó. Mientras queden
 * pendientes, las páginas /privacidad y /terminos los muestran resaltados (con un aviso discreto que
 * los enumera) y `LEGAL_COMPLETO` es false; en desarrollo la app los lista en la consola. Es solo una
 * advertencia: no bloquea el despliegue.
 *
 * Los textos son BORRADORES redactados sin asesoría jurídica: debe revisarlos un abogado
 * antes del lanzamiento (Ley 1581 de 2012, Decreto 1377 de 2013, Ley 1480 de 2011).
 */
const P = 'POR COMPLETAR'

export const RESPONSABLE = {
  /** Marca comercial (así se muestra al usuario). */
  marca: 'PetCare 360°',
  razonSocial: `${P}: razón social completa`,
  nit: `${P}: NIT con dígito de verificación`,
  domicilio: `${P}: dirección y ciudad del domicilio principal`,
  /** Correo del canal de atención de consultas, reclamos y derechos del titular. */
  correoDatos: 'petcare360.soporte@gmail.com',
  /** Correo de soporte general (el mismo; coincide con CONTACTO.correo de landing/contacto.ts). */
  correoSoporte: 'petcare360.soporte@gmail.com',
  telefono: `${P}: teléfono o WhatsApp de atención`,
  horarioAtencion: `${P}: horario de atención`,
  /** Registro Nacional de Bases de Datos (RNBD) ante la Superintendencia de Industria y Comercio, si aplica. */
  registroRNBD: `${P}: inscripción en el RNBD de la SIC (o indicar que no es obligatoria)`,
  /** Cargo o área que atiende las solicitudes de datos personales. */
  areaDatos: 'Soporte PetCare 360',
  /**
   * Ciudad cuyos jueces conocen las controversias. En la página va SOLO «Pasto, Nariño».
   * Nota interna (NO mostrar): decisión del negocio, pendiente de revisión del abogado antes de abrir al público.
   */
  ciudadJurisdiccion: 'Pasto, Nariño',
  /** Ciudades o zonas donde se presta el servicio a domicilio (debe coincidir con CIUDADES_COBERTURA de la API). */
  zonasCobertura: 'Pasto, Nariño',
  /** Pasarela de pagos. */
  pasarelaPagos: 'Wompi',
  /** Proveedor del correo transaccional. */
  proveedorCorreo: 'Brevo',
} as const

/**
 * Versión vigente de cada documento (fecha propia: cambiar los Términos no cambia la fecha de la Política de datos).
 * `terminos` debe coincidir con apps/api/src/modules/consentimientos/versiones.js.
 */
export const VERSIONES_LEGALES = {
  terminos: { version: '2026-12-28', vigencia: '28 de diciembre de 2026' },
  privacidad: { version: '2026-12-28', vigencia: '28 de diciembre de 2026' },
} as const

export const esPendiente = (valor: string) => valor.startsWith(P)

export const PENDIENTES = Object.entries(RESPONSABLE)
  .filter(([, v]) => esPendiente(v))
  .map(([k]) => k)

/** Nombre legible de cada dato del responsable (para avisar cuáles faltan). */
export const ETIQUETAS_RESPONSABLE: Record<keyof typeof RESPONSABLE, string> = {
  marca: 'marca', razonSocial: 'razón social', nit: 'NIT', domicilio: 'domicilio', correoDatos: 'correo de datos personales',
  correoSoporte: 'correo de soporte', telefono: 'teléfono', horarioAtencion: 'horario de atención',
  registroRNBD: 'registro en el RNBD', areaDatos: 'área responsable de datos', ciudadJurisdiccion: 'ciudad de jurisdicción',
  zonasCobertura: 'zonas de cobertura', pasarelaPagos: 'pasarela de pagos', proveedorCorreo: 'proveedor de correo',
}

/** Datos pendientes con su nombre legible: «razón social, NIT, domicilio…». */
export const PENDIENTES_LEGIBLES = PENDIENTES.map((k) => ETIQUETAS_RESPONSABLE[k as keyof typeof RESPONSABLE])

/** Solo es una ADVERTENCIA: no bloquea el despliegue ni el uso de la app. */
export const LEGAL_COMPLETO = PENDIENTES.length === 0
