/**
 * Datos del Responsable del Tratamiento y versión de los documentos legales.
 *
 * ÚNICO lugar donde se escriben los datos de la empresa. Todo lo que dice «POR COMPLETAR»
 * debe reemplazarse por el dato real ANTES de publicar: ninguno se inventó. Mientras queden
 * pendientes, las páginas /privacidad y /terminos los muestran resaltados y
 * `LEGAL_COMPLETO` es false (la app los lista en consola en desarrollo).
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
  correoDatos: `${P}: correo para ejercer derechos (habeas data)`,
  /** Correo de soporte general (puede ser el mismo). */
  correoSoporte: `${P}: correo de soporte`,
  telefono: `${P}: teléfono o WhatsApp de atención`,
  horarioAtencion: `${P}: horario de atención`,
  /** Registro Nacional de Bases de Datos (RNBD) ante la Superintendencia de Industria y Comercio, si aplica. */
  registroRNBD: `${P}: inscripción en el RNBD de la SIC (o indicar que no es obligatoria)`,
  /** Cargo o área que atiende las solicitudes de datos personales. */
  areaDatos: `${P}: persona o área responsable de datos personales`,
  /** Ciudad cuyos jueces conocen las controversias. */
  ciudadJurisdiccion: `${P}: ciudad de jurisdicción`,
  /** Ciudades o zonas donde se presta el servicio a domicilio. */
  zonasCobertura: `${P}: ciudades o zonas de cobertura`,
  /** Política comercial de cancelación y no-show (plazo en horas y cargo, si aplica). */
  politicaCancelacion: `${P}: plazo de cancelación sin cargo y cargo por inasistencia`,
  /** Pasarela de pagos elegida (la agrega el equipo de pagos al integrarla). */
  pasarelaPagos: `${P}: nombre de la pasarela de pagos`,
  /** Proveedor del correo transaccional. */
  proveedorCorreo: `${P}: proveedor de correo (p. ej., el servicio SMTP contratado)`,
} as const

/**
 * Versión vigente de cada documento (fecha propia: cambiar los Términos no cambia la fecha de la Política de datos).
 * `terminos` debe coincidir con apps/api/src/modules/consentimientos/versiones.js.
 */
export const VERSIONES_LEGALES = {
  terminos: { version: '2026-12-27', vigencia: '27 de diciembre de 2026' },
  privacidad: { version: '2026-12-21', vigencia: '21 de diciembre de 2026' },
} as const

export const esPendiente = (valor: string) => valor.startsWith(P)

export const PENDIENTES = Object.entries(RESPONSABLE)
  .filter(([, v]) => esPendiente(v))
  .map(([k]) => k)

export const LEGAL_COMPLETO = PENDIENTES.length === 0
