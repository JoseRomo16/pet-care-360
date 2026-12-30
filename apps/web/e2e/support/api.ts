import { nombreFestivo } from '../../../api/src/utils/festivos.js'
import { API_URL, WEB_URL } from './entorno'
import { activacionDe, invitacionDe } from './correo'
import { concederConsentimientos, sql } from './bd'
import type { Propietario } from './datos'

async function llamar<T>(metodo: string, ruta: string, opciones: { body?: unknown; token?: string } = {}): Promise<T> {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}) },
    body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body),
  })
  const json = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${JSON.stringify(json)}`)
  return json as T
}

/** Registro + activación por el correo real (Mailpit) + inicio de sesión. Solo para preparar escenarios. */
export async function clienteActivo(p: Propietario): Promise<{ token: string; id_usuario: number }> {
  await llamar('POST', '/auth/register', {
    body: {
      tipo_documento: 'CC', numero_documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, correo: p.correo,
      telefono: p.celular, direccion: p.direccion, ciudad: p.ciudad, contrasena: p.contrasena,
      autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
    },
  })
  const enlace = await activacionDe(p.correo)
  const token = new URL(enlace, WEB_URL).searchParams.get('token')
  await llamar('POST', '/auth/activar', { body: { token, contrasena: p.contrasena } })
  const r = await llamar<{ token: string; usuario: { id_usuario: number } }>('POST', '/auth/login', { body: { correo: p.correo, contrasena: p.contrasena } })
  return { token: r.token, id_usuario: r.usuario.id_usuario }
}

export async function registrarMascota(token: string, nombre: string): Promise<number> {
  await llamar('POST', '/consentimientos', { token, body: { tipos: ['datos_mascota'], origen: 'mascota' } })
  const m = await llamar<{ id_mascota: number }>('POST', '/mascotas', { token, body: { nombre, especie: 'Canino', sexo: 'M' } })
  return m.id_mascota
}

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
const sumarDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/**
 * El `dias`-ésimo día ATENDIBLE después de hoy (zona del negocio, 'YYYY-MM-DD'): los festivos no cuentan, porque la API
 * no agenda en ellos (DIA_SIN_ATENCION). Los domingos sí se atienden. Contar días atendibles, y no solo saltar el festivo,
 * mantiene distintos a dos valores distintos (si 14 y 15 cayeran ambos el 12 de enero, dos pruebas chocarían en la agenda
 * del mismo profesional). Sin festivos en el camino da hoy + `dias`. `hoy` solo lo cambia la prueba que simula el calendario.
 */
export function diaFuturo(dias: number, hoy: string = hoyBogota()): string {
  let dia = hoy
  for (let atendibles = 0; atendibles < dias; ) {
    dia = sumarDias(dia, 1)
    if (!nombreFestivo(dia)) atendibles += 1
  }
  return dia
}

type Hueco = { fecha: string; hora_inicio: string }
const HORAS_ALTERNAS = ['09:00', '11:00', '14:00', '16:00', '08:00']

/**
 * Crea una visita en un hueco REAL: pide el día y la hora indicados y, si la API dice que ya está ocupado (un reintento o una
 * segunda corrida sobre la misma base), prueba otras horas de ese día y luego los días atendibles siguientes. Con `horaFija`
 * solo cambia de día. La propia API decide qué está libre: no hay carrera entre consultar y reservar.
 */
async function enHuecoLibre<T>(pedido: Hueco, horaFija: boolean, crear: (h: Hueco) => Promise<T>): Promise<T & Hueco> {
  const horas = horaFija ? [pedido.hora_inicio] : [pedido.hora_inicio, ...HORAS_ALTERNAS.filter((h) => h !== pedido.hora_inicio)]
  let fecha = pedido.fecha
  for (let dia = 0; dia < 20; dia += 1) {
    for (const hora_inicio of horas) {
      try {
        return { ...(await crear({ fecha, hora_inicio })), fecha, hora_inicio }
      } catch (e) {
        if (!(e instanceof Error) || !e.message.includes('CITA_SOLAPADA')) throw e
      }
    }
    fecha = diaFuturo(1, fecha)
  }
  throw new Error(`Sin huecos libres desde ${pedido.fecha}`)
}

/** Compra un plan por la API con la pasarela simulada y lo aprueba; devuelve el id de la suscripción. */
export async function comprarPlan(token: string, idMascota: number, idPlan = 1): Promise<number> {
  const c = await llamar<{ pago: { referencia: string } }>('POST', '/pagos/checkout', { token, body: { id_mascota: idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' } })
  await llamar('POST', `/pagos/${c.pago.referencia}/simular`, { token, body: { resultado: 'aprobado' } })
  const subs = await llamar<{ id_suscripcion: number; id_mascota: number; estado: string }[]>('GET', '/suscripciones', { token })
  return subs.filter((s) => s.id_mascota === idMascota && s.estado === 'Activa').at(-1)!.id_suscripcion
}

/** Cita cubierta por el plan (consume un uso). */
export async function agendarConPlan(token: string, d: { id_mascota: number; id_suscripcion: number; id_servicio: number; id_personal: number; fecha: string; hora_inicio: string }, horaFija = false): Promise<number> {
  const c = await enHuecoLibre(d, horaFija, (h) => llamar<{ id_cita: number }>('POST', '/citas', { token, body: { ...d, ...h } }))
  return c.id_cita
}

/** Cita pagada individualmente: checkout + aprobación simulada. Devuelve ids de cita y referencia del pago. */
export async function pagarCita(token: string, d: { id_mascota: number; id_servicio: number; id_personal: number; fecha: string; hora_inicio: string }, horaFija = false) {
  const c = await enHuecoLibre(d, horaFija, (h) => llamar<{ cita: { id_cita: number }; pago: { referencia: string } }>('POST', '/pagos/checkout-cita', { token, body: { ...d, ...h, medio_pago: 'Tarjeta' } }))
  await llamar('POST', `/pagos/${c.pago.referencia}/simular`, { token, body: { resultado: 'aprobado' } })
  return { idCita: c.cita.id_cita, referencia: c.pago.referencia, fecha: c.fecha }
}

/** Reserva una cita por pagar (pasarela simulada) y NO aprueba el pago: queda «Pendiente de pago». */
export async function reservarSinPagar(token: string, d: { id_mascota: number; id_servicio: number; id_personal: number; fecha: string; hora_inicio: string; observaciones?: string }, horaFija = false) {
  const c = await enHuecoLibre(d, horaFija, (h) => llamar<{ cita: { id_cita: number }; pago: { referencia: string } }>('POST', '/pagos/checkout-cita', { token, body: { ...d, ...h, medio_pago: 'Tarjeta' } }))
  return { idCita: c.cita.id_cita, referencia: c.pago.referencia, fecha: c.fecha }
}

/** Inicia la compra de un plan (pasarela simulada) y NO aprueba el pago: queda «Pendiente». Devuelve la referencia. */
export async function iniciarCompraPlan(token: string, idMascota: number, idPlan = 1): Promise<string> {
  const c = await llamar<{ pago: { referencia: string } }>('POST', '/pagos/checkout', { token, body: { id_mascota: idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' } })
  return c.pago.referencia
}

/** El administrador crea un profesional con cuenta: queda pendiente y su invitación llega por correo (sin contraseña). */
export async function profesionalInvitado(p: Propietario): Promise<void> {
  const admin = await llamar<{ token: string }>('POST', '/auth/login', { body: { correo: 'admin@petcare360.co', contrasena: 'Admin123*' } })
  await llamar('POST', '/personal', {
    token: admin.token,
    body: {
      numero_documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, cargo: 'Estilista', telefono: p.celular, correo: p.correo,
      cuenta: { direccion: p.direccion, ciudad: p.ciudad, autoriza_datos: true },
    },
  })
}

/**
 * Un veterinario nuevo con la cuenta ya ACTIVADA (invitación por correo y contraseña propia) y con los consentimientos legales
 * aceptados, para que entre directo a su agenda. Desde ese momento puede recibir visitas de cualquiera: la prueba que lo crea lo retira al terminar (`retirarProfesional`). Devuelve su id_personal.
 */
export async function veterinarioActivo(p: Propietario): Promise<number> {
  const admin = await llamar<{ token: string }>('POST', '/auth/login', { body: { correo: 'admin@petcare360.co', contrasena: 'Admin123*' } })
  const r = await llamar<{ id_personal: number }>('POST', '/personal', {
    token: admin.token,
    body: {
      numero_documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, cargo: 'Médico veterinario', tarjeta_profesional: `TP-${p.documento}`,
      telefono: p.celular, correo: p.correo, cuenta: { direccion: p.direccion, ciudad: p.ciudad, autoriza_datos: true },
    },
  })
  const token = new URL(await invitacionDe(p.correo), WEB_URL).searchParams.get('token')
  await llamar('POST', '/auth/activar', { body: { token, contrasena: p.contrasena } })
  const [u] = await sql<{ id_usuario: number }>('SELECT id_usuario FROM personal WHERE id_personal = $1', [r.id_personal])
  await concederConsentimientos(u.id_usuario)
  return r.id_personal
}
