import { describe, it, expect } from 'vitest';
import { calcularAhorro, conAhorro } from '../src/modules/catalogo/ahorro.js';

const S = { consulta: 60000, vacuna: 45000, bano: 50000 };

describe('Ahorro de un plan frente a pagar por separado', () => {
  it('Plan Básico: 90.000 vs 110.000 → ahorra 20.000 (18 %) y cada uso equivale a …', () => {
    const a = calcularAhorro(90000, [
      { precio_base: S.consulta, cantidad_incluida: 1 }, { precio_base: S.bano, cantidad_incluida: 1 }]);
    expect(a).toMatchObject({ valor_por_separado: 110000, ahorro: 20000, ahorro_pct: 18, factor: 0.8182 });
    expect(a.equivalencias).toEqual([49091, 40909]);
  });

  it('Plan Integral del seed (3 consultas, 2 vacunaciones, 3 baños, 1 desparasitación): 240.000 vs 455.000', () => {
    const a = calcularAhorro(240000, [
      { precio_base: S.consulta, cantidad_incluida: 3 }, { precio_base: S.vacuna, cantidad_incluida: 2 },
      { precio_base: S.bano, cantidad_incluida: 3 }, { precio_base: 35000, cantidad_incluida: 1 }]);
    expect(a).toMatchObject({ valor_por_separado: 455000, ahorro: 215000, ahorro_pct: 47, factor: 0.5275 });
    expect(a.equivalencias).toEqual([31648, 23736, 26374, 18462]);
  });

  it('sin la desparasitación (420.000 de lista) el ahorro sería 180.000 (43 %): mismo método', () => {
    const a = calcularAhorro(240000, [
      { precio_base: S.consulta, cantidad_incluida: 3 }, { precio_base: S.vacuna, cantidad_incluida: 2 },
      { precio_base: S.bano, cantidad_incluida: 3 }]);
    expect(a).toMatchObject({ valor_por_separado: 420000, ahorro: 180000, ahorro_pct: 43, factor: 0.5714 });
    expect(a.equivalencias).toEqual([34286, 25714, 28571]);
  });

  it('un plan más caro que la suma de lista no muestra ahorro negativo', () => {
    const a = calcularAhorro(200000, [{ precio_base: 50000, cantidad_incluida: 1 }]);
    expect(a.ahorro).toBe(0);
    expect(a.ahorro_pct).toBe(0);
  });

  it('conAhorro añade valor_lista y equivale_a a cada servicio sin quitar campos', () => {
    const p = conAhorro({ id_plan: 1, precio: '90000.00', servicios: [{ nombre: 'x', precio_base: 60000, cantidad_incluida: 1 }, { nombre: 'y', precio_base: 50000, cantidad_incluida: 1 }] });
    expect(p.ahorro).toBe(20000);
    expect(p.servicios[0]).toMatchObject({ nombre: 'x', valor_lista: 60000, equivale_a: 49091 });
  });
});
