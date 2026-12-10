import { AppError } from '../utils/AppError.js';

/**
 * Valida req[source] contra un esquema zod. Reemplaza el valor por el parseado
 * (con coerción y defaults). En error, 400 VALIDATION_ERROR con detalles.
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        campo: i.path.join('.'),
        mensaje: i.message,
      }));
      return next(AppError.validation('Datos de entrada inválidos', details));
    }
    req[source] = result.data;
    return next();
  };
}
