// Catálogo de la portada: pinta primero la copia estática (valores oficiales de apps/api/db/seed.sql),
// pide /catalogo/publico a la API y, si responde, reemplaza el contenido. La portada NUNCA depende
// de la API para renderizar. Último resultado en localStorage para cuando la API no responda.
import { useEffect, useState } from 'react'
import { config } from '../lib/config'

export interface ServicioVista { id: string; nombre: string; texto: string; min: number; precio: string; quien: string }
export interface PlanVista {
  id: string; nombre: string; precio: string; precioNum: number; vigencia: string; vigenciaDias: number
  /** 'Anual': pago único de 365 días; `base` es el id del plan por periodo del que es la versión anual. */
  periodo: 'Periodo' | 'Anual'; base?: string
  destacado?: boolean; incluye: string[]
  /** Lo que costarían las mismas atenciones una por una, y cuánto se ahorra (del catálogo, no escrito a mano). */
  valorPorSeparado: number; ahorro: number
}
export interface CatalogoVista { servicios: ServicioVista[]; planes: PlanVista[] }

export const SERVICIOS_BASE: ServicioVista[] = [
  { id: 'consulta', nombre: 'Consulta general', texto: 'Valoración médica en tu casa.', min: 40, precio: '$ 60.000', quien: 'Médico veterinario' },
  { id: 'vacunacion', nombre: 'Vacunación', texto: 'Aplicación de vacuna con carné.', min: 20, precio: '$ 45.000', quien: 'Médico veterinario' },
  { id: 'bano', nombre: 'Baño y peluquería', texto: 'Baño, secado y corte.', min: 60, precio: '$ 50.000', quien: 'Estilista' },
  { id: 'desparasitacion', nombre: 'Desparasitación', texto: 'Desparasitación interna y externa.', min: 20, precio: '$ 35.000', quien: 'Médico veterinario' },
]

const cop = (n: number) => `$ ${new Intl.NumberFormat('es-CO').format(n)}`
const PRECIO_SERVICIO: Record<string, number> = { 'Consulta general': 60000, 'Vacunación': 45000, 'Baño y peluquería': 50000, 'Desparasitación': 35000 }

function plan(id: string, nombre: string, precio: number, dias: number, items: [string, number][], extra: Partial<PlanVista> = {}): PlanVista {
  const valor = items.reduce((a, [n, q]) => a + PRECIO_SERVICIO[n] * q, 0)
  return {
    id, nombre, precio: cop(precio), precioNum: precio, vigencia: `${dias} días`, vigenciaDias: dias, periodo: 'Periodo',
    incluye: items.map(([n, q]) => `${n} × ${q}`), valorPorSeparado: valor, ahorro: Math.max(0, valor - precio), ...extra,
  }
}
const BASICO: [string, number][] = [['Consulta general', 1], ['Baño y peluquería', 1]]
const INTEGRAL: [string, number][] = [['Consulta general', 3], ['Vacunación', 2], ['Baño y peluquería', 3], ['Desparasitación', 1]]
const por = (items: [string, number][], k: number): [string, number][] => items.map(([n, q]) => [n, q * k])

// Copia estática del catálogo oficial (apps/api/db/seed.sql, migración 015). Los anuales son pago único,
// sin renovación automática: 12 veces el Básico y 4 veces el Integral con 15 % menos.
export const PLANES_BASE: PlanVista[] = [
  plan('basico', 'Plan Básico', 90000, 30, BASICO),
  plan('integral', 'Plan Integral', 330000, 90, INTEGRAL, { destacado: true }),
  plan('basico-anual', 'Plan Básico Anual', 918000, 365, por(BASICO, 12), { periodo: 'Anual', base: 'basico' }),
  plan('integral-anual', 'Plan Integral Anual', 1122000, 365, por(INTEGRAL, 4), { periodo: 'Anual', base: 'integral' }),
]

const BASE: CatalogoVista = { servicios: SERVICIOS_BASE, planes: PLANES_BASE }

interface RespServicio { id_servicio: number; nombre: string; descripcion: string | null; duracion_min: number; precio_base: number; requiere_veterinario: boolean }
interface RespPlan {
  id_plan: number; nombre: string; precio: number; vigencia_dias: number
  /** Ausentes en respuestas anteriores a la migración 015: se tratan como plan por periodo. */
  periodo?: 'Periodo' | 'Anual'; id_plan_base?: number | null
  valor_por_separado?: number; ahorro?: number
  servicios: { nombre: string; cantidad_incluida: number }[]
}
interface Respuesta { servicios: RespServicio[]; planes: RespPlan[]; actualizado_en: string }

function esRespuesta(x: unknown): x is Respuesta {
  const r = x as Respuesta | null
  return !!r && Array.isArray(r.servicios) && Array.isArray(r.planes) && typeof r.actualizado_en === 'string'
}

function aVista(r: Respuesta): CatalogoVista {
  const periodos = r.planes.filter((p) => p.periodo !== 'Anual')
  const masCaro = periodos.reduce<RespPlan | null>((m, p) => (!m || p.precio > m.precio ? p : m), null)
  const planes: PlanVista[] = r.planes.map((p) => ({
    id: `p${p.id_plan}`, nombre: p.nombre, precio: cop(p.precio), precioNum: p.precio,
    vigencia: `${p.vigencia_dias} días`, vigenciaDias: p.vigencia_dias,
    periodo: p.periodo === 'Anual' ? 'Anual' : 'Periodo', base: p.id_plan_base ? `p${p.id_plan_base}` : undefined,
    destacado: periodos.length > 1 && p === masCaro,
    incluye: p.servicios.map((s) => `${s.nombre} × ${s.cantidad_incluida}`),
    valorPorSeparado: p.valor_por_separado ?? 0, ahorro: p.ahorro ?? 0,
  }))
  return {
    servicios: r.servicios.map((s) => ({
      id: `s${s.id_servicio}`, nombre: s.nombre, texto: s.descripcion ?? '', min: s.duracion_min,
      precio: cop(s.precio_base), quien: s.requiere_veterinario ? 'Médico veterinario' : 'Estilista',
    })),
    planes,
  }
}

const CLAVE = 'petcare.catalogo.v1'
const ESPERA_AVISO_MS = 5000

function leerCache(): Respuesta | null {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    return esRespuesta(x) ? x : null
  } catch { return null }
}

export interface EstadoCatalogo {
  catalogo: CatalogoVista
  /** La API aún no responde tras 5 s: hay que avisar que puede tardar. */
  arrancando: boolean
  /** Fecha legible de los datos guardados, solo si lo que se muestra viene de la caché. */
  guardadoEl: string | null
}

export function useCatalogo(): EstadoCatalogo {
  const [catalogo, setCatalogo] = useState<CatalogoVista>(BASE)
  const [arrancando, setArrancando] = useState(false)
  const [guardadoEl, setGuardadoEl] = useState<string | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    const aviso = window.setTimeout(() => setArrancando(true), ESPERA_AVISO_MS)
    fetch(`${config.apiUrl}/catalogo/publico`, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((x: unknown) => {
        if (!esRespuesta(x) || x.servicios.length === 0) throw new Error('Respuesta inválida')
        setCatalogo(aVista(x))
        setGuardadoEl(null)
        try { localStorage.setItem(CLAVE, JSON.stringify(x)) } catch { /* almacenamiento no disponible */ }
      })
      .catch(() => {
        if (ctl.signal.aborted) return
        const c = leerCache()
        if (c && c.servicios.length > 0) {
          setCatalogo(aVista(c))
          setGuardadoEl(new Date(c.actualizado_en).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }))
        }
      })
      .finally(() => { window.clearTimeout(aviso); if (!ctl.signal.aborted) setArrancando(false) })
    return () => { ctl.abort(); window.clearTimeout(aviso) }
  }, [])

  return { catalogo, arrancando, guardadoEl }
}
