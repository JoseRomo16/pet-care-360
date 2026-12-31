import { useRef } from 'react'
import { pesoKg } from './format'

/**
 * Reglas del peso de una mascota, para la visita y para su ficha. Uso en un formulario:
 *
 *   const confirmarPeso = useConfirmarPeso()
 *   const peso = leerPeso(texto)              // { valor } · { error } · {} si va vacío
 *   const aviso = peso.error ?? (peso.valor !== undefined ? confirmarPeso(peso.valor, especie) : undefined)
 *   if (aviso) { setErrorPeso(aviso); return } // se muestra en el campo y se le da el foco
 *
 * Un peso imposible bloquea siempre. Uno poco común solo pide confirmar: al enviar otra vez el mismo valor, se guarda.
 * En el <input>: max={PESO_MAXIMO_KG}, min="0.01", step="0.01".
 */
export const PESO_MAXIMO_KG = 200

/** Valida el peso como la API: > 0, hasta el máximo y con 2 decimales como mucho. Acepta coma o punto. */
export function leerPeso(texto?: string): { valor?: number; error?: string } {
  if (!texto) return {}
  const limpio = texto.replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return { error: 'Escribe el peso en kilos, con hasta dos decimales (ej.: 12,5).' }
  const valor = Number(limpio)
  if (valor <= 0 || valor > PESO_MAXIMO_KG) return { error: `El peso debe ser mayor que 0 y de máximo ${PESO_MAXIMO_KG} kg.` }
  return { valor }
}

/** Rango habitual por especie (kg): fuera de él el dato es posible, pero conviene confirmarlo. */
const HABITUAL: Record<string, { min: number; max: number; de: string }> = {
  Canino: { min: 0.5, max: 80, de: 'un perro' },
  Felino: { min: 0.2, max: 12, de: 'un gato' },
  Otro: { min: 0, max: 50, de: 'esta mascota' },
}

export function avisoPesoPocoComun(kg: number, especie: string): string | undefined {
  const r = HABITUAL[especie] ?? HABITUAL.Otro
  if (kg >= r.min && kg <= r.max) return undefined
  return `${pesoKg(kg)} es un peso poco común para ${r.de}. Revísalo y, si es correcto, guarda de nuevo.`
}

/** Devuelve el aviso la primera vez; con el mismo peso (y especie) en el siguiente intento ya no avisa. */
export function useConfirmarPeso(): (kg: number, especie: string) => string | undefined {
  const avisado = useRef('')
  return (kg, especie) => {
    const clave = `${especie}:${kg}`
    if (avisado.current === clave) return undefined
    const aviso = avisoPesoPocoComun(kg, especie)
    avisado.current = aviso ? clave : ''
    return aviso
  }
}
