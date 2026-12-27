// Plantillas de correo (HTML + texto plano). HTML con tablas y estilos en línea: es lo que
// entienden los clientes de correo. Toda variable se escapa antes de insertarse.

import { empresa } from '../config/empresa.js';
import { env } from '../config/env.js';

/**
 * Colores de marca: único lugar donde se definen para el correo. Copia de los primitivos
 * de apps/web/src/styles/tokens.css (los clientes de correo no admiten variables CSS).
 * Si cambia la paleta, actualiza solo este objeto.
 */
export const MARCA = {
  cabecera: '#0B3B32',     // --pc-pino
  titulo: '#0B3B32',       // --pc-pino
  texto: '#12231E',        // --pc-ink
  textoSuave: '#4A605A',   // --pc-slate-600
  accion: '#C01F5E',       // --pc-bugambilia (blanco encima 5.84:1)
  acento: '#FFB01F',       // --pc-mango
  enlace: '#00705F',       // --pc-turquesa-action
  lienzo: '#FFF7E8',       // --pc-canvas
  superficie: '#FFFFFF',   // --pc-surface
  filete: '#F1E1C2',       // --pc-sand-200
  sobreCabecera: '#FFFFFF',
};

const NOMBRE = 'PetCare 360°';
const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENTIDADES[c]);

const FUENTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/**
 * Arma el correo completo a partir de textos SIN escapar.
 * @returns {{ asunto: string, html: string, texto: string }}
 */
/**
 * Pie legal (Ley 1581 de 2012): responsable, enlaces a privacidad y términos y por qué se recibe
 * el correo. Los datos de la empresa vienen de config/empresa.js; lo que esté vacío se omite.
 * @returns {{ lineas: string[], enlaces: [string, string][] }}
 */
export function pieLegal({ motivo, gestion } = {}) {
  const responsable = [empresa.razonSocial, empresa.nit && `NIT ${empresa.nit}`, empresa.direccion, empresa.correoContacto]
    .filter(Boolean).join(' · ');
  const porQue = motivo ?? (gestion
    ? 'Recibes este aviso porque tienes una cuenta en PetCare 360° y tienes activado este tipo de avisos.'
    : 'Recibiste este correo porque se usó esta dirección en una cuenta de PetCare 360°. Si no fuiste tú, puedes ignorarlo.');
  const enlaces = env.appUrl ? [['Política de privacidad', `${env.appUrl}/privacidad`], ['Términos y condiciones', `${env.appUrl}/terminos`]] : [];
  return { lineas: [porQue, ...(responsable ? [`Responsable del tratamiento de datos: ${responsable}.`] : [])], enlaces };
}

export function componer({ asunto, previo, titulo, saludo, parrafos, boton, nota, detalles, gestion, motivo }) {
  const legal = pieLegal({ motivo, gestion });
  const p = (t, color = MARCA.texto, tam = 16) =>
    `<p style="margin:0 0 16px;font-size:${tam}px;line-height:1.55;color:${color};">${escapar(t)}</p>`;

  // Datos clave (cita, mascota, hora…) en una tabla de dos columnas; opcional.
  const bloqueDetalles = detalles?.length ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border:1px solid ${MARCA.filete};border-radius:12px;">
          ${detalles.map(([k, v]) => `<tr><td style="padding:10px 14px;font-size:14px;color:${MARCA.textoSuave};border-bottom:1px solid ${MARCA.filete};">${escapar(k)}</td><td style="padding:10px 14px;font-size:15px;font-weight:600;color:${MARCA.texto};border-bottom:1px solid ${MARCA.filete};">${escapar(v)}</td></tr>`).join('')}
        </table>` : '';

  // Enlace para gestionar las preferencias de aviso (solo en correos opcionales).
  const bloqueGestion = gestion ? `<br><a href="${escapar(gestion)}" style="color:${MARCA.enlace};">Gestionar mis preferencias de aviso</a>` : '';

  const bloqueBoton = boton ? `
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
            <tr><td align="center" bgcolor="${MARCA.accion}" style="border-radius:12px;">
              <a href="${escapar(boton.url)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FUENTE};font-size:16px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:12px;">${escapar(boton.texto)}</a>
            </td></tr>
          </table>
          <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${MARCA.textoSuave};">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
          <p style="margin:0 0 20px;font-size:13px;line-height:1.5;word-break:break-all;"><a href="${escapar(boton.url)}" style="color:${MARCA.enlace};">${escapar(boton.url)}</a></p>` : '';

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapar(asunto)}</title>
<style>
  @media (max-width: 600px) {
    .marco { padding: 12px !important; }
    .cuerpo { padding: 24px 20px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${MARCA.lienzo};font-family:${FUENTE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapar(previo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${MARCA.lienzo}">
  <tr><td class="marco" align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td bgcolor="${MARCA.cabecera}" style="padding:20px 32px;border-radius:16px 16px 0 0;border-bottom:4px solid ${MARCA.acento};font-size:18px;font-weight:700;color:${MARCA.sobreCabecera};">${escapar(NOMBRE)}</td></tr>
      <tr><td class="cuerpo" bgcolor="${MARCA.superficie}" style="padding:32px;border:1px solid ${MARCA.filete};border-top:0;border-radius:0 0 16px 16px;">
        <h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;color:${MARCA.titulo};">${escapar(titulo)}</h1>
        ${p(saludo)}
        ${parrafos.map((t) => p(t)).join('\n        ')}${bloqueDetalles}${bloqueBoton}
        ${nota ? `<p style="margin:0;padding-top:16px;border-top:1px solid ${MARCA.filete};font-size:13px;line-height:1.5;color:${MARCA.textoSuave};">${escapar(nota)}</p>` : ''}
      </td></tr>
      <tr><td align="center" style="padding:20px 16px;font-size:12px;line-height:1.5;color:${MARCA.textoSuave};">
        ${escapar(NOMBRE)} · El cuidado de tu mascota llega a tu puerta.<br>Este es un mensaje automático; no respondas a este correo.${bloqueGestion}
        <br><br>${legal.lineas.map(escapar).join('<br>')}${legal.enlaces.length ? `<br>${legal.enlaces.map(([t, u]) => `<a href="${escapar(u)}" style="color:${MARCA.enlace};">${escapar(t)}</a>`).join(' · ')}` : ''}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;

  const texto = [
    titulo, '', saludo, '', ...parrafos.flatMap((t) => [t, '']),
    ...(detalles?.length ? [...detalles.map(([k, v]) => `${k}: ${v}`), ''] : []),
    ...(boton ? [`${boton.texto}: ${boton.url}`, ''] : []),
    ...(nota ? [nota, ''] : []),
    '--', `${NOMBRE}. Este es un mensaje automático; no respondas a este correo.`,
    ...(gestion ? [`Gestionar mis preferencias de aviso: ${gestion}`] : []),
    '', ...legal.lineas, ...legal.enlaces.map(([t, u]) => `${t}: ${u}`),
  ].join('\n');

  return { asunto, html, texto };
}

/** Registro recibido: hay que activar la cuenta. */
export function activacion({ nombres, url, horas }) {
  return componer({
    asunto: 'Activa tu cuenta de PetCare 360°',
    previo: 'Recibimos tu registro. Falta un paso: activar tu cuenta.',
    titulo: 'Activa tu cuenta',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      'Recibimos tu registro en PetCare 360°. Para empezar a agendar visitas, confirma que este correo es tuyo.',
      `El enlace vence en ${horas} horas y solo se puede usar una vez.`,
    ],
    boton: { texto: 'Activar mi cuenta', url },
    nota: 'Si no creaste esta cuenta, no la actives e ignora este mensaje: sin activación nadie puede usarla.',
    motivo: 'Recibiste este correo porque se registró una cuenta de PetCare 360° con esta dirección.',
  });
}

/** Invitación a un profesional: la cuenta la creó la administración y él elige su contraseña. */
export function activacionProfesional({ nombres, cargo, invitadoPor, url, horas }) {
  return componer({
    asunto: 'Activa tu acceso a PetCare 360°',
    previo: 'Te crearon una cuenta de profesional. Falta elegir tu contraseña.',
    titulo: 'Activa tu acceso',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `${invitadoPor ? `${invitadoPor} te creó` : 'La administración te creó'} una cuenta de profesional en PetCare 360°${cargo ? ` con el cargo de ${cargo}` : ''}.`,
      'Para entrar y ver tu agenda, confirma este correo y elige tu contraseña con el botón de abajo.',
      `El enlace vence en ${horas} horas y solo se puede usar una vez.`,
    ],
    boton: { texto: 'Elegir mi contraseña', url },
    nota: 'Si no esperabas esta invitación, ignora este mensaje: sin activación nadie puede usar la cuenta.',
    motivo: 'Recibiste este correo porque la administración de PetCare 360° registró esta dirección como cuenta de profesional.',
  });
}

/** Cuenta activada: bienvenida. */
export function bienvenida({ nombres, url }) {
  return componer({
    asunto: '¡Bienvenido a PetCare 360°! Tu cuenta está activa',
    previo: 'Tu cuenta está activa. Registra a tu mascota y agenda su primera visita.',
    titulo: 'Tu cuenta está activa',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      'Ya puedes usar PetCare 360°.',
      'Empieza registrando a tu mascota; después podrás agendar consultas, vacunas, baño y peluquería a domicilio.',
    ],
    boton: { texto: 'Entrar a PetCare 360°', url },
  });
}

/** Restablecimiento de contraseña. */
export function restablecimiento({ nombres, url, minutos }) {
  return componer({
    asunto: 'Restablece tu contraseña de PetCare 360°',
    previo: 'Crea una contraseña nueva con este enlace.',
    titulo: 'Restablece tu contraseña',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      'Recibimos una solicitud para crear una contraseña nueva para tu cuenta.',
      `El enlace vence en ${minutos} minutos y solo se puede usar una vez.`,
    ],
    boton: { texto: 'Crear contraseña nueva', url },
    nota: 'Si no lo solicitaste, ignora este mensaje: tu contraseña no cambia.',
    motivo: 'Recibiste este correo porque alguien solicitó restablecer la contraseña de la cuenta de PetCare 360° con esta dirección.',
  });
}
