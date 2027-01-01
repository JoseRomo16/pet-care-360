// Formato para Colombia (es-CO). Las fechas de calendario ('YYYY-MM-DD') se tratan como
// fechas locales, sin zona horaria, para no correrlas un día.

const ZONA = 'America/Bogota'

/** 'YYYY-MM-DD' → Date a mediodía UTC (estable para formatear el día en cualquier zona). */
export function fechaDeCalendario(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`)
}

/** Hoy en la zona del negocio, como 'YYYY-MM-DD'. */
export function hoyISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date())
}

/** Minutos desde la medianoche, ahora mismo en la zona del negocio. */
function minutosAhora(): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date()).split(':').map(Number)
  return h * 60 + m
}

/**
 * Primer día en que vale la pena buscar horarios: hoy, o mañana si ya no quedaría un cupo con la anticipación mínima
 * (la fija la API: `cita_antelacion_min` de GET /configuracion). La jornada es de 08:00 a 18:00 en franjas de 30 minutos y
 * la visita debe terminar antes del cierre, así que el último inicio posible depende de la duración del servicio.
 * Los festivos (`festivos` de GET /configuracion) no se proponen: se pasa al siguiente día en que sí se atiende.
 */
export function primerDiaAgendable(antelacionMin = 0, duracionMin = 20, festivos?: { fecha: string }[]): string {
  const ultimoInicio = Math.floor((18 * 60 - duracionMin) / 30) * 30
  return siguienteDiaAtendido(minutosAhora() + antelacionMin <= ultimoInicio ? hoyISO() : sumarDias(hoyISO(), 1), festivos)
}

/** El mismo día, o el siguiente que no sea festivo. */
export function siguienteDiaAtendido(iso: string, festivos: { fecha: string }[] = []): string {
  let dia = iso
  while (festivos.some((f) => f.fecha === dia)) dia = sumarDias(dia, 1)
  return dia
}

/** Suma días a una fecha de calendario. */
export function sumarDias(iso: string, dias: number): string {
  const d = fechaDeCalendario(iso)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...opts })
const fmtLarga = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const fmtCorta = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const fmtDiaSemana = fmt({ weekday: 'short' })
const fmtMes = fmt({ month: 'short' })

/** «sábado 2 de enero», siempre con el día y el número (sin «hoy» ni «mañana»). */
export const diaConNombre = (iso: string): string => fmtLarga.format(fechaDeCalendario(iso)).replace(',', '')

/** «martes 15 de octubre», o «hoy» / «mañana». */
export function fechaLarga(iso: string): string {
  const hoy = hoyISO()
  if (iso === hoy) return 'hoy'
  if (iso === sumarDias(hoy, 1)) return 'mañana'
  return fmtLarga.format(fechaDeCalendario(iso))
}

const fmtDiaISO = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA })

/** «15 oct 2026». Recibe una fecha de calendario o un instante, que se muestra con el día de Colombia (no el de UTC). */
export function fechaCorta(iso: string): string {
  const dia = iso.length > 10 ? fmtDiaISO.format(new Date(iso)) : iso
  // Se arma con las partes para evitar el «10 de may. de 2021» de es-CO.
  const p = Object.fromEntries(fmtCorta.formatToParts(fechaDeCalendario(dia)).map((x) => [x.type, x.value]))
  return `${p.day} ${String(p.month).replace('.', '')} ${p.year}`
}

/** Fecha para filas de lista: «hoy», «mañana» o «lun 14 dic». */
export function fechaFila(iso: string): string {
  const hoy = hoyISO()
  if (iso === hoy) return 'hoy'
  if (iso === sumarDias(hoy, 1)) return 'mañana'
  return `${diaSemanaCorto(iso)} ${diaDelMes(iso)} ${mesCorto(iso)}`
}

export function diaSemanaCorto(iso: string): string {
  return fmtDiaSemana.format(fechaDeCalendario(iso)).replace('.', '')
}

export function mesCorto(iso: string): string {
  return fmtMes.format(fechaDeCalendario(iso)).replace('.', '')
}

export function diaDelMes(iso: string): number {
  return fechaDeCalendario(iso).getUTCDate()
}

/** 'HH:MM:SS' → '9:30 a. m.' (formato 12 h usual en Colombia). */
export function hora(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  // Espacios de no separación: «10:40 a. m.» no se parte en dos líneas.
  const sufijo = h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')}\u00a0${sufijo}`
}

/** 'HH:MM:SS' → 'HH:MM'. */
export const hhmm = (h: string) => h.slice(0, 5)

const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export function dinero(valor: string | number): string {
  return cop.format(Number(valor))
}

/** Edad legible desde la fecha de nacimiento: «3 años», «8 meses». */
export function edad(nacimiento: string | null): string | null {
  if (!nacimiento) return null
  const n = fechaDeCalendario(nacimiento)
  const h = fechaDeCalendario(hoyISO())
  let meses = (h.getUTCFullYear() - n.getUTCFullYear()) * 12 + (h.getUTCMonth() - n.getUTCMonth())
  if (h.getUTCDate() < n.getUTCDate()) meses -= 1
  if (meses < 1) return 'menos de un mes'
  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`
  const anios = Math.floor(meses / 12)
  return `${anios} ${anios === 1 ? 'año' : 'años'}`
}

export function nombreCorto(nombres: string): string {
  return nombres.trim().split(/\s+/)[0] ?? nombres
}

export function iniciales(texto: string): string {
  return texto.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
}

/** 'HH:MM:SS' → { valor: '9:30', sufijo: 'a. m.' } para tipografía con jerarquía. */
export function horaPartes(hhmm: string): { valor: string; sufijo: string } {
  const [valor, ...resto] = hora(hhmm).split(/\s/)
  return { valor, sufijo: resto.join('\u00a0') }
}

const fmtHoraBogota = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Instante ISO-8601 → hora local de Bogotá, «9:15 a. m.». */
export function horaDeInstante(iso: string): string {
  return hora(fmtHoraBogota.format(new Date(iso)))
}

const numKg = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

/** 12.5 → «12,5 kg». */
export function pesoKg(kg: number): string {
  return `${numKg.format(kg)} kg`
}

/** Diferencia con signo explícito: «+0,4 kg», «−0,2 kg», «0 kg». */
export function difKg(dif: number): string {
  const r = Math.round(dif * 100) / 100
  if (r === 0) return '0 kg'
  return `${r > 0 ? '+' : '\u2212'}${numKg.format(Math.abs(r))} kg`
}

/** «11 nov», con el año si no es el actual («31 dic 2025»). */
export function fechaDiaMes(iso: string): string {
  const base = `${diaDelMes(iso)} ${mesCorto(iso)}`
  return iso.slice(0, 4) === hoyISO().slice(0, 4) ? base : `${base} ${iso.slice(0, 4)}`
}

/** Especie tal como se le muestra a la persona (la base guarda «Canino» y «Felino»). */
export const NOMBRE_ESPECIE: Record<string, string> = { Canino: 'Perro', Felino: 'Gato', Otro: 'Otra' }

/**
 * Fecha dentro de una frase: «hoy», «mañana» o «el sábado 2 de enero». «Hoy» y «mañana» no llevan «el»:
 * escribe `La visita sigue {elDia(fecha)}`, sin artículo delante.
 */
export function elDia(iso: string): string {
  const texto = fechaLarga(iso)
  return texto === 'hoy' || texto === 'mañana' ? texto : `el ${texto}`
}
