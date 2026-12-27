// Datos del responsable del tratamiento que van en el pie legal de los correos. Salen SOLO del
// entorno; sin valor por defecto (no se inventan datos legales). Lo vacío se omite del correo.
// Debe coincidir con lo publicado en /privacidad (apps/web/src/legal/responsable.ts).
const v = (n) => (process.env[n] ?? '').trim();

export const empresa = {
  razonSocial: v('EMPRESA_RAZON_SOCIAL'),
  nit: v('EMPRESA_NIT'),
  direccion: v('EMPRESA_DIRECCION'),
  correoContacto: v('EMPRESA_CORREO_CONTACTO'),
};
