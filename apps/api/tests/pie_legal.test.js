import { describe, it, expect, vi } from 'vitest';

// Solo la razón social está configurada: NIT, dirección y contacto se omiten (no se inventan).
vi.hoisted(() => { process.env.EMPRESA_RAZON_SOCIAL = 'Empresa de Prueba S.A.S.'; });
const plantillas = await import('../src/mail/plantillas.js');

describe('Pie legal de los correos (B3)', () => {
  const m = plantillas.restablecimiento({ nombres: 'Ana', url: 'http://x/restablecer?token=t', minutos: 30 });

  it('incluye responsable, enlaces legales y el motivo de recepción', () => {
    expect(m.texto).toContain('Responsable del tratamiento de datos: Empresa de Prueba S.A.S.');
    expect(m.texto).toContain('/privacidad');
    expect(m.texto).toContain('/terminos');
    expect(m.texto).toContain('Recibiste este correo porque');
    expect(m.html).toContain('href="http://localhost:5173/privacidad"');
  });

  it('omite lo que no está configurado', () => {
    expect(m.texto).not.toContain('NIT');
    expect(m.texto).not.toMatch(/·\s*·/);
  });

  it('los avisos opcionales explican por qué llegan', () => {
    const n = plantillas.componer({ asunto: 'a', previo: 'p', titulo: 't', saludo: 's', parrafos: ['x'], gestion: 'http://x/perfil' });
    expect(n.texto).toContain('Recibes este aviso porque tienes una cuenta');
  });
});
