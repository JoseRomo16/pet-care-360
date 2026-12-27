/** Servicios de estética (baño, peluquería): se registran como «Registro del servicio», sin medicamentos ni dosis.
 *  Misma regla que la API (cargoRequerido): categoría «Estética». Los médicos conservan «Tratamiento». */
export const esEstetica = (categoria?: string | null) => categoria === 'Estética'

/** Textos de la atención según el tipo de servicio. */
export function textosAtencion(categoria?: string | null) {
  return esEstetica(categoria)
    ? {
        nombre: 'Registro del servicio', registrar: 'Registrar servicio', guardar: 'Guardar registro', aviso: 'Servicio registrado',
        tipo: 'Servicio realizado', descripcion: 'Qué se hizo', productos: 'Productos usados', recomendaciones: 'Observaciones',
        proximo: 'Próxima visita sugerida', guia: 'Deja constancia de lo que hiciste y de las observaciones para el propietario.',
        hecho: (m: string) => `Visita atendida. El registro del servicio ya quedó en el historial de ${m}.`,
        titulo: (m: string) => `Registro del servicio de ${m}`, registrado: 'Servicio registrado'
      }
    : {
        nombre: 'Tratamiento', registrar: 'Registrar tratamiento', guardar: 'Guardar tratamiento', aviso: 'Tratamiento registrado',
        tipo: 'Tipo de tratamiento', descripcion: 'Descripción', productos: 'Medicamentos', recomendaciones: 'Recomendaciones para el propietario',
        proximo: 'Próximo control', guia: 'Deja constancia de lo que hiciste y de las recomendaciones para el propietario.',
        hecho: (m: string) => `Visita atendida. El tratamiento ya quedó en el historial de ${m}.`,
        titulo: (m: string) => `Tratamiento de ${m}`, registrado: 'Tratamiento registrado'
      }
}
