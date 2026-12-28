import { describe, it, expect } from 'vitest';
import { esDiaHabil, sumarDiasHabiles, diasHabilesEntre, estadoDelPlazo, DIAS_AVISO_PLAZO } from '../src/utils/diasHabiles.js';

// Días hábiles de Colombia: lunes a viernes sin festivos. Es lo que cuenta la Ley 1581 de 2012 para responder una consulta
// (10) o un reclamo (15) desde el día SIGUIENTE al de recibo. Las fechas esperadas se calcularon a mano con el calendario.

describe('esDiaHabil', () => {
  it('lunes a viernes sí; sábado, domingo y festivos no', () => {
    expect(esDiaHabil('2026-12-07')).toBe(true);   // lunes
    expect(esDiaHabil('2026-12-04')).toBe(true);   // viernes
    expect(esDiaHabil('2026-12-05')).toBe(false);  // sábado
    expect(esDiaHabil('2026-12-06')).toBe(false);  // domingo
    expect(esDiaHabil('2026-12-08')).toBe(false);  // martes, Inmaculada Concepción
    expect(esDiaHabil('2026-12-25')).toBe(false);  // viernes, Navidad
    expect(esDiaHabil('2027-01-11')).toBe(false);  // lunes, Reyes Magos trasladado
  });
});

describe('sumarDiasHabiles', () => {
  it('el día de recibo no cuenta: recibido un viernes, el 1.er día hábil es el lunes', () => {
    expect(sumarDiasHabiles('2026-12-04', 1)).toBe('2026-12-07');
  });

  it('salta festivos entre semana (el martes 8 de diciembre)', () => {
    expect(sumarDiasHabiles('2026-12-04', 2)).toBe('2026-12-09');
  });

  it('recibido en fin de semana o festivo, se cuenta desde el siguiente día hábil', () => {
    expect(sumarDiasHabiles('2026-12-05', 1)).toBe('2026-12-07');  // sábado → lunes
    expect(sumarDiasHabiles('2026-12-25', 1)).toBe('2026-12-28');  // Navidad (viernes) → lunes
  });

  it('consulta (10) y reclamo (15) con Año Nuevo y Reyes de por medio', () => {
    expect(sumarDiasHabiles('2026-12-28', 10)).toBe('2027-01-13');
    expect(sumarDiasHabiles('2026-12-28', 15)).toBe('2027-01-20');
    expect(sumarDiasHabiles('2027-12-20', 10)).toBe('2028-01-03');
    expect(sumarDiasHabiles('2027-12-20', 15)).toBe('2028-01-11');
  });

  it('siempre cae en un día hábil', () => {
    for (let d = 0; d < 40; d += 1) {
      const desde = new Date(Date.parse('2026-11-30T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
      expect(esDiaHabil(sumarDiasHabiles(desde, 10))).toBe(true);
      expect(esDiaHabil(sumarDiasHabiles(desde, 15))).toBe(true);
    }
  });
});

describe('diasHabilesEntre', () => {
  it('cuenta los días hábiles de (desde, hasta] y, hacia atrás, los da en negativo', () => {
    expect(diasHabilesEntre('2026-12-04', '2026-12-09')).toBe(2);
    expect(diasHabilesEntre('2026-12-09', '2026-12-04')).toBe(-2);
    expect(diasHabilesEntre('2026-12-28', '2026-12-28')).toBe(0);
  });

  it('un fin de semana no suma días hábiles', () => {
    expect(diasHabilesEntre('2026-12-04', '2026-12-06')).toBe(0);
  });
});

describe('estadoDelPlazo', () => {
  const hoy = '2026-12-28'; // lunes

  it('con más de tres días hábiles de margen está en plazo', () => {
    expect(estadoDelPlazo('2027-01-20', hoy)).toEqual({ fecha_limite: '2027-01-20', dias_habiles: 15, nivel: 'en_plazo' });
    expect(DIAS_AVISO_PLAZO).toBe(3);
    expect(estadoDelPlazo('2027-01-04', hoy).nivel).toBe('en_plazo'); // 4 días hábiles (29, 30, 31 y 4)
  });

  it('con tres días hábiles o menos está por vencer; el mismo día del límite todavía está a tiempo', () => {
    expect(estadoDelPlazo('2026-12-31', hoy)).toMatchObject({ dias_habiles: 3, nivel: 'por_vencer' });
    expect(estadoDelPlazo('2026-12-30', hoy)).toMatchObject({ dias_habiles: 2, nivel: 'por_vencer' });
    expect(estadoDelPlazo('2026-12-28', hoy)).toMatchObject({ dias_habiles: 0, nivel: 'por_vencer' });
  });

  it('pasada la fecha límite está vencida, con los días hábiles de atraso en negativo', () => {
    expect(estadoDelPlazo('2026-12-24', hoy)).toMatchObject({ dias_habiles: -1, nivel: 'vencida' });
  });

  it('un límite en viernes ya pasado un sábado está vencido aunque no haya pasado ningún día hábil', () => {
    expect(estadoDelPlazo('2026-12-04', '2026-12-05')).toMatchObject({ dias_habiles: 0, nivel: 'vencida' });
  });
});
