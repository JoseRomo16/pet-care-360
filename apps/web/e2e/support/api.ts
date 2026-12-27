import { API_URL, WEB_URL } from './entorno'
import { activacionDe } from './correo'
import type { Propietario } from './datos'

async function llamar<T>(metodo: string, ruta: string, opciones: { body?: unknown; token?: string } = {}): Promise<T> {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: WEB_URL, ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}) },
    body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body),
  })
  const json = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${JSON.stringify(json)}`)
  return json as T
}

/** Registro + activación por el correo real (Mailpit) + inicio de sesión. Solo para preparar escenarios. */
export async function clienteActivo(p: Propietario): Promise<{ token: string; id_usuario: number }> {
  await llamar('POST', '/auth/register', {
    body: {
      tipo_documento: 'CC', numero_documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, correo: p.correo,
      telefono: p.celular, direccion: p.direccion, ciudad: p.ciudad, contrasena: p.contrasena,
      autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
    },
  })
  const enlace = await activacionDe(p.correo)
  const token = new URL(enlace, WEB_URL).searchParams.get('token')
  await llamar('POST', '/auth/activar', { body: { token, contrasena: p.contrasena } })
  const r = await llamar<{ token: string; usuario: { id_usuario: number } }>('POST', '/auth/login', { body: { correo: p.correo, contrasena: p.contrasena } })
  return { token: r.token, id_usuario: r.usuario.id_usuario }
}

export async function registrarMascota(token: string, nombre: string): Promise<number> {
  await llamar('POST', '/consentimientos', { token, body: { tipos: ['datos_mascota'], origen: 'mascota' } })
  const m = await llamar<{ id_mascota: number }>('POST', '/mascotas', { token, body: { nombre, especie: 'Canino', sexo: 'M' } })
  return m.id_mascota
}

/** El administrador crea un profesional con cuenta: queda pendiente y su invitación llega por correo (sin contraseña). */
export async function profesionalInvitado(p: Propietario): Promise<void> {
  const admin = await llamar<{ token: string }>('POST', '/auth/login', { body: { correo: 'admin@petcare360.co', contrasena: 'Admin123*' } })
  await llamar('POST', '/personal', {
    token: admin.token,
    body: {
      numero_documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, cargo: 'Estilista', telefono: p.celular, correo: p.correo,
      cuenta: { direccion: p.direccion, ciudad: p.ciudad, autoriza_datos: true },
    },
  })
}
