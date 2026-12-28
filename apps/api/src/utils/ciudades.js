// Ciudades de cobertura: comparación tolerante. Hay cuentas con la ciudad escrita a mano («pasto», «PASTO », «Pástó»),
// así que se compara sin distinguir mayúsculas, tildes ni espacios. Funciones puras: la lista de cobertura vive en
// `env.ciudadesCobertura` (CIUDADES_COBERTURA) y la usa `modules/citas/cobertura.js`. Espejo de apps/web/src/lib/ciudades.ts.

/** «  Pásto » → «pasto»: minúsculas, sin tildes y sin espacios. */
export function normalizarCiudad(valor) {
  return String(valor ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, '');
}

/** Nombre oficial (el de la lista) de la ciudad que coincide con `valor`, o null si no está en la lista. */
export function buscarCiudad(valor, lista) {
  const clave = normalizarCiudad(valor);
  if (!clave) return null;
  return lista.find((c) => normalizarCiudad(c) === clave) ?? null;
}

/** ['Pasto'] → «Pasto»; ['Pasto', 'Ipiales'] → «Pasto e Ipiales»; tres o más: «A, B y C». */
export function listaLegible(lista) {
  if (lista.length <= 1) return lista[0] ?? '';
  const ultima = lista[lista.length - 1];
  const union = /^(i|hi)/i.test(ultima) ? 'e' : 'y';
  return `${lista.slice(0, -1).join(', ')} ${union} ${ultima}`;
}
