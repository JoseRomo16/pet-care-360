import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { normalizarCiudad } from '../utils/ciudades.js';
import { revisarAmbienteWompi } from './wompi.js';

dotenv.config();

function required(name, fallback = undefined) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Falta la variable de entorno requerida: ${name}`);
  }
  return value;
}

const DEV_SECRET_DEFAULT = 'dev-secret-no-usar-en-produccion';
const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

const jwtSecret = required('JWT_SECRET', DEV_SECRET_DEFAULT);

// En producción el secreto nunca puede ser el valor por defecto ni ser débil.
if (isProd) {
  if (jwtSecret === DEV_SECRET_DEFAULT) {
    throw new Error('JWT_SECRET no puede usar el valor por defecto en producción');
  }
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres en producción');
  }
  if ((process.env.CORS_ORIGIN ?? '*') === '*') {
    throw new Error('CORS_ORIGIN no puede ser "*" en producción; use una lista blanca');
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL es obligatoria en producción');
  }
  if (process.env.CRON_SECRET && process.env.CRON_SECRET.length < 32) {
    throw new Error('CRON_SECRET debe tener al menos 32 caracteres en producción');
  }
  if (process.env.DATABASE_SSL === 'disable') {
    throw new Error('DATABASE_SSL=disable no está permitido en producción');
  }
}

// SSL hacia PostgreSQL: obligatorio en producción; opcional fuera (DATABASE_SSL=require).
const dbSsl = isProd || process.env.DATABASE_SSL === 'require';
// Certificado CA del proveedor (PEM), obligatorio cuando hay SSL: siempre se verifica
// la identidad del servidor. Se toma de DATABASE_CA_CERT (texto; admite "\n" escapados
// para paneles que no aceptan multilínea) o de DATABASE_CA_CERT_FILE (ruta, para
// scripts locales como las migraciones).
let dbCaCert;
if (process.env.DATABASE_CA_CERT) {
  dbCaCert = process.env.DATABASE_CA_CERT.replace(/\\n/g, '\n');
} else if (process.env.DATABASE_CA_CERT_FILE) {
  dbCaCert = readFileSync(process.env.DATABASE_CA_CERT_FILE, 'utf8');
}
if (dbSsl && !dbCaCert) {
  throw new Error('Con SSL activo se requiere DATABASE_CA_CERT o DATABASE_CA_CERT_FILE (certificado CA del proveedor)');
}

// Pagos. «simulada» solo existe fuera de producción; en producción se exige Wompi completo.
const pagosProveedor = (process.env.PAGOS_PROVEEDOR || (isProd ? '' : 'simulada')).toLowerCase();
if (!['simulada', 'wompi'].includes(pagosProveedor)) {
  throw new Error('PAGOS_PROVEEDOR debe ser "simulada" (solo desarrollo) o "wompi"');
}
if (isProd && pagosProveedor !== 'wompi') {
  throw new Error('En producción PAGOS_PROVEEDOR debe ser "wompi" (el proveedor simulado está deshabilitado)');
}
if (pagosProveedor === 'wompi') {
  for (const k of ['WOMPI_PUBLIC_KEY', 'WOMPI_PRIVATE_KEY', 'WOMPI_EVENTS_SECRET', 'WOMPI_INTEGRITY_SECRET']) {
    if (!process.env[k]) throw new Error(`Con PAGOS_PROVEEDOR=wompi falta la variable ${k}`);
  }
  revisarAmbienteWompi(process.env);
  if (isProd && !process.env.APP_URL) throw new Error('APP_URL es obligatoria en producción para el retorno de Wompi');
}

/** Entero >= 0 desde el entorno (0 es válido: apaga la regla). Vacío o ausente = valor por defecto. */
function enteroNoNegativo(nombre, porDefecto) {
  const crudo = process.env[nombre];
  if (crudo === undefined || crudo.trim() === '') return porDefecto;
  const n = Number(crudo);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${nombre} debe ser un número entero de minutos (0 o más)`);
  return n;
}

/** Entero >= `minimo` desde una variable de entorno (vacía = valor por defecto). Un valor inválido detiene el arranque. */
function enteroEn(nombre, porDefecto, minimo = 0) {
  const crudo = process.env[nombre];
  if (crudo === undefined || crudo.trim() === '') return porDefecto;
  const n = Number(crudo);
  if (!Number.isInteger(n) || n < minimo) throw new Error(`${nombre} debe ser un número entero (${minimo} o más)`);
  return n;
}

/** Lista de ciudades de cobertura (coma-separada), sin vacíos ni repetidas (sin distinguir mayúsculas, tildes ni espacios). */
function ciudadesDeCobertura(crudo) {
  const vistas = new Set();
  const lista = [];
  for (const c of String(crudo ?? '').split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean)) {
    const clave = normalizarCiudad(c);
    if (!vistas.has(clave)) { vistas.add(clave); lista.push(c); }
  }
  if (lista.length === 0) throw new Error('CIUDADES_COBERTURA debe tener al menos una ciudad (por ejemplo: Pasto)');
  return lista;
}

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL', 'postgres://petcare:petcare@localhost:5432/petcare360'),
  dbSsl,
  dbCaCert,
  // Serverless: cada instancia mantiene pocas conexiones (el pooler de Supabase multiplexa).
  dbPoolMax: Number(process.env.DB_POOL_MAX ?? (isProd ? 3 : 10)),
  jwtSecret,
  jwtExpires: process.env.JWT_EXPIRES ?? '1d',
  // Caché en memoria del estado de sesión (rol, estado, versión) por usuario. 0 = sin caché.
  // Compromiso: en varias instancias, un cambio hecho en otra se nota como mucho tras este TTL.
  sesionCacheTtlMs: Number(process.env.SESION_CACHE_TTL_MS ?? 30000),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
  // Lista blanca de orígenes CORS (coma-separada). "*" solo permitido fuera de producción.
  corsOrigins: (process.env.CORS_ORIGIN ?? '*').split(',').map((s) => s.trim()).filter(Boolean),
  // Cabecera que el proxy usa para indicar el esquema original (HTTPS).
  trustProxy: process.env.TRUST_PROXY ?? (isProd ? '1' : 'false'),
  // «Continuar con Google»: sin ID de cliente, la función queda desactivada.
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  // URL pública de la web: base de los enlaces que van en los correos.
  appUrl: (process.env.APP_URL || (isProd ? '' : 'http://localhost:5173')).replace(/\/+$/, ''),
  // Correo saliente (SMTP). Sin SMTP_HOST, en desarrollo se escribe en apps/api/.mail-outbox/.
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : Number(process.env.SMTP_PORT) === 465,
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
  },
  pagos: {
    proveedor: pagosProveedor,
    // Pagos de PRUEBA: proveedor simulado o llaves de sandbox de Wompi (pub_test_…). Finanzas solo muestra los del modo activo.
    modoPrueba: pagosProveedor === 'simulada' || (process.env.WOMPI_PUBLIC_KEY ?? '').startsWith('pub_test_'),
    wompi: {
      publicKey: process.env.WOMPI_PUBLIC_KEY ?? '',
      privateKey: process.env.WOMPI_PRIVATE_KEY ?? '',
      eventsSecret: process.env.WOMPI_EVENTS_SECRET ?? '',
      integritySecret: process.env.WOMPI_INTEGRITY_SECRET ?? '',
      // Minutos de vigencia del enlace de pago (después, el pago queda «Rechazado» por expiración).
      expiraMin: Number(process.env.PAGOS_EXPIRA_MIN || 60),
    },
  },
  // Secreto del planificador de recordatorios (POST /api/v1/internal/recordatorios). Vacío = apagado.
  // Antelación mínima (minutos) para reprogramar una cita: con menos tiempo ya no se permite.
  citaReprogramarAntelacionMin: Number(process.env.CITA_REPROGRAMAR_ANTELACION_MIN || 120),
  // Antelación mínima (minutos) para que el CLIENTE cancele una cita; con menos tiempo ya no puede (CANCELACION_TARDIA).
  citaCancelarAntelacionMin: Number(process.env.CITA_CANCELAR_ANTELACION_MIN || 120),
  // Minutos de espera tras la hora de inicio antes de que el profesional pueda marcar «No atendida» (cliente ausente).
  citaNoAtendidaEsperaMin: Number(process.env.CITA_NO_ATENDIDA_ESPERA_MIN || 15),
  // Cobertura (informe QA P1-4): ciudades donde se presta el servicio. Añadir una ciudad es cambiar esta variable, no el código.
  ciudadesCobertura: ciudadesDeCobertura(process.env.CIUDADES_COBERTURA || 'Pasto'),
  // Anticipación mínima (minutos) para reservar una visita (informe QA §6.1). Solo el administrador puede saltársela.
  citaAntelacionMin: enteroNoNegativo('CITA_ANTELACION_MIN', 120),
  // Traslado (minutos) entre el fin de una visita y el inicio de la siguiente del MISMO profesional (informe QA §6.4).
  citaTrasladoMin: enteroNoNegativo('CITA_TRASLADO_MIN', 30),
  // Política de inasistencia (informe QA §6.2): «Realizada» desde la hora de inicio, «No atendida» solo tras la espera y con
  // nota, y el cliente ausente CONSUME el uso o el pago. ACTIVA por defecto (también en producción);
  // POLITICA_NO_ATENDIDA_ACTIVA=false queda solo como interruptor de emergencia (vuelve al comportamiento anterior).
  politicaNoAtendidaActiva: (process.env.POLITICA_NO_ATENDIDA_ACTIVA ?? 'true').trim().toLowerCase() !== 'false',
  // Correo opcional al que se avisa cuando hay que devolver un uso de un plan ya vencido. Vacío = no se envía.
  adminAvisosCorreo: (process.env.ADMIN_AVISOS_CORREO ?? '').trim(),
  cronSecret: process.env.CRON_SECRET ?? '',
  // Remitente de TODOS los correos. En producción debe ser un remitente verificado en el proveedor (Brevo).
  mailFrom: process.env.MAIL_FROM || 'PetCare 360° <no-responder@petcare360.local>',
  // Buzón de soporte: recibe los avisos de «Necesito ayuda» y es el «responder a» de los correos que
  // salen hacia clientes, para que su contestación llegue ahí. Vacío = sin «responder a» ni avisos.
  soporte: {
    correo: (process.env.SOPORTE_CORREO ?? '').trim(),
    nombre: (process.env.SOPORTE_NOMBRE ?? '').trim() || 'PetCare 360 Soporte',
  },
  // «Necesito ayuda» (solicitudes de clientes y profesionales). Todos los topes se ajustan por variable, sin tocar código.
  ayuda: {
    // Solicitudes de ayuda en general: cuántas sin cerrar y cuántas nuevas en 24 horas, por persona.
    maxAbiertas: enteroEn('AYUDA_MAX_ABIERTAS', 3, 1),
    maxNuevasDia: enteroEn('AYUDA_MAX_NUEVAS_DIA', 5, 1),
    // «Mis datos personales» (consultas y reclamos de la Ley 1581) tiene sus propios topes, más altos: un reclamo no se
    // puede quedar sin canal. Al alcanzarlos se muestra el correo de soporte como alternativa.
    datosMaxAbiertas: enteroEn('AYUDA_DATOS_MAX_ABIERTAS', 10, 1),
    datosMaxNuevasDia: enteroEn('AYUDA_DATOS_MAX_NUEVAS_DIA', 10, 1),
    // Mensajes de la persona: por solicitud y por persona en 24 horas.
    maxMensajesSolicitud: enteroEn('AYUDA_MAX_MENSAJES_SOLICITUD', 20, 1),
    maxMensajesDia: enteroEn('AYUDA_MAX_MENSAJES_DIA', 30, 1),
    // Peticiones de envío por IP en 15 minutos (el administrador no cuenta).
    ipMax: enteroEn('AYUDA_LIMITE_IP_MAX', 10, 1),
    // Avisos por correo al buzón de soporte por hora: el sobrante queda en la bandeja, sin correo (cupo diario del proveedor).
    avisosMaxHora: enteroEn('AYUDA_AVISOS_MAX_HORA', 30, 1),
    // Una solicitud RESPONDIDA que la persona no contesta en tantos días se cierra sola (0 = no se cierra sola).
    // «Mis datos personales» nunca se cierra sola.
    autocierreDias: enteroEn('AYUDA_AUTOCIERRE_DIAS', 14, 0),
    // Retención: meses que se guardan las solicitudes CERRADAS antes de borrarlas. 0 / vacío = NO se borra nada (apagado).
    // Los plazos concretos los define el propietario con su abogado; no hay valor por defecto a propósito.
    retencionMeses: enteroEn('AYUDA_RETENCION_MESES', 0, 0),
    retencionDatosMeses: enteroEn('AYUDA_RETENCION_DATOS_MESES', 0, 0),
  },
};
