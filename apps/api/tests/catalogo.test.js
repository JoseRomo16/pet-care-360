import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, loginAdmin, loginClienteDemo } from './helpers.js';
import { closePool, query } from '../src/config/db.js';

afterAll(closePool);

describe('Catálogo (RF-04, RF-10)', () => {
  it('un cliente consulta los planes activos con sus servicios', async () => {
    const token = await loginClienteDemo();
    const r = await request(app).get('/api/v1/planes').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(r.body[0].servicios)).toBe(true);
  });

  it('un cliente no puede crear planes (403)', async () => {
    const token = await loginClienteDemo();
    const r = await request(app).post('/api/v1/planes').set('Authorization', `Bearer ${token}`)
      .send({ nombre: 'Pirata', descripcion: 'x', precio: 1000, vigencia_dias: 30 });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('SIN_PERMISO');
  });

  it('el administrador crea un plan con servicios', async () => {
    const token = await loginAdmin();
    const r = await request(app).post('/api/v1/planes').set('Authorization', `Bearer ${token}`)
      .send({
        nombre: `Plan Test ${Date.now()}`,
        descripcion: 'Plan de prueba',
        precio: 120000,
        vigencia_dias: 60,
        servicios: [{ id_servicio: 1, cantidad_incluida: 2 }],
      });
    expect(r.status).toBe(201);
    expect(r.body.servicios).toHaveLength(1);
    expect(r.body.servicios[0].cantidad_incluida).toBe(2);
  });

  it('el administrador crea un servicio', async () => {
    const token = await loginAdmin();
    const r = await request(app).post('/api/v1/servicios').set('Authorization', `Bearer ${token}`)
      .send({ nombre: `Spa ${Date.now()}`, categoria: 'Relajación', duracion_min: 45, precio_base: 40000 });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe('Activo');
  });

  describe('GET /catalogo/publico (sin sesión)', () => {
    const CLAVES_SERV = ['atendible', 'categoria', 'descripcion', 'duracion_min', 'id_servicio', 'nombre', 'precio_base', 'requiere_veterinario'];
    const CLAVES_PLAN = ['ahorro', 'ahorro_pct', 'descripcion', 'id_plan', 'id_plan_base', 'nombre', 'periodo', 'precio', 'servicios', 'valor_por_separado', 'vigencia_dias'];

    it('responde 200 sin token, con la forma acordada y Cache-Control público', async () => {
      const r = await request(app).get('/api/v1/catalogo/publico');
      expect(r.status).toBe(200);
      expect(r.headers['cache-control']).toBe('public, max-age=300');
      expect(Object.keys(r.body).sort()).toEqual(['actualizado_en', 'planes', 'servicios']);
      expect(new Date(r.body.actualizado_en).toISOString()).toBe(r.body.actualizado_en);
      expect(r.body.servicios.length).toBeGreaterThanOrEqual(4);
      for (const s of r.body.servicios) {
        expect(Object.keys(s).sort()).toEqual(CLAVES_SERV);
        expect(Number.isInteger(s.precio_base)).toBe(true);
        expect(typeof s.requiere_veterinario).toBe('boolean');
        expect(typeof s.atendible).toBe('boolean');
      }
      for (const p of r.body.planes) {
        expect(Object.keys(p).sort()).toEqual(CLAVES_PLAN);
        expect(Number.isInteger(p.precio)).toBe(true);
        for (const x of p.servicios) expect(Object.keys(x).sort()).toEqual(['cantidad_incluida', 'equivale_a', 'id_servicio', 'nombre', 'precio_base', 'valor_lista']);
      }
      const basico = r.body.planes.find((p) => p.nombre === 'Plan Básico');
      expect(basico.precio).toBe(90000);
      expect(basico.servicios.map((x) => x.nombre).sort()).toEqual(['Baño y peluquería', 'Consulta general']);
      // Ahorro calculado con el catálogo (no escrito a mano): 90.000 frente a 60.000 + 50.000.
      expect([basico.valor_por_separado, basico.ahorro, basico.ahorro_pct]).toEqual([110000, 20000, 18]);
      const integral = r.body.planes.find((p) => p.nombre === 'Plan Integral');
      expect(integral.precio).toBe(330000);
      expect([integral.valor_por_separado, integral.ahorro, integral.ahorro_pct]).toEqual([455000, 125000, 27]); // 3 consultas + 2 vacunas + 3 baños + 1 desparasitación
      // Anuales: pago único de 365 días; 12 veces el Básico y 4 veces el Integral (precio con 15 % menos).
      const bAnual = r.body.planes.find((p) => p.nombre === 'Plan Básico Anual');
      const iAnual = r.body.planes.find((p) => p.nombre === 'Plan Integral Anual');
      expect([bAnual.precio, bAnual.vigencia_dias, bAnual.periodo, bAnual.id_plan_base]).toEqual([918000, 365, 'Anual', basico.id_plan]);
      expect([iAnual.precio, iAnual.vigencia_dias, iAnual.periodo, iAnual.id_plan_base]).toEqual([1122000, 365, 'Anual', integral.id_plan]);
      expect(bAnual.precio).toBe(Math.round(basico.precio * 12 * 0.85));
      expect(iAnual.precio).toBe(Math.round(integral.precio * 4 * 0.85));
      const mult = (anual, base, k) => base.servicios.every((s) => anual.servicios.find((x) => x.id_servicio === s.id_servicio)?.cantidad_incluida === s.cantidad_incluida * k);
      expect(mult(bAnual, basico, 12) && bAnual.servicios.length === basico.servicios.length).toBe(true);
      expect(mult(iAnual, integral, 4) && iAnual.servicios.length === integral.servicios.length).toBe(true);
      expect(basico.periodo).toBe('Periodo');
    });

    it('solo incluye servicios y planes activos, y no filtra el estado', async () => {
      const t = Date.now();
      const sv = await query(
        `INSERT INTO servicio (nombre, categoria, duracion_min, precio_base, estado)
         VALUES ($1,'Salud',30,10000,'Inactivo') RETURNING id_servicio`, [`Oculto ${t}`]);
      const pl = await query(
        `INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado)
         VALUES ($1,'x',1000,30,'Inactivo') RETURNING id_plan`, [`PlanOculto ${t}`]);
      await query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1,$2,1)',
        [pl.rows[0].id_plan, sv.rows[0].id_servicio]);
      const r = await request(app).get('/api/v1/catalogo/publico');
      expect(r.body.servicios.some((s) => s.nombre === `Oculto ${t}`)).toBe(false);
      expect(r.body.planes.some((p) => p.nombre === `PlanOculto ${t}`)).toBe(false);
      expect(JSON.stringify(r.body)).not.toContain('estado');
    });
  });
});
