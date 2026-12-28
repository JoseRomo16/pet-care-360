import { describe, it, expect, vi, afterAll } from 'vitest';
import request from 'supertest';

// Lo que se registra en los logs (que quedan en el proveedor del servidor) no debe incluir lo que alguien busca: los
// filtros y búsquedas viajan en la query string y pueden ser nombres o correos de personas (Ley 1581).
const capturas = vi.hoisted(() => ({ acceso: [], seguridad: [] }));
vi.mock('../src/utils/logger.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    logAccess: (d) => { capturas.acceso.push(d); },
    logSecurityEvent: (tipo, d) => { capturas.seguridad.push({ tipo, ...d }); },
  };
});

const { app, loginAdmin } = await import('./helpers.js');
const { closePool } = await import('../src/config/db.js');

afterAll(async () => { await closePool(); });

describe('los logs no guardan la query string', () => {
  it('el log de acceso registra la ruta sin lo que se busca', async () => {
    const admin = await loginAdmin();
    capturas.acceso.length = 0;
    const r = await request(app).get('/api/v1/mascotas/buscar?q=ana%40correo.co').set({ Authorization: `Bearer ${admin}` });
    expect(r.status).toBe(200);
    const linea = capturas.acceso.find((d) => String(d.ruta).includes('/mascotas/buscar'));
    expect(linea, JSON.stringify(capturas.acceso)).toBeTruthy();
    expect(linea.ruta).toBe('/api/v1/mascotas/buscar');
    expect(JSON.stringify(capturas.acceso)).not.toContain('correo.co');
  });

  it('el aviso de acceso denegado tampoco la trae', async () => {
    capturas.seguridad.length = 0;
    const r = await request(app).get('/api/v1/mascotas/buscar?q=secreto%40correo.co');
    expect(r.status).toBe(401);
    const evento = capturas.seguridad.find((e) => e.tipo === 'acceso_denegado');
    expect(evento, JSON.stringify(capturas.seguridad)).toBeTruthy();
    expect(evento.ruta).toBe('/api/v1/mascotas/buscar');
    expect(JSON.stringify(capturas.seguridad)).not.toContain('correo.co');
  });
});
