import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Clock, MessageCircle, TriangleAlert } from 'lucide-react'
import { mensajeDeError } from '../lib/api'
import { correoDeSoporteDelError, instante, textoPlazo, type EstadoAyuda, type PlazoAyuda, type SolicitudAyuda } from '../lib/ayuda'
import { Alerta, Boton, Chip } from './ui'

export function ChipEstadoAyuda({ estado }: { estado: EstadoAyuda }) {
  return <Chip tono={estado === 'Abierta' ? 'aviso' : estado === 'Respondida' ? 'exito' : 'neutro'}>{estado}</Chip>
}

/** El plazo legal de «Mis datos personales»: el color nunca va solo (lleva ícono y la frase completa). */
export function ChipPlazo({ plazo, estado, admin = false }: { plazo: PlazoAyuda; estado: EstadoAyuda; admin?: boolean }) {
  // Ya respondida: el plazo dejó de correr. Al equipo le queda cerrarla (si la persona escribió de nuevo, ya lo dice «Abierta»).
  if (plazo.nivel === 'respondida') return admin && estado === 'Respondida' ? <Chip tono="neutro" icono={Clock}>Por cerrar</Chip> : null
  const texto = textoPlazo(plazo)
  if (plazo.nivel === 'vencida') return <Chip tono="peligro" icono={TriangleAlert}>{texto}</Chip>
  if (plazo.nivel === 'por_vencer') return <Chip tono="aviso" icono={Clock}>{texto}</Chip>
  return <Chip tono={plazo.nivel === 'cerrada' ? 'neutro' : 'info'} icono={Clock}>{texto}</Chip>
}

const nombreTipo = (s: Pick<SolicitudAyuda, 'tipo_datos'>) => (s.tipo_datos === 'reclamo' ? 'Reclamo' : s.tipo_datos === 'consulta' ? 'Consulta' : null)

/** Una solicitud en una lista (la de la persona y la bandeja del administrador). Todo el renglón es el enlace. */
export function FilaSolicitud({ s, to, admin = false }: { s: SolicitudAyuda; to: string; admin?: boolean }) {
  const tipo = nombreTipo(s)
  const quien = admin && s.persona ? `${s.persona.nombre} · ${s.persona.rol === 'Personal' ? 'Profesional' : 'Cliente'}` : null
  const espera = admin && s.estado === 'Abierta' && s.sin_responder_desde ? `Espera desde ${instante(s.sin_responder_desde)}` : `Actualizada ${instante(s.actualizada_en)}`
  return (
    <li className="pc-ayuda-fila">
      <Link className="pc-ayuda-fila__enlace" to={to}>
        <span className="pc-ayuda-fila__cabeza">
          <span className="pc-ayuda-fila__asunto">{s.asunto}</span>
          <span className="pc-ayuda-fila__chips">
            {s.respuesta_nueva && <Chip tono="info" icono={MessageCircle}>Respuesta nueva</Chip>}
            <ChipEstadoAyuda estado={s.estado} />
            {s.plazo && s.estado !== 'Cerrada' && <ChipPlazo plazo={s.plazo} estado={s.estado} admin={admin} />}
          </span>
        </span>
        <span className="pc-ayuda-fila__meta">{[quien, tipo ? `${s.categoria_nombre} · ${tipo}` : s.categoria_nombre, espera].filter(Boolean).join(' · ')}</span>
        {s.extracto && <span className="pc-ayuda-fila__extracto">{s.extracto}</span>}
      </Link>
    </li>
  )
}

/** Anterior / Siguiente para listas largas (30 por página como máximo). */
export function PaginadorAyuda({ pagina, total, limite, onCambiar }: { pagina: number; total: number; limite: number; onCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / limite))
  if (paginas <= 1) return null
  return (
    <nav className="pc-ayuda-paginas" aria-label="Páginas de solicitudes">
      <Boton variante="secondary" pequeno icono={ChevronLeft} disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>Anterior</Boton>
      <span className="pc-texto pc-muted" aria-live="polite">Página {pagina} de {paginas}</span>
      <Boton variante="secondary" pequeno disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}>Siguiente<ChevronRight size={16} aria-hidden="true" /></Boton>
    </nav>
  )
}

/**
 * Se llegó a un tope (de solicitudes abiertas, de envíos por día o del límite por IP). No se pierde nada: lo escrito sigue en el formulario
 * y el correo de soporte queda a un toque, con el asunto y el mensaje ya puestos (para quien prefiera escribir por ahí).
 */
export function AvisoTope({ error, asunto, mensaje, base }: { error: unknown; asunto: string; mensaje: string; base: string }) {
  const correo = correoDeSoporteDelError(error)
  const href = correo
    ? `mailto:${correo}?subject=${encodeURIComponent(asunto ? `Necesito ayuda: ${asunto}` : 'Necesito ayuda')}&body=${encodeURIComponent(mensaje.slice(0, 1500))}`
    : null
  return (
    <Alerta tipo="aviso">
      <p><strong>Por ahora no podemos recibir más desde la app.</strong> {mensajeDeError(error)}</p>
      <p>Lo que escribiste sigue aquí: no se perdió.</p>
      <p className="pc-ayuda-tope__enlaces">
        <Link to={base}>Ver mis solicitudes</Link>
        {href && correo && <a href={href}>Escribir a {correo}</a>}
      </p>
    </Alerta>
  )
}
