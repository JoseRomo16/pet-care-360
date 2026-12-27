import { useState } from 'react'
import { Star } from 'lucide-react'
import { useCalificacionesAdmin } from '../../lib/calificaciones'
import { fechaCorta } from '../../lib/format'
import { Consulta, Encabezado, Selector, Vacio } from '../../components/ui'
import { EstrellasFijas } from '../../components/Estrellas'

/** La calificación es un instante: se muestra el día en la zona del negocio. */
const diaBogota = (instante: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(instante))
const decimal = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Calificaciones que dejan los clientes tras una atención: promedio por profesional y comentarios (solo lectura). */
export default function Calificaciones() {
  const q = useCalificacionesAdmin()
  const [quien, setQuien] = useState('')
  const d = q.data
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Calificaciones" volver={{ to: '/admin/personal', texto: 'Personal' }}
        sub={d ? (d.total === 0 ? 'Aún no hay calificaciones.' : `${d.total} ${d.total === 1 ? 'calificación' : 'calificaciones'}, promedio ${decimal(d.promedio ?? 0)} de 5.`) : 'Lo que opinan los clientes de cada atención.'} />
      <Consulta q={q}>
        {(c) => {
          const filas = c.calificaciones.filter((x) => !quien || String(x.id_personal) === quien)
          return c.total === 0 ? (
            <Vacio icono={Star} titulo="Sin calificaciones" texto="Cuando un cliente califique una atención realizada, aparecerá aquí." />
          ) : (
            <>
              <ul className="pc-lista-tarjetas" aria-label="Promedio por profesional">
                {c.profesionales.map((p) => (
                  <li key={p.id_personal} className="pc-tarjeta">
                    <h2 className="pc-tarjeta__titulo">{p.profesional}</h2>
                    <p className="pc-texto pc-muted">{p.cargo}</p>
                    {p.total === 0 || p.promedio === null ? <p className="pc-texto pc-muted">Sin calificaciones</p> : (
                      <p className="pc-texto">
                        <EstrellasFijas puntaje={Math.round(p.promedio)} />{' '}
                        <strong className="pc-numerico">{decimal(p.promedio)}</strong> · {p.total} {p.total === 1 ? 'calificación' : 'calificaciones'}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <Selector label="Profesional" required={false} value={quien} onChange={(e) => setQuien(e.target.value)}>
                <option value="">Todos</option>
                {c.profesionales.filter((p) => p.total > 0).map((p) => <option key={p.id_personal} value={p.id_personal}>{p.profesional}</option>)}
              </Selector>
              <ul className="pc-lista-tarjetas" aria-label="Comentarios de los clientes">
                {filas.map((x) => (
                  <li key={x.id_calificacion} className="pc-tarjeta">
                    <div className="pc-plan-suscrito__cabeza">
                      <h3 className="pc-tarjeta__titulo">{x.servicio} · {x.mascota}</h3>
                      <EstrellasFijas puntaje={x.puntaje} />
                    </div>
                    <p className="pc-texto pc-muted">{x.cliente} · atendió {x.profesional} · {fechaCorta(diaBogota(x.fecha))}</p>
                    <p className="pc-texto">{x.comentario ?? <span className="pc-muted">Sin comentario.</span>}</p>
                  </li>
                ))}
              </ul>
            </>
          )
        }}
      </Consulta>
    </div>
  )
}
