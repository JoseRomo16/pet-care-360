import { Link } from 'react-router'
import { Users } from 'lucide-react'
import { dinero, fechaCorta } from '../../../lib/format'
import { dineroODefinir, textoCalificacion, textoPorcentaje, useProfesionales, type AlertasProfesionales, type FilaProfesional, type Rango, type TablaProfesionales } from '../../../lib/finanzas'
import { Alerta, Consulta, Seccion, Vacio } from '../../../components/ui'
import { CeldaFila, Tabla } from '../../../components/kit'
import { AvisoPrueba, Cifra } from './comun'
import { useParamsUrl } from './estado-url'
import { ProfesionalDetalle } from './ProfesionalDetalle'

/** Lo que pide atención: profesionales sin porcentaje (no se calcula su pago) y visitas realizadas sin cobro (valen $0). */
function Alertas({ a }: { a: AlertasProfesionales }) {
  return (
    <>
      {a.sin_porcentaje.length > 0 && (
        <Alerta tipo="aviso">
          <strong>Sin porcentaje de pago:</strong> {a.sin_porcentaje.map((p) => p.nombre).join(', ')}. No se calcula lo que se les debe hasta que lo definas en{' '}
          <Link to="/admin/personal">Personal</Link>.
        </Alerta>
      )}
      {a.sin_cobro.total > 0 && (
        <Alerta tipo="aviso">
          <strong>{a.sin_cobro.total} {a.sin_cobro.total === 1 ? 'visita realizada sin cobro' : 'visitas realizadas sin cobro'}</strong> (valen $0).
          <details className="pc-fin-tabla-alterna">
            <summary>Ver {a.sin_cobro.visitas.length < a.sin_cobro.total ? `las ${a.sin_cobro.visitas.length} más recientes` : 'cuáles son'}</summary>
            <ul className="pc-fin__lista">
              {a.sin_cobro.visitas.map((v) => (
                <li key={v.id_cita}><Link to={`/admin/citas/${v.id_cita}`}>{fechaCorta(v.fecha)} · {v.servicio} · {v.profesional}</Link></li>
              ))}
            </ul>
          </details>
        </Alerta>
      )}
    </>
  )
}

function Fila({ f, enlace }: { f: FilaProfesional; enlace: string }) {
  return (
    <tr>
      <CeldaFila className="pc-fin__concepto">
        <Link to={enlace} className="pc-fin__enlace">{f.nombre}</Link>
        <span className="pc-tabla__secundario">{f.cargo}{f.estado === 'Inactivo' ? ' · Inactivo' : ''}</span>
        <span className="pc-fin__chip pc-solo-estrecho">{f.realizadas} {f.realizadas === 1 ? 'realizada' : 'realizadas'} · pago {textoPorcentaje(f.porcentaje).toLowerCase()}</span>
      </CeldaFila>
      <td className="pc-col-amplia pc-fin__visitas">
        {f.realizadas} {f.realizadas === 1 ? 'realizada' : 'realizadas'}
        <span className="pc-tabla__secundario">
          {f.clientes_ausentes} cliente ausente · {f.canceladas} {f.canceladas === 1 ? 'cancelada' : 'canceladas'} · {f.inasistencias_profesional} no asistió
        </span>
      </td>
      <td className="pc-tabla__num pc-col-amplia">{dinero(f.producido)}</td>
      <td className="pc-tabla__num pc-col-amplia">{textoPorcentaje(f.porcentaje)}</td>
      <td className="pc-tabla__num">{dineroODefinir(f.ganado)}</td>
      <td className="pc-tabla__num">{dineroODefinir(f.saldo.monto)}</td>
      <td className="pc-col-amplia">{textoCalificacion(f.calificacion)}</td>
    </tr>
  )
}

function Listo({ r }: { r: TablaProfesionales }) {
  const { enlace } = useParamsUrl()
  const sinDefinir = r.profesionales.reduce((a, f) => a + f.saldo.sin_definir, 0)
  return (
    <>
      <AvisoPrueba activo={r.modo_prueba} />
      <Alertas a={r.alertas} />
      <ul className="pc-resumen pc-fin-cifras" aria-label="Cifras de profesionales">
        <Cifra label="Producido" valor={dinero(r.totales.producido)} contexto={`${r.totales.realizadas} ${r.totales.realizadas === 1 ? 'visita realizada' : 'visitas realizadas'}`} />
        <Cifra label="Ganado en el periodo" valor={dinero(r.totales.ganado)}
          contexto={r.totales.visitas_sin_monto > 0 ? `No incluye ${r.totales.visitas_sin_monto} ${r.totales.visitas_sin_monto === 1 ? 'visita' : 'visitas'} sin porcentaje` : 'Lo que les corresponde por esas visitas'} />
        <Cifra label="Por pagar (todas las fechas)" valor={dinero(r.totales.saldo)}
          contexto={sinDefinir > 0 ? `${sinDefinir === 1 ? 'Falta' : 'Faltan'} ${sinDefinir} ${sinDefinir === 1 ? 'visita' : 'visitas'} sin porcentaje` : 'No depende del periodo'} />
      </ul>
      {r.profesionales.length === 0 ? (
        <Vacio icono={Users} titulo="Aún no hay profesionales" texto="Cuando registres personal y se hagan visitas, aquí verás cuánto produjo cada uno." />
      ) : (
        <Seccion titulo="Por profesional">
          <Tabla etiqueta="Producción por profesional" className="pc-fin-tabla" columnas={[
            { texto: 'Profesional' }, { texto: 'Visitas', amplia: true }, { texto: 'Producido', num: true, amplia: true }, { texto: 'Porcentaje', num: true, amplia: true },
            { texto: 'Ganado', num: true }, { texto: 'Por pagar', num: true }, { texto: 'Calificación', amplia: true },
          ]}>
            {r.profesionales.map((f) => <Fila key={f.id_personal} f={f} enlace={enlace({ prof: String(f.id_personal) })} />)}
          </Tabla>
        </Seccion>
      )}
      <p className="pc-texto pc-muted">
        Producido = lo que valen las visitas hechas (o con el cliente ausente) en el periodo. Ganado = ese valor por el porcentaje de cada profesional, fijado cuando se
        hizo la visita. «Por pagar» es todo lo que aún no se ha pagado, sin importar el periodo. «Canceladas» no distingue si canceló el cliente o el equipo.
        La app solo registra los pagos; no mueve dinero.
      </p>
    </>
  )
}

/** Pestaña «Profesionales»: comparativo del periodo o, con `prof` en la URL, el detalle de uno. */
export function Profesionales({ rango }: { rango: Rango }) {
  const { get } = useParamsUrl()
  const id = Number(get('prof'))
  const q = useProfesionales(rango, !(id > 0))
  if (id > 0) return <ProfesionalDetalle id={id} rango={rango} />
  return (
    <div className={`pc-fin-bloque${q.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={q.isPlaceholderData || undefined}>
      <Consulta q={q} esqueleto="tabla">{(r) => <Listo r={r} />}</Consulta>
    </div>
  )
}
