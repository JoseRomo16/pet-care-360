import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, ClipboardList, Star } from 'lucide-react'
import { useHistorialProfesional } from '../../lib/queries'
import { fechaCorta, hora } from '../../lib/format'
import type { VisitaHistorial } from '../../lib/types'
import { Boton, Chip, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'

const unaDecimal = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function Calificacion({ v }: { v: VisitaHistorial }) {
  if (v.estado === 'No atendida') return <Chip tono="aviso">{v.motivo === 'Cliente ausente' ? 'Cliente ausente' : 'No atendida'}</Chip>
  if (!v.calificacion) return <span className="pc-muted">Sin calificar</span>
  return (
    <span className="pc-historial-pro__nota">
      <Star size={16} aria-hidden="true" />
      <span className="pc-numerico">{v.calificacion.puntaje}</span><span className="pc-sr"> de 5 estrellas</span><span aria-hidden="true"> de 5</span>
    </span>
  )
}

/**
 * Historial del profesional (QA P3-9): sus visitas ya atendidas, con la calificación y el comentario que dejó el cliente, y su promedio.
 * Solo lo suyo; del cliente no se muestra nada (la API no lo envía).
 */
export default function Historial() {
  const [pagina, setPagina] = useState(1)
  const q = useHistorialProfesional(pagina)
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Historial" sub="Tus visitas ya atendidas y lo que dijeron tus clientes." volver={{ to: '/personal', texto: 'Agenda' }} />
      <Consulta q={q} esqueleto="lista" filas={4}>
        {(h) => {
          const { realizadas, calificacion } = h.resumen
          const paginas = Math.max(1, Math.ceil(h.meta.total / h.meta.limit))
          return (
            <>
              <ul className="pc-resumen pc-historial-pro__cifras" aria-label="Resumen de tus visitas">
                <li className="pc-resumen__celda">
                  <div className="pc-resumen__item">
                    <span className="pc-resumen__label">Visitas realizadas</span>
                    <span className="pc-resumen__valor pc-numerico">{realizadas}</span>
                  </div>
                </li>
                <li className="pc-resumen__celda">
                  <div className="pc-resumen__item">
                    <span className="pc-resumen__label">Calificación promedio</span>
                    <span className="pc-resumen__valor pc-numerico">{calificacion.promedio === null ? 'Sin calificar' : `${unaDecimal(calificacion.promedio)} de 5`}</span>
                    <span className="pc-resumen__contexto">{calificacion.cantidad} {calificacion.cantidad === 1 ? 'calificación' : 'calificaciones'}</span>
                  </div>
                </li>
              </ul>
              {h.data.length === 0 ? (
                <Vacio icono={ClipboardList} titulo="Aún no hay visitas atendidas" texto="Cuando termines una visita, quedará aquí con lo que opine el cliente." />
              ) : (
                <Seccion titulo="Visitas atendidas">
                  <ul className="pc-lista">
                    {h.data.map((v) => (
                      <li key={v.id_cita}>
                        <Link to={`/personal/citas/${v.id_cita}`} className="pc-fila">
                          <span className="pc-fila__cuerpo">
                            <span className="pc-fila__titulo">{v.servicio} para {v.mascota}</span>
                            <span className="pc-fila__meta"><span className="pc-numerico">{fechaCorta(v.fecha)}, {hora(v.hora_inicio)}</span></span>
                            {v.calificacion?.comentario && <span className="pc-historial-pro__comentario">«{v.calificacion.comentario}»</span>}
                          </span>
                          <span className="pc-fila__fin"><Calificacion v={v} /><ChevronRight size={18} aria-hidden="true" /></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {paginas > 1 && (
                    <nav className="pc-historial-pro__paginas" aria-label="Páginas del historial">
                      <Boton variante="secondary" pequeno icono={ChevronLeft} disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</Boton>
                      <span className="pc-texto pc-muted" aria-live="polite">Página {pagina} de {paginas}</span>
                      <Boton variante="secondary" pequeno disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente<ChevronRight size={16} aria-hidden="true" /></Boton>
                    </nav>
                  )}
                </Seccion>
              )}
            </>
          )
        }}
      </Consulta>
    </div>
  )
}
