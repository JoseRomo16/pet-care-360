// Cuánto ahorra el cliente con un plan frente a pagar cada atención por separado. Todo se calcula con
// los datos del catálogo (precio del plan, precio_base de cada servicio y unidades incluidas): no hay
// cifras escritas a mano. «equivale_a» es un REPARTO del precio del plan proporcional al precio de lista
// (factor = precio del plan / suma de precios de lista); no es un precio aparte ni un descuento adicional.

/**
 * @param {number|string} precioPlan
 * @param {{precio_base:number|string, cantidad_incluida:number}[]} servicios
 * @returns {{valor_por_separado:number, ahorro:number, ahorro_pct:number, factor:number, equivalencias:number[]}}
 *   `equivalencias[i]` = lo que cuesta, en promedio, cada unidad incluida del servicio i (pesos enteros).
 */
export function calcularAhorro(precioPlan, servicios) {
  const precio = Number(precioPlan);
  const valor = servicios.reduce((a, s) => a + Number(s.precio_base) * Number(s.cantidad_incluida), 0);
  const ahorro = Math.max(0, valor - precio);
  const factor = valor > 0 ? precio / valor : 1;
  return {
    valor_por_separado: valor,
    ahorro,
    ahorro_pct: valor > 0 ? Math.round((ahorro / valor) * 100) : 0,
    factor: Math.round(factor * 10000) / 10000,
    equivalencias: servicios.map((s) => Math.round(Number(s.precio_base) * factor)),
  };
}

/** Añade a un plan (con `servicios` que traen precio_base) los campos de ahorro; deja los existentes. */
export function conAhorro(plan) {
  const a = calcularAhorro(plan.precio, plan.servicios);
  return {
    ...plan,
    valor_por_separado: a.valor_por_separado, ahorro: a.ahorro, ahorro_pct: a.ahorro_pct,
    servicios: plan.servicios.map((s, i) => ({ ...s, valor_lista: Number(s.precio_base), equivale_a: a.equivalencias[i] })),
  };
}
