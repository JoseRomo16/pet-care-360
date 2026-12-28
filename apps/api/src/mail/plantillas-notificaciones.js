// Plantillas de los avisos opcionales (citas, "en camino", controles y vacunas, agenda).
// Usan la misma estructura y los mismos colores (MARCA) que plantillas.js. Todos incluyen el
// enlace para gestionar preferencias, porque el destinatario puede desactivarlos en su perfil.
import { componer } from './plantillas.js';

const ZONA = 'America/Bogota';

/** 'YYYY-MM-DD' → «martes, 22 de diciembre de 2026». Es una fecha de calendario: sin zona. */
export function fechaLarga(fecha) {
  const [a, m, d] = String(fecha).slice(0, 10).split('-').map(Number);
  const t = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(Date.UTC(a, m - 1, d)));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** 'HH:MM[:SS]' → «9:30 a. m.» */
export function horaCorta(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const sufijo = h < 12 ? 'a. m.' : 'p. m.';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${sufijo}`;
}

/** Instante → hora local de Bogotá «9:30 a. m.». */
export function horaBogota(instante) {
  return new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA })
    .format(instante).replace(/[\u00a0\u202f]/g, ' ');
}

/** Quita el punto final: «a. m.» ya lo trae y la frase no debe cerrar con «a. m..». */
const sinPunto = (t) => String(t).replace(/\.$/, '');

const detallesCita = ({ mascota, servicio, fecha, hora, direccion, profesional }) => [
  ['Mascota', mascota],
  ['Servicio', servicio],
  ['Fecha', fechaLarga(fecha)],
  ['Hora', horaCorta(hora)],
  ...(direccion ? [['Dirección', direccion]] : []),
  ...(profesional ? [['Profesional', profesional]] : []),
];

/** Cliente: la cita quedó programada. */
export function citaProgramada({ nombres, url, gestion, limite, pocoMargen, espera, ...cita }) {
  return componer({
    asunto: `Cita programada: ${cita.servicio} para ${cita.mascota}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: 'Tu cita está programada',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      'Agendamos la visita a domicilio. Estos son los datos:',
      ...(limite ? [`Puedes cancelar o reprogramar desde la app hasta ${sinPunto(limite)}. Después de ese momento ya no podrás hacerlo desde la app: escríbenos desde Ayuda y revisaremos tu caso.${pocoMargen ? ' Reservaste con poco tiempo: casi no tendrás margen para cancelar.' : ''}`] : []),
      // Solo con la política de inasistencia activa (espera = minutos de espera del profesional).
      ...(espera ? [`Asegúrate de que alguien reciba al profesional: si nadie abre tras ${espera} minutos de espera y una llamada, la visita no se devuelve (ni el pago ni el uso del plan).`] : []),
    ],
    detalles: detallesCita(cita),
    boton: { texto: 'Ver mi cita', url },
    gestion,
  });
}

const antes = (a) => `${fechaLarga(a.fecha)}, ${horaCorta(a.hora)}`;

/** Cliente: su cita cambió de fecha u hora (la reprogramó el equipo; la cita queda por reconfirmar). */
export function citaReprogramada({ nombres, url, gestion, anterior, ...cita }) {
  return componer({
    asunto: `Cita reprogramada: ${cita.servicio} de ${cita.mascota}`,
    previo: `Nuevo horario: ${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: 'Tu cita fue reprogramada',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `Cambiamos el horario de la visita (antes: ${antes(anterior)}). Te avisaremos cuando quede confirmada.`,
    ],
    detalles: detallesCita(cita),
    boton: { texto: 'Ver mi cita', url },
    gestion,
  });
}

/** Cliente: recordatorio 24 h o 2 h antes. */
export function recordatorioCita({ nombres, cuando, url, gestion, limite, ...cita }) {
  const anticipo = cuando === '2h' ? 'en unas 2 horas' : 'mañana';
  return componer({
    asunto: `Recordatorio: ${cita.servicio} de ${cita.mascota} ${anticipo}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: cuando === '2h' ? 'Tu visita es en unas horas' : 'Tu visita es mañana',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `Te recordamos la visita a domicilio de ${cita.mascota}. Asegúrate de que alguien pueda recibir al profesional.`,
      ...(cuando === '24h' && limite ? [`Puedes cancelar o reprogramar desde la app hasta ${sinPunto(limite)}. Después ya no será posible desde la app.`] : []),
    ],
    detalles: detallesCita(cita),
    boton: { texto: 'Ver mi cita', url },
    gestion,
  });
}

/** Cliente: el profesional salió hacia la dirección. */
export function enCamino({ nombres, profesional, cargo, llegada, direccion, mascota, servicio, url, gestion }) {
  const primer = String(profesional).split(' ')[0];
  return componer({
    asunto: `${primer} va en camino a tu casa`,
    previo: `Llegada estimada: ${llegada}.`,
    titulo: 'Tu profesional va en camino',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `${primer} (${String(cargo).toLowerCase()}) salió hacia tu dirección para atender a ${mascota}.`,
    ],
    detalles: [
      ['Llegada estimada', llegada],
      ['Servicio', servicio],
      ['Dirección', direccion],
    ],
    boton: { texto: 'Ver mi cita', url },
    nota: 'La hora es una estimación del profesional; puede variar por el tráfico.',
    gestion,
  });
}

/** Cliente: cita cancelada (por el profesional o la administración). */
export function citaCancelada({ nombres, url, gestion, motivo, ...cita }) {
  return componer({
    asunto: `Cita cancelada: ${cita.servicio} de ${cita.mascota}`,
    previo: `Se canceló la visita del ${fechaLarga(cita.fecha)}.`,
    titulo: 'Tu cita fue cancelada',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      'La siguiente visita se canceló. Puedes agendar otra cuando quieras.',
      ...(motivo ? [`Motivo: ${motivo}`] : []),
      'Si pagaste esta visita o usabas un plan, te devolvemos el valor o el uso.',
    ],
    detalles: detallesCita({ ...cita, profesional: null }),
    boton: { texto: 'Agendar de nuevo', url },
    gestion,
  });
}

/** Cliente: se acerca el próximo control o refuerzo de vacuna. */
export function recordatorioSalud({ nombres, mascota, esVacuna, nombre, fecha, dias, url, gestion }) {
  const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
  const que = esVacuna ? `el refuerzo de ${nombre}` : `el próximo control (${nombre})`;
  return componer({
    asunto: `${esVacuna ? 'Vacuna' : 'Control'} de ${mascota}: ${cuando}`,
    previo: `${esVacuna ? 'Refuerzo de vacuna' : 'Control de salud'} para ${mascota}: ${fechaLarga(fecha)}.`,
    titulo: esVacuna ? 'Se acerca un refuerzo de vacuna' : 'Se acerca un control de salud',
    saludo: `Hola, ${nombres}:`,
    parrafos: [`A ${mascota} le corresponde ${que} ${cuando}. Agenda la visita a domicilio para mantener su salud al día.`],
    detalles: [['Mascota', mascota], [esVacuna ? 'Vacuna' : 'Control', nombre], ['Fecha indicada', fechaLarga(fecha)]],
    boton: { texto: 'Agendar visita', url },
    gestion,
  });
}

/** Personal: nueva cita asignada. */
export function agendaNueva({ nombres, url, gestion, ...cita }) {
  return componer({
    asunto: `Nueva cita asignada: ${cita.servicio} (${fechaLarga(cita.fecha)})`,
    previo: `${cita.mascota}, ${horaCorta(cita.hora)}`,
    titulo: 'Tienes una cita nueva',
    saludo: `Hola, ${nombres}:`,
    parrafos: ['Se agregó una visita a tu agenda.'],
    detalles: detallesCita({ ...cita, profesional: null }),
    boton: { texto: 'Ver en mi agenda', url },
    gestion,
  });
}

/** Personal: una cita de su agenda se canceló. */
export function agendaCancelada({ nombres, url, gestion, ...cita }) {
  return componer({
    asunto: `Cita cancelada en tu agenda: ${cita.servicio} (${fechaLarga(cita.fecha)})`,
    previo: `${cita.mascota}, ${horaCorta(cita.hora)}`,
    titulo: 'Se canceló una cita de tu agenda',
    saludo: `Hola, ${nombres}:`,
    parrafos: ['Esta visita ya no se realizará; el horario queda libre.'],
    detalles: detallesCita({ ...cita, profesional: null }),
    boton: { texto: 'Ver mi agenda', url },
    gestion,
  });
}

/** Personal: una cita de su agenda cambió de fecha u hora (o le llegó desde otro profesional). */
export function agendaReprogramada({ nombres, url, gestion, anterior, ...cita }) {
  return componer({
    asunto: `Cita reprogramada en tu agenda: ${cita.servicio} (${fechaLarga(cita.fecha)})`,
    previo: `${cita.mascota}, ${horaCorta(cita.hora)}`,
    titulo: 'Cambió el horario de una cita',
    saludo: `Hola, ${nombres}:`,
    parrafos: [`La visita se movió (antes: ${antes(anterior)}). Revisa tu agenda con el nuevo horario.`],
    detalles: detallesCita({ ...cita, profesional: null }),
    boton: { texto: 'Ver en mi agenda', url },
    gestion,
  });
}

const pesos = (v) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(v));

/** Cliente: se registró la devolución de una atención pagada y cancelada (transaccional). */
export function devolucionSolicitada({ nombres, monto, automatica, servicio, mascota, fecha, hora, url }) {
  return componer({
    asunto: `Devolución en proceso: ${servicio} de ${mascota}`,
    previo: `Devolución de ${pesos(monto)} por tu cita.`,
    titulo: 'Estamos procesando tu devolución',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `Registramos la devolución de ${pesos(monto)} por tu cita de ${servicio} para ${mascota} (${fechaLarga(fecha)}, ${horaCorta(hora)}).`,
      automatica
        ? 'Se devuelve por el mismo medio de pago; según tu banco puede tardar unos días en verse reflejada.'
        : 'Procesaremos tu devolución y te avisaremos por este medio cuando esté lista.',
    ],
    boton: { texto: 'Ver mi cita', url },
  });
}

/** Cliente: la devolución quedó procesada (transaccional). */
export function devolucionProcesada({ nombres, monto, servicio, mascota, url }) {
  return componer({
    asunto: `Devolución procesada: ${servicio} de ${mascota}`,
    previo: `Devolvimos ${pesos(monto)}.`,
    titulo: 'Tu devolución fue procesada',
    saludo: `Hola, ${nombres}:`,
    parrafos: [`Procesamos la devolución de ${pesos(monto)} por tu cita de ${servicio} para ${mascota}. Según tu banco puede tardar unos días en verse reflejada.`],
    boton: { texto: 'Ver mi cita', url },
  });
}

/**
 * Cliente: la visita quedó «No atendida» (transaccional: se envía aunque haya desactivado los recordatorios).
 * `motivo`: 'Cliente ausente' (no se devuelve; el uso del plan se descuenta) o 'Profesional no asistió' (se devuelve).
 * No inventa canales de contacto: remite a «Ayuda» (el correo es automático, no admite respuestas).
 */
export function citaNoAtendida({ nombres, url, motivo, conPlan, espera, ...cita }) {
  const ausente = motivo === 'Cliente ausente';
  const parrafos = ausente
    ? [
      `El profesional llegó a la dirección en el horario acordado, esperó ${espera} minutos e intentó comunicarse contigo, pero no fue posible realizar la visita. Por eso quedó marcada como «No atendida».`,
      conPlan
        ? 'De acuerdo con los Términos, el uso de tu plan se descontó.'
        : 'De acuerdo con los Términos, no se devuelve el valor pagado.',
      'Si crees que hubo un error o tuviste una emergencia, escríbenos desde Ayuda y revisaremos tu caso.',
    ]
    : [
      'Lamentamos que nuestro profesional no pudo realizar la visita. Quedó registrada como «No atendida».',
      conPlan ? 'El uso volvió a tu plan: puedes agendar de nuevo.' : 'Te devolveremos el valor pagado y te avisaremos por este medio.',
      'Si necesitas ayuda, escríbenos desde Ayuda.',
    ];
  return componer({
    asunto: `Visita no atendida: ${cita.servicio} de ${cita.mascota}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: 'Tu visita quedó como no atendida',
    saludo: `Hola, ${nombres}:`,
    parrafos,
    detalles: detallesCita({ ...cita, profesional: null }),
    boton: { texto: 'Ver mi cita', url },
  });
}

/** Administración: se devolvió el uso de un plan que ya venció; hay que ampliar su vigencia para que el cliente lo use. */
export function planVencidoUsoDevuelto({ url, ...cita }) {
  return componer({
    asunto: `Plan vencido con un uso devuelto: ${cita.mascota}`,
    previo: 'Hay que ampliar la vigencia del plan.',
    titulo: 'Un uso devuelto no se puede usar',
    saludo: 'Hola:',
    parrafos: [
      `La visita de ${cita.servicio} para ${cita.mascota} (${fechaLarga(cita.fecha)}) quedó como no atendida por el profesional y el uso vuelve al plan, pero el plan ya venció.`,
      'Amplía la vigencia desde el detalle de la cita para que el cliente pueda usarlo.',
    ],
    boton: { texto: 'Abrir la cita', url },
    motivo: 'Recibes este aviso porque tu correo está configurado como destinatario de avisos de administración.',
  });
}

/** Cliente: el profesional confirmó la visita (el pago ya la había dejado programada). */
export function citaConfirmada({ nombres, url, gestion, profesional, ...cita }) {
  const primer = String(profesional).split(' ')[0];
  return componer({
    asunto: `${primer} confirmó tu visita: ${cita.servicio} para ${cita.mascota}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: 'Tu visita está confirmada',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `${primer} confirmó que atenderá a ${cita.mascota}. Ya está todo listo para la visita:`,
    ],
    detalles: detallesCita({ ...cita, profesional }),
    boton: { texto: 'Ver mi cita', url },
    nota: 'El día de la visita te avisaremos cuando el profesional salga hacia tu casa.',
    gestion,
  });
}

/** Cliente: la visita terminó; resumen y enlace para calificar. */
export function visitaTerminada({ nombres, url, gestion, profesional, ...cita }) {
  const primer = String(profesional).split(' ')[0];
  return componer({
    asunto: `Terminó la visita de ${cita.mascota}: cuéntanos cómo te fue`,
    previo: `${primer} registró la visita como realizada.`,
    titulo: 'Tu visita terminó',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `${primer} registró la visita de ${cita.mascota} como realizada. Este es el resumen:`,
      'En tu cita encontrarás lo que se hizo y las recomendaciones. Tu opinión nos ayuda a cuidar la calidad del servicio: ¿cómo fue la atención?',
    ],
    detalles: detallesCita({ ...cita, profesional }),
    boton: { texto: 'Ver la visita y calificar', url },
    gestion,
  });
}

/** Administración: un profesional avisó que no podrá atender una visita. */
export function profesionalNoPuede({ url, profesional, motivo, ...cita }) {
  return componer({
    asunto: `${profesional} no puede atender una visita: ${cita.mascota}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}. Hay que decidir.`,
    titulo: 'Un profesional no podrá atender',
    saludo: 'Hola:',
    parrafos: [
      `${profesional} avisó que no podrá atender la visita de ${cita.servicio} para ${cita.mascota} (${fechaLarga(cita.fecha)}, ${horaCorta(cita.hora)}).`,
      `Motivo que escribió: ${motivo}`,
      'La visita sigue a nombre de ese profesional y el cliente aún no sabe nada. Abre la cita para asignarla a otro profesional o cancelarla.',
    ],
    boton: { texto: 'Abrir la cita', url },
    motivo: 'Recibes este aviso porque tu correo está configurado como destinatario de avisos de administración.',
  });
}

/** Cliente: la administración le asignó otro profesional (cambia quién llega a su casa). */
export function profesionalCambiado({ nombres, url, gestion, profesional, anterior, ...cita }) {
  const primer = String(profesional).split(' ')[0];
  return componer({
    asunto: `Cambió tu profesional: ahora te atiende ${primer}`,
    previo: `${fechaLarga(cita.fecha)} a las ${horaCorta(cita.hora)}`,
    titulo: 'Tu visita tiene un nuevo profesional',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      `La fecha y la hora de la visita no cambian, pero ahora la atenderá ${profesional}${anterior ? ` en lugar de ${anterior}` : ''}.`,
      'Te avisaremos cuando confirme la visita.',
    ],
    detalles: detallesCita({ ...cita, profesional }),
    boton: { texto: 'Ver mi cita', url },
    gestion,
  });
}

// ── «Necesito ayuda» (transaccionales: responden a algo que la persona pidió, no dependen de las preferencias) ──

/** Párrafos de un texto de varias líneas: uno por bloque separado por línea en blanco (cada uno se escapa al componer). */
const enParrafos = (texto) => String(texto).split(/\n{2,}/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean);

/** Persona: confirmamos que recibimos su solicitud. En «datos personales» dice el plazo legal que ya publica la Política. */
export function ayudaRecibida({ nombres, id, asunto, categoria, plazo, url }) {
  // «Datos personales»: el correo NO repite lo que la persona escribió (ni el asunto): solo número, tipo, plazo y enlace.
  return componer({
    asunto: `Recibimos tu solicitud #${id}`,
    previo: plazo ? 'Te responderemos por la app y por este correo.' : `${asunto}. Te responderemos por la app y por este correo.`,
    titulo: 'Recibimos tu solicitud',
    saludo: `Hola, ${nombres}:`,
    parrafos: [
      plazo
        ? `Recibimos tu solicitud #${id} (${plazo.tipo === 'reclamo' ? 'reclamo' : 'consulta'} sobre tus datos personales). Un integrante del equipo la revisará y te responderá desde la app; cuando lo haga, también te avisaremos por este correo.`
        : `Recibimos tu solicitud #${id} («${asunto}», categoría ${categoria}). Un integrante del equipo la revisará y te responderá desde la app; cuando lo haga, también te avisaremos por este correo.`,
      ...(plazo
        ? [`Es una ${plazo.tipo === 'reclamo' ? 'solicitud de reclamo' : 'consulta'} sobre tus datos personales: según nuestra Política de tratamiento de datos, la respondemos en máximo ${plazo.dias} días hábiles (hasta el ${fechaLarga(plazo.fecha).toLowerCase()}).`]
        : []),
      'Si quieres agregar algo, puedes escribir en la misma conversación.',
    ],
    boton: { texto: 'Ver mi solicitud', url },
    motivo: 'Recibes este aviso porque enviaste una solicitud de ayuda desde tu cuenta de PetCare 360°.',
  });
}

/** Soporte: llegó una solicitud (o la persona volvió a escribir). «Datos personales» no lleva el texto: solo aviso y enlace. */
export function ayudaNueva({ id, persona, rol, categoria, asunto, extracto, plazo, nueva, url }) {
  // «Datos personales»: ni el asunto, ni el texto, ni el nombre; solo número, tipo, plazo y enlace (lo demás se ve en la bandeja).
  const tipo = plazo ? (plazo.tipo === 'reclamo' ? 'reclamo' : 'consulta') : null;
  return componer({
    asunto: plazo
      ? `${nueva ? 'Nueva solicitud' : 'Nuevo mensaje en la solicitud'} #${id} · datos personales (${tipo})`
      : `${nueva ? 'Nueva solicitud' : 'Nuevo mensaje en la solicitud'} #${id}: ${asunto}`,
    previo: plazo ? `Datos personales · ${tipo}` : `${persona} (${rol}) · ${categoria}`,
    titulo: nueva ? 'Nueva solicitud de ayuda' : 'La persona volvió a escribir',
    saludo: 'Hola:',
    parrafos: plazo
      ? [
        `${nueva ? 'Llegó la solicitud' : 'La persona volvió a escribir en la solicitud'} #${id}: ${tipo} sobre datos personales.`,
        plazo.respondida
          ? 'El equipo ya respondió esta solicitud; revisa el mensaje nuevo en la bandeja.'
          : `Hay que responderla a más tardar el ${fechaLarga(plazo.fecha).toLowerCase()} (${plazo.dias} días hábiles desde que se recibió).`,
        'Por ser de datos personales, el contenido solo se ve en la bandeja.',
        'Responde desde la bandeja de la app: así queda el registro y la persona recibe el aviso.',
      ]
      : [
        `${persona} (${rol}) ${nueva ? 'envió una solicitud' : 'respondió en la solicitud'} #${id} · ${categoria}: «${asunto}».`,
        ...(extracto ? [`Empieza así: ${extracto}`] : []),
        'Responde desde la bandeja de la app: así queda el registro y la persona recibe el aviso.',
      ],
    boton: { texto: 'Abrir la solicitud', url },
    motivo: 'Recibes este aviso porque tu correo es el buzón de soporte de PetCare 360°.',
  });
}

/** Persona: el equipo respondió. Con el texto, salvo en «datos personales» (ahí solo aviso y enlace). */
export function ayudaRespuesta({ nombres, id, asunto, texto, plazo, url }) {
  // «Datos personales» (plazo presente): sin el texto de la respuesta ni el asunto; solo número, tipo y enlace.
  return componer({
    asunto: `Respuesta a tu solicitud #${id}`,
    previo: texto ? 'El equipo de PetCare 360° respondió tu solicitud.' : 'Tienes una respuesta nueva en la app.',
    titulo: 'Respondimos tu solicitud',
    saludo: `Hola, ${nombres}:`,
    parrafos: texto
      ? [`El equipo de PetCare 360° respondió tu solicitud #${id} («${asunto}»):`, ...enParrafos(texto)]
      : [`Tienes una respuesta nueva en tu solicitud #${id} (${plazo?.tipo === 'reclamo' ? 'reclamo' : 'consulta'} sobre tus datos personales). Por ser un tema de datos personales, la respuesta solo se muestra dentro de la app: ábrela con tu sesión iniciada.`],
    boton: { texto: 'Ver la conversación', url },
    nota: 'Puedes contestar desde la app, en la misma conversación.',
    motivo: 'Recibes este aviso porque enviaste una solicitud de ayuda desde tu cuenta de PetCare 360°.',
  });
}
