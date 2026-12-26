// Catálogo de la portada: pinta primero la copia estática (valores oficiales de apps/api/db/seed.sql),
// pide /catalogo/publico a la API y, si responde, reemplaza el contenido. La portada NUNCA depende
// de la API para renderizar. Último resultado en localStorage para cuando la API no responda.
import { useEffect, useState } from 'react'
import { config } from '../lib/config'

export interface ServicioVista { id: string; nombre: string; texto: string; min: number; precio: string; quien: string }
export interface PlanVista { id: string; nombre: string; precio: string; vigencia: string; destacado?: boolean; incluye: string[] }
export interface CatalogoVista { servicios: ServicioVista[]; planes: PlanVista[] }

export const SERVICIOS_BASE: ServicioVista[] = [
  { id: 'consulta', nombre: 'Consulta general', texto: 'Valoración médica en tu casa.', min: 40, precio: '$ 60.000', quien: 'Médico veterinario' },
  { id: 'vacunacion', nombre: 'Vacunación', texto: 'Aplicación de vacuna con carné.', min: 20, precio: '$ 45.000', quien: 'Médico veterinario' },
  { id: 'bano', nombre: 'Baño y peluquería', texto: 'Baño, secado y corte.', min: 60, precio: '$ 50.000', quien: 'Estilista' },
  { id: 'desparasitacion', nombre: 'Desparasitación', texto: 'Desparasitación interna y externa.', min: 20, precio: '$ 35.000', quien: 'Médico veterinario' },
]

export const PLANES_BASE: PlanVista[] = [
  { id: 'basico', nombre: 'Plan Básico', precio: '$ 90.000', vigencia: '30 días', incluye: ['Consulta general × 1', 'Baño y peluquería × 1'] },
  {
    id: 'integral', nombre: 'Plan Integral', precio: '$ 240.000', vigencia: '90 días', destacado: true,
    incluye: ['Consulta general × 3', 'Vacunación × 2', 'Baño y peluquería × 3', 'Desparasitación × 1'],
  },
]

const BASE: CatalogoVista = { servicios: SERVICIOS_BASE, planes: PLANES_BASE }

interface RespServicio { id_servicio: number; nombre: string; descripcion: string | null; duracion_min: number; precio_base: number; requiere_veterinario: boolean }
interface RespPlan {
  id_plan: number; nombre: string; precio: number; vigencia_dias: number
  servicios: { nombre: string; cantidad_incluida: number }[]
}
interface Respuesta { servicios: RespServicio[]; planes: RespPlan[]; actualizado_en: string }

const cop = (n: number) => `$ ${new Intl.NumberFormat('es-CO').format(n)}`

function esRespuesta(x: unknown): x is Respuesta {
  const r = x as Respuesta | null
  return !!r && Array.isArray(r.servicios) && Array.isArray(r.planes) && typeof r.actualizado_en === 'string'
}

function aVista(r: Respuesta): CatalogoVista {
  const planes = r.planes.map((p, i, todos) => ({
    id: `p${p.id_plan}`, nombre: p.nombre, precio: cop(p.precio), vigencia: `${p.vigencia_dias} días`,
    destacado: todos.length > 1 && i === todos.length - 1,
    incluye: p.servicios.map((s) => `${s.nombre} × ${s.cantidad_incluida}`),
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
          setGuardadoEl(new Date(c.actualizado_en).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }))
        }
      })
      .finally(() => { window.clearTimeout(aviso); if (!ctl.signal.aborted) setArrancando(false) })
    return () => { ctl.abort(); window.clearTimeout(aviso) }
  }, [])

  return { catalogo, arrancando, guardadoEl }
}
