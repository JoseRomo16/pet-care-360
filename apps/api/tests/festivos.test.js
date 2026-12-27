import { describe, it, expect } from 'vitest';
import { domingoDePascua, festivosDelAnio, nombreFestivo, motivoSinAtencion } from '../src/utils/festivos.js';

describe('festivos de Colombia', () => {
  it('calcula el Domingo de Pascua', () => {
    expect(domingoDePascua(2024).toISOString().slice(0, 10)).toBe('2024-03-31');
    expect(domingoDePascua(2025).toISOString().slice(0, 10)).toBe('2025-04-20');
    expect(domingoDePascua(2026).toISOString().slice(0, 10)).toBe('2026-04-05');
    expect(domingoDePascua(2027).toISOString().slice(0, 10)).toBe('2027-03-28');
  });

  it('2026: lista oficial completa (18 festivos)', () => {
    const f = [...festivosDelAnio(2026).keys()].sort();
    expect(f).toEqual([
      '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01',
      '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07',
      '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
    ]);
  });

  it('2025: lista oficial (Emiliani y Semana Santa)', () => {
    const f = festivosDelAnio(2025);
    expect(f.get('2025-01-06')).toBe('Reyes Magos');
    expect(f.get('2025-03-24')).toBe('San José');
    expect(f.get('2025-04-17')).toBe('Jueves Santo');
    expect(f.get('2025-04-18')).toBe('Viernes Santo');
    expect(f.get('2025-06-02')).toBe('Ascensión del Señor');
    expect(f.get('2025-06-23')).toBe('Corpus Christi');
    expect(f.get('2025-06-30')).toBe('San Pedro y San Pablo y Sagrado Corazón'); // coinciden
    expect(f.get('2025-07-20')).toBe('Día de la Independencia');
    expect(f.get('2025-08-18')).toBe('Asunción de la Virgen');
    expect(f.get('2025-11-17')).toBe('Independencia de Cartagena');
    expect(f.size).toBe(17); // 18 festivos, dos el mismo día
  });

  it('el festivo Emiliani que ya cae en lunes no se mueve', () => {
    // 2024-01-01 lunes (Año Nuevo, fijo); 2022-06-29 miércoles → lunes 4 jul 2022 y 2023-11-... ; 2021-11-01 lunes.
    expect(nombreFestivo('2021-11-01')).toBe('Todos los Santos');
    expect(nombreFestivo('2022-07-04')).toBe('San Pedro y San Pablo');
    expect(nombreFestivo('2022-06-29')).toBeNull();
  });

  it('un día común no es festivo y el motivo lleva el nombre', () => {
    expect(nombreFestivo('2026-12-26')).toBeNull();
    expect(motivoSinAtencion('2026-12-26')).toBeNull();
    expect(motivoSinAtencion('2026-12-25')).toBe('Festivo: Navidad');
    expect(nombreFestivo('no-es-fecha')).toBeNull();
  });
});
