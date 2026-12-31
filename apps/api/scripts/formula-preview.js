// Genera fórmulas de ejemplo en PDF en apps/api/.formula-preview/ (o en la carpeta que se indique). Solo datos ficticios.
//   npm run formula:preview            npm run formula:preview -- /tmp/muestras
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { generarFormulaPdf, huellaPdf } from '../src/modules/formulas/formulas.pdf.js';
import { contenidoDeEjemplo } from './formula-ejemplos.js';

const carpeta = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.formula-preview'));
const largo = 'Texto ficticio bastante largo para comprobar que los renglones bajan bien y nada se sale del margen. ';
const sinEspacios = 'Supercalifragilisticoespialidoso'.repeat(6);

const base = contenidoDeEjemplo(2);
const extremo = contenidoDeEjemplo(3, {
  propietario: { nombre: sinEspacios.slice(0, 120), documento: 'CC 0000000000', direccion: largo.repeat(2).slice(0, 200) },
  mascota: { nombre: 'Ñandú 🐾 Pingüino', especie: 'Otro', sexo: 'M', peso: { motivo_sin_peso: 'Muy nervioso en la visita; se pesará en el próximo control.' } },
  alergias: { lista: ['Alergia ficticia uno', 'Alergia ficticia dos', sinEspacios.slice(0, 80)], revisadas: true },
  diagnostico: largo.repeat(8), antecedentes: sinEspacios, recomendaciones: largo.repeat(19),
});
Object.assign(extremo.medicamentos[0], {
  nombre: `Medicamento de ejemplo ${sinEspacios}`.slice(0, 120), indicaciones: largo.repeat(7),
  etapas: [
    { dosis: largo.slice(0, 115), frecuencia: sinEspacios.slice(0, 115), duracion: { tipo: 'dias', dias: 1 } },
    { dosis: '⅓ tableta', frecuencia: 'Cada 24 horas', duracion: { tipo: 'dias', dias: 400 } },
    { dosis: '¼ tableta', frecuencia: 'Cada 48 horas', duracion: { tipo: 'indefinida' } },
  ],
});

const ejemplos = {
  'formula-2-medicamentos': base,
  'formula-1-medicamento': contenidoDeEjemplo(1),
  'formula-5-medicamentos': contenidoDeEjemplo(5),
  'formula-12-medicamentos': contenidoDeEjemplo(12),
  'formula-textos-extremos': extremo,
  'formula-sin-firma': { ...base, profesional: { ...base.profesional, firma: undefined } },
  'formula-anulada': contenidoDeEjemplo(5, { anulacion: { anulada_en: '2027-01-02T09:05:00-05:00', motivo: 'La cantidad del segundo medicamento quedó mal escrita. Se emitió otra fórmula.' } }),
};

await mkdir(carpeta, { recursive: true });
for (const [nombre, contenido] of Object.entries(ejemplos)) {
  const pdf = await generarFormulaPdf(contenido, { ejemplo: true });
  const ruta = path.join(carpeta, `${nombre}.pdf`);
  await writeFile(ruta, pdf);
  console.log(`${ruta}  ${(pdf.length / 1024).toFixed(0)} KB  sha256 ${huellaPdf(pdf).slice(0, 12)}…`);
}
