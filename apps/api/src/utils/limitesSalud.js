// Límites de los datos de salud, compartidos por la ficha de la mascota y la visita.
import { z } from 'zod';

export const PESO_MAXIMO_KG = 200;
export const EDAD_MAXIMA_ANOS = 40;

// El mínimo es 0,01: la columna tiene 2 decimales y algo menor se guardaría como 0.
export const pesoKg = z.number()
  .min(0.01, 'El peso debe ser mayor que 0')
  .max(PESO_MAXIMO_KG, `El peso máximo es ${PESO_MAXIMO_KG} kg`);
