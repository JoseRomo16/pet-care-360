/**
 * Error de dominio con código estable, status HTTP y detalles opcionales.
 * Los services lanzan AppError; el middleware de error lo formatea.
 */
export class AppError extends Error {
  constructor(code, status, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }

  // Atajos para los casos más comunes.
  static validation(message, details) {
    return new AppError('VALIDATION_ERROR', 400, message, details);
  }
  static noAutenticado(message = 'Credenciales inválidas') {
    return new AppError('NO_AUTENTICADO', 401, message);
  }
  static sinPermiso(message = 'No tiene permiso para esta acción') {
    return new AppError('SIN_PERMISO', 403, message);
  }
  static noEncontrado(message = 'Recurso no encontrado') {
    return new AppError('NO_ENCONTRADO', 404, message);
  }
  static conflicto(message) {
    return new AppError('CONFLICTO', 409, message);
  }
  static negocio(code, message) {
    return new AppError(code, 422, message);
  }
}
