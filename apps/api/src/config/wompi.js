// Ambiente de las cuatro llaves de Wompi, según su prefijo (https://docs.wompi.co/docs/colombia/ambientes-y-llaves/).
// Mezclar pruebas y producción cobraría en un ambiente y confirmaría en otro, así que la API no arranca.
const PREFIJOS = {
  WOMPI_PUBLIC_KEY: ['pub_test_', 'pub_prod_'],
  WOMPI_PRIVATE_KEY: ['prv_test_', 'prv_prod_'],
  WOMPI_EVENTS_SECRET: ['test_events_', 'prod_events_'],
  WOMPI_INTEGRITY_SECRET: ['test_integrity_', 'prod_integrity_'],
};

/**
 * Lanza si hay llaves de los dos ambientes; advierte por las de prefijo desconocido (sin bloquear: Wompi podría cambiar
 * el formato). Los mensajes nombran las variables, NUNCA sus valores.
 */
export function revisarAmbienteWompi(variables, advertir = console.warn) {
  const ambientes = Object.entries(PREFIJOS).map(([nombre, [prueba, real]]) => {
    const valor = variables[nombre] ?? '';
    const ambiente = valor.startsWith(prueba) ? 'pruebas' : valor.startsWith(real) ? 'producción' : null;
    return [nombre, ambiente];
  });
  const hay = (a) => ambientes.some(([, x]) => x === a);
  if (hay('pruebas') && hay('producción')) {
    throw new Error(`Las llaves de Wompi mezclan pruebas y producción: ${ambientes
      .map(([n, a]) => `${n} (${a ?? 'prefijo no reconocido'})`).join(', ')}. Las cuatro deben ser del mismo ambiente`);
  }
  for (const [nombre, ambiente] of ambientes) {
    if (!ambiente) advertir(`[config] ${nombre} no tiene un prefijo de Wompi reconocido: comprueba que sea del mismo ambiente que las demás`);
  }
}
