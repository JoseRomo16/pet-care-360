import { describe, it, expect, vi, beforeEach } from 'vitest';

// Remitente y buzón de soporte vienen de variables de entorno, no del código.
vi.hoisted(() => {
  process.env.MAIL_FROM = '"PetCare 360 Soporte" <soporte.prueba@example.test>';
  process.env.SOPORTE_CORREO = 'soporte.prueba@example.test';
  process.env.SOPORTE_NOMBRE = 'PetCare 360 Soporte';
});
const { enviarCorreo, enviadosEnPruebas } = await import('../src/mail/transporte.js');
const { avisarASoporte, responderACliente } = await import('../src/mail/soporte.js');

beforeEach(() => { enviadosEnPruebas.length = 0; });

const cuerpo = { asunto: 'Hola', html: '<p>x</p>', texto: 'x' };

describe('Correo de soporte: remitente, destinatario y «responder a»', () => {
  it('todos los correos salen con el remitente configurado y responden al buzón de soporte', async () => {
    await enviarCorreo('cliente@example.test', cuerpo);
    expect(enviadosEnPruebas[0].from).toBe('"PetCare 360 Soporte" <soporte.prueba@example.test>');
    expect(enviadosEnPruebas[0].to).toBe('cliente@example.test');
    expect(enviadosEnPruebas[0].replyTo).toBe('"PetCare 360 Soporte" <soporte.prueba@example.test>');
  });

  it('el aviso a soporte va al buzón de soporte y responde al cliente', async () => {
    const ok = await avisarASoporte({ ...cuerpo, clienteCorreo: 'ana@example.test', clienteNombre: 'Ana Pérez' });
    expect(ok).toBe(true);
    const m = enviadosEnPruebas[0];
    expect(m.to).toBe('soporte.prueba@example.test');
    expect(m.from).toBe('"PetCare 360 Soporte" <soporte.prueba@example.test>');
    expect(m.replyTo).toBe('"Ana Pérez" <ana@example.test>');
  });

  it('la respuesta al cliente va al cliente y responde al buzón de soporte', async () => {
    await responderACliente('ana@example.test', cuerpo);
    const m = enviadosEnPruebas[0];
    expect(m.to).toBe('ana@example.test');
    expect(m.replyTo).toBe('"PetCare 360 Soporte" <soporte.prueba@example.test>');
  });

  it('los datos del cliente no pueden inyectar encabezados', async () => {
    await avisarASoporte({ asunto: 'Ayuda\r\nBcc: x@example.test', html: '', texto: '', clienteCorreo: 'a@example.test', clienteNombre: 'Ana"\r\nBcc: y@example.test' });
    const m = enviadosEnPruebas[0];
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.replyTo).not.toMatch(/[\r\n]/);
  });
});
