import { z } from 'zod';
import { AppError } from '../utils/AppError.js';

// Mensajes de validación en español (es-CO). `customError` solo se usa cuando el esquema NO trae su propio
// mensaje, así que los textos escritos a mano (p. ej. «Formato HH:MM») se respetan; devolver undefined cede
// al mensaje por defecto de zod. Sin dependencias: es configuración nativa de zod.
const FORMATOS = {
  email: 'Escribe un correo válido',
  date: 'Fecha no válida (AAAA-MM-DD)',
  datetime: 'Fecha y hora no válidas',
  uuid: 'Identificador no válido',
  url: 'Enlace no válido',
};

z.config({
  customError(iss) {
    switch (iss.code) {
      case 'invalid_type':
        if (iss.input === undefined) return 'Este campo es obligatorio';
        if (iss.expected === 'string') return 'Escribe un texto';
        if (iss.expected === 'number' || iss.expected === 'int') return 'Escribe un número';
        if (iss.expected === 'boolean') return 'Elige sí o no';
        return 'El valor no es válido';
      case 'too_big':
        if (iss.origin === 'string') return `Máximo ${iss.maximum} caracteres`;
        if (iss.origin === 'array') return `Máximo ${iss.maximum} elementos`;
        return `Debe ser como máximo ${iss.maximum}`;
      case 'too_small':
        if (iss.origin === 'string') return Number(iss.minimum) <= 1 ? 'Este campo es obligatorio' : `Mínimo ${iss.minimum} caracteres`;
        if (iss.origin === 'array') return `Elige al menos ${iss.minimum}`;
        return `Debe ser como mínimo ${iss.minimum}`;
      case 'invalid_format':
        return FORMATOS[iss.format] ?? 'El formato no es válido';
      case 'invalid_value':
        return 'Elige una opción válida';
      case 'unrecognized_keys':
        return 'Contiene datos que no se aceptan';
      case 'not_multiple_of':
        return 'El valor no es válido';
      default:
        return undefined;
    }
  },
});

// Etiqueta legible de los campos más comunes (lo que el usuario ve en el formulario). El resto usa el nombre
// del campo con guiones bajos convertidos en espacios.
const ETIQUETAS = {
  observaciones: 'Indicaciones',
  direccion_atencion: 'Dirección de la visita',
  direccion: 'Dirección',
  hora_inicio: 'Hora',
  hora_fin: 'Hora de fin',
  fecha: 'Fecha',
  nota: 'Nota',
  motivo: 'Motivo',
  razon: 'Motivo',
  comentario: 'Comentario',
  contrasena: 'Contraseña',
  correo: 'Correo',
  telefono: 'Celular',
  nombres: 'Nombres',
  apellidos: 'Apellidos',
  numero_documento: 'Número de documento',
  condiciones_medicas: 'Condiciones médicas',
  descripcion: 'Descripción',
  tipo_tratamiento: 'Tratamiento',
  medicamentos: 'Medicamentos',
  dosis: 'Dosis',
  recomendaciones: 'Recomendaciones',
  peso_kg: 'Peso',
  fecha_nacimiento: 'Fecha de nacimiento',
  proximo_control: 'Próximo control',
  puntaje: 'Calificación',
  minutos: 'Minutos',
  nombre: 'Nombre',
};

export const etiquetaDeCampo = (campo) => {
  const ultimo = String(campo).split('.').pop();
  if (!ultimo) return '';
  return ETIQUETAS[ultimo] ?? ultimo.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
};

/**
 * Valida req[source] contra un esquema zod. Reemplaza el valor por el parseado
 * (con coerción y defaults). En error, 400 VALIDATION_ERROR con detalles en español:
 * `mensaje` es el texto corto del error y `etiqueta` el nombre legible del campo.
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        campo: i.path.join('.'),
        etiqueta: etiquetaDeCampo(i.path.join('.')),
        mensaje: i.message,
      }));
      return next(AppError.validation('Revisa los datos ingresados', details));
    }
    req[source] = result.data;
    return next();
  };
}
