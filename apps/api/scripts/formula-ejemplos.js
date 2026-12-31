// Contenidos de ejemplo para las pruebas y la vista previa. TODO es ficticio: personas, mascotas, medicamentos y firma.
import { crc32, deflateSync } from 'node:zlib';

function trozo(tipo, datos) {
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos]);
  const r = Buffer.alloc(datos.length + 12);
  r.writeUInt32BE(datos.length, 0);
  cuerpo.copy(r, 4);
  r.writeUInt32BE(crc32(cuerpo), datos.length + 8);
  return r;
}

/** Arma un PNG de 8 bits RGBA a partir de una función que dice la opacidad de la tinta (0 a 255) en cada punto. */
export function pngDePrueba(ancho, alto, tinta) {
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(ancho, 0);
  cab.writeUInt32BE(alto, 4);
  cab.set([8, 6, 0, 0, 0], 8);
  const filas = Buffer.alloc(alto * (ancho * 4 + 1));
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) filas.set([20, 30, 60, tinta(x, y)], y * (ancho * 4 + 1) + 1 + x * 4);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', cab), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}

/** Un garabato inventado, en base64. No imita la firma de nadie. */
export function firmaDePrueba() {
  const w = 420;
  const h = 120;
  const puntos = Array.from({ length: 1600 }, (_, i) => {
    const t = i / 1600;
    return [20 + t * 370 + 22 * Math.sin(t * 38), 60 + 40 * Math.sin(t * 27) * (1 - t * 0.8) + 8 * Math.cos(t * 61)];
  });
  const capa = new Uint8Array(w * h);
  for (const [px, py] of puntos) {
    for (let y = Math.floor(py) - 3; y <= py + 3; y += 1) {
      for (let x = Math.floor(px) - 3; x <= px + 3; x += 1) {
        const v = Math.max(0, Math.min(255, (2.6 - Math.hypot(x - px, y - py)) * 255));
        if (x >= 0 && y >= 0 && x < w && y < h) capa[y * w + x] = Math.max(capa[y * w + x], v);
      }
    }
  }
  return pngDePrueba(w, h, (x, y) => capa[y * w + x]).toString('base64');
}

const letra = (i) => String.fromCharCode(65 + i);
const dias = (n) => ({ tipo: 'dias', dias: n });

/** Los dos medicamentos de la muestra aprobada. */
const MUESTRA = [
  {
    nombre: 'Medicamento de ejemplo A', nombre_comercial: '[Nombre comercial]', forma: 'Tableta', concentracion: '5 mg', via: 'Vía oral',
    cantidad: { valor: 1, unidad: 'caja de 20 tabletas' }, inicio: '2026-12-30',
    etapas: [
      { dosis: '2 tabletas', frecuencia: 'Cada 24 horas', duracion: dias(2) },
      { dosis: '1 tableta', frecuencia: 'Cada 24 horas', duracion: dias(4) },
      { dosis: '½ tableta (media)', frecuencia: 'Cada 48 horas', duracion: { tipo: 'hasta_control' } },
    ],
    indicaciones: 'dar con alimento. No suspender sin consultar.',
  },
  {
    nombre: 'Medicamento de ejemplo B', nombre_comercial: '[Nombre comercial]', forma: 'Crema', concentracion: '60 g', via: 'Uso sobre la piel',
    cantidad: { valor: 1, unidad: 'tubo' }, inicio: '2026-12-30',
    etapas: [{ dosis: 'Una capa delgada', frecuencia: 'Cada 12 horas', duracion: dias(6) }],
    reemplazo: 'medicamento de ejemplo C, crema.',
  },
];

/** Contenido válido con `n` medicamentos (los dos primeros son los de la muestra). `cambios` reemplaza campos del primer nivel. */
export function contenidoDeEjemplo(n = 2, cambios = {}) {
  const medicamentos = Array.from({ length: n }, (_, i) => structuredClone(MUESTRA[i]) ?? {
    ...structuredClone(MUESTRA[i % 2]), nombre: `Medicamento de ejemplo ${letra(i)}`,
    ...(i % 3 === 2 ? { etapas: [{ dosis: '1 ml', frecuencia: 'Cada 8 horas', duracion: dias(5) }, { dosis: '0,5 ml', frecuencia: 'Cada 12 horas', duracion: { tipo: 'indefinida' } }] } : {}),
  });
  return {
    version: 1, consecutivo: 'F-2026-000124', historia_clinica: 'HC-000057', fecha_atencion: '2026-12-30', emitida_en: '2026-12-30T16:20:00-05:00',
    empresa: { nombre: 'PetCare 360', lema: 'Atención veterinaria a domicilio', razon_social: '[Razón social]', nit: '[pendiente]', telefono: '[Teléfono]' },
    propietario: { nombre: 'Ana Ejemplo Prueba', documento: 'CC 0000000000', telefono: '300 000 0000', direccion: 'Calle de ejemplo 1-23, Pasto' },
    mascota: { nombre: 'Luna', especie: 'Felino', raza: 'doméstico pelo corto', sexo: 'H', edad: '6 años y 4 meses', peso: { kg: 4.2 } },
    alergias: { lista: [], revisadas: true },
    medicamentos,
    diagnostico: '[Diagnóstico de ejemplo]', antecedentes: '[Condición crónica registrada en la ficha de Luna]',
    examenes_solicitados: [{ nombre: 'Cuadro hemático de control', nota: 'Subir el resultado a la app antes del 13 de enero.' }],
    recomendaciones: 'Avisar si deja de comer, vomita o la lesión empeora.', proximo_control: '2027-01-13',
    profesional: { nombre: 'Profesional de Ejemplo', titulo: 'Médico veterinario', tarjeta: '00000', firma: firmaDePrueba() },
    ...cambios,
  };
}
