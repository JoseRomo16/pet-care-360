// Ciudades de cobertura: comparación tolerante (hay cuentas con la ciudad escrita a mano: «pasto», «PASTO »).
// Espejo de apps/api/src/utils/ciudades.js; apps/api/tests/cobertura.test.js comprueba que ambos resuelven igual.
// La lista de ciudades NO se escribe aquí: la API la entrega en GET /configuracion (CIUDADES_COBERTURA).

/** «  Pásto » → «pasto»: minúsculas, sin tildes y sin espacios. */
export function normalizarCiudad(valor: string | null | undefined): string {
  return String(valor ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, '')
}

/** Nombre oficial (el de la lista) de la ciudad que coincide con `valor`, o null si no está en la lista. */
export function buscarCiudad(valor: string | null | undefined, lista: readonly string[]): string | null {
  const clave = normalizarCiudad(valor)
  if (!clave) return null
  return lista.find((c) => normalizarCiudad(c) === clave) ?? null
}

/** ['Pasto'] → «Pasto»; ['Pasto', 'Ipiales'] → «Pasto e Ipiales»; tres o más: «A, B y C». */
export function listaLegible(lista: readonly string[]): string {
  if (lista.length <= 1) return lista[0] ?? ''
  const ultima = lista[lista.length - 1]
  const union = /^(i|hi)/i.test(ultima) ? 'e' : 'y'
  return `${lista.slice(0, -1).join(', ')} ${union} ${ultima}`
}

/** «Por ahora solo atendemos en Pasto» (mismo texto que la API). */
export const avisoSinCobertura = (lista: readonly string[]): string => `Por ahora solo atendemos en ${listaLegible(lista)}`
