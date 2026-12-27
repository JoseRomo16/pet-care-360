import { Link } from 'react-router'
import { ClipboardList, Scale, Scissors, Stethoscope, Syringe } from 'lucide-react'
import { esEstetica } from '../../lib/atencion'
import type { EstadoVacuna, HistorialMascota, TratamientoHistorial, VacunaHistorial } from '../../lib/types'
import { difKg, fechaCorta, fechaDiaMes, pesoKg } from '../../lib/format'
import { Chip, EventoTiempo, LineaTiempo, Vacio, type TonoChip } from '../../components/ui'
import '../../styles/salud.css'

// Historial de salud de la mascota (GET /mascotas/:id/historial): vacunas, peso y tratamientos.
// Compartido por la ficha del Cliente y, en versión compacta, por la atención del Personal.

const TONO_VACUNA: Record<EstadoVacuna, TonoChip> = {
  Vencida: 'peligro', 'Por vencer': 'aviso', 'Al día': 'exito', 'Sin refuerzo': 'neutro',
}

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** «1 vacuna vencida, 1 por vencer», «Todas al día» o «Sin refuerzos programados». */
function resumenVacunas(vs: VacunaHistorial[]): string {
  const vencidas = vs.filter((v) => v.estado === 'Vencida').length
  const porVencer = vs.filter((v) => v.estado === 'Por vencer').length
  if (vencidas || porVencer) {
    const partes: string[] = []
    if (vencidas) partes.push(cuenta(vencidas, 'vacuna vencida', 'vacunas vencidas'))
    if (porVencer) partes.push(vencidas ? `${porVencer} por vencer` : cuenta(porVencer, 'vacuna por vencer', 'vacunas por vencer'))
    return partes.join(', ')
  }
  return vs.some((v) => v.estado === 'Al día') ? 'Vacunas al día' : 'Sin refuerzos programados'
}

/** Vacunas en el orden de la API (las urgentes primero), con su estado escrito y en color. */
export function TarjetaVacunas({ vacunas, nombre, compacta = false }: { vacunas: VacunaHistorial[]; nombre: string; compacta?: boolean }) {
  if (vacunas.length === 0) {
    return (
      <div className="pc-tarjeta">
        <Vacio icono={Syringe} nivel="h3" titulo="Sin vacunas registradas"
          texto={`Cuando el veterinario aplique una vacuna a ${nombre}, verás aquí su próximo refuerzo.`} />
      </div>
    )
  }
  const urgente = vacunas.some((v) => v.estado === 'Vencida') ? 'peligro' : vacunas.some((v) => v.estado === 'Por vencer') ? 'aviso' : 'ok'
  return (
    <div className={`pc-tarjeta pc-salud${compacta ? ' pc-salud--compacta' : ''}`}>
      <p className={`pc-salud__resumen pc-salud__resumen--${urgente}`}>{resumenVacunas(vacunas)}</p>
      <ul className="pc-vacunas">
        {vacunas.map((v) => (
          <li key={v.id_tratamiento} className="pc-vacuna">
            <span className="pc-vacuna__icono" aria-hidden="true"><Syringe size={18} /></span>
            <span className="pc-vacuna__cuerpo">
              <span className="pc-vacuna__nombre">{v.nombre}</span>
              <span className="pc-vacuna__meta">
                <span>Aplicada el <span className="pc-numerico">{fechaCorta(v.aplicada)}</span></span>
                <span>{v.proxima ? <>Refuerzo: <span className="pc-numerico">{fechaCorta(v.proxima)}</span></> : 'Sin refuerzo programado'}</span>
              </span>
            </span>
            <span className="pc-vacuna__estado"><Chip tono={TONO_VACUNA[v.estado]}>{v.estado}</Chip></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Geometría del gráfico de peso (unidades del viewBox).
const ANCHO = 320
const ALTO = 96
const MARGEN = 8

/** Línea de peso: eje x proporcional al tiempo, y ajustada al rango con aire; sin ejes, con fechas extremas. */
function GraficoPeso({ pesos, nombre }: { pesos: HistorialMascota['pesos']; nombre: string }) {
  const ts = pesos.map((p) => Date.parse(`${p.fecha}T12:00:00Z`))
  const t0 = ts[0]
  const t1 = ts[ts.length - 1]
  const kgs = pesos.map((p) => p.peso_kg)
  let min = Math.min(...kgs)
  let max = Math.max(...kgs)
  const aire = Math.max((max - min) * 0.15, 0.25)
  min -= aire
  max += aire
  const x = (t: number) => MARGEN + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (ANCHO - 2 * MARGEN)
  const y = (kg: number) => MARGEN + (1 - (kg - min) / (max - min)) * (ALTO - 2 * MARGEN)
  const puntos = pesos.map((p, i) => ({ ...p, cx: x(ts[i]), cy: y(p.peso_kg) }))
  const primero = pesos[0]
  const ultimo = pesos[pesos.length - 1]
  const etiqueta = `Peso de ${nombre}: de ${pesoKg(primero.peso_kg)} el ${fechaCorta(primero.fecha)} a ${pesoKg(ultimo.peso_kg)} el ${fechaCorta(ultimo.fecha)}, ${pesos.length} mediciones.`
  return (
    <figure className="pc-peso__grafico">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={etiqueta} className="pc-peso__svg">
        <polyline className="pc-peso__linea" points={puntos.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')} />
        {puntos.map((p, i) => (
          <circle key={p.fecha} className={`pc-peso__punto${i === puntos.length - 1 ? ' pc-peso__punto--ultimo' : ''}`}
            cx={p.cx} cy={p.cy} r={i === puntos.length - 1 ? 5 : 4}>
            <title>{`${fechaCorta(p.fecha)}: ${pesoKg(p.peso_kg)}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="pc-peso__extremos" aria-hidden="true">
        <span><strong>{pesoKg(primero.peso_kg)}</strong>{fechaDiaMes(primero.fecha)}</span>
        <span><strong>{pesoKg(ultimo.peso_kg)}</strong>{fechaDiaMes(ultimo.fecha)}</span>
      </figcaption>
      <table className="pc-sr">
        <caption>Mediciones de peso de {nombre}</caption>
        <thead><tr><th scope="col">Fecha</th><th scope="col">Peso</th></tr></thead>
        <tbody>{pesos.map((p) => <tr key={p.fecha}><td>{fechaCorta(p.fecha)}</td><td>{pesoKg(p.peso_kg)}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** Peso más reciente en grande, cambio frente a la medición anterior y la curva en el tiempo. */
export function TarjetaPeso({ pesos, nombre, respaldo, compacta = false }: {
  pesos: HistorialMascota['pesos']; nombre: string
  /** Peso de la ficha (string NUMERIC) si ninguna visita lo ha registrado. */
  respaldo?: string | null
  compacta?: boolean
}) {
  const ultimo = pesos[pesos.length - 1]
  const anterior = pesos[pesos.length - 2]
  if (!ultimo && !respaldo) {
    return (
      <div className="pc-tarjeta">
        <Vacio icono={Scale} nivel="h3" titulo="Sin pesos registrados"
          texto={`El profesional anotará el peso de ${nombre} en cada visita y aquí verás cómo cambia.`} />
      </div>
    )
  }
  const valor = ultimo ? ultimo.peso_kg : Number(respaldo)
  const [cifra, unidad] = pesoKg(valor).split(' ')
  return (
    <div className={`pc-tarjeta pc-salud pc-peso${compacta ? ' pc-salud--compacta' : ''}`}>
      <p className="pc-peso__actual">
        <span className="pc-peso__cifra">{cifra}</span><span className="pc-peso__unidad">{unidad}</span>
      </p>
      <p className="pc-peso__contexto">
        {anterior
          ? <><span className="pc-numerico pc-peso__dif">{difKg(ultimo.peso_kg - anterior.peso_kg)}</span> desde el <span className="pc-numerico">{fechaDiaMes(anterior.fecha)}</span></>
          : ultimo ? <>Medido el <span className="pc-numerico">{fechaCorta(ultimo.fecha)}</span></> : 'Registrado en la ficha'}
      </p>
      {!compacta && pesos.length >= 2 && <GraficoPeso pesos={pesos} nombre={nombre} />}
    </div>
  )
}

/** Línea de tiempo de tratamientos: qué se hizo, quién, con qué y qué sigue. */
export function LineaTratamientos({ tratamientos, nombre, enlace }: {
  tratamientos: TratamientoHistorial[]; nombre: string
  /** Ruta al detalle de la cita del tratamiento (si el rol puede abrirla). */
  enlace?: (idCita: number) => string
}) {
  if (tratamientos.length === 0) {
    return (
      <div className="pc-tarjeta">
        <Vacio icono={ClipboardList} nivel="h3" titulo="Sin atenciones registradas todavía"
          texto={`Después de cada visita, aquí quedará lo que se le hizo a ${nombre} y las recomendaciones.`} />
      </div>
    )
  }
  return (
    <div className="pc-tarjeta">
      <LineaTiempo etiqueta={`Atenciones de ${nombre}`}>
        {tratamientos.map((t) => (
          <EventoTiempo key={t.id_tratamiento} fecha={t.fecha} tono="exito"
            titulo={enlace ? <Link className="pc-historial__enlace" to={enlace(t.id_cita)}>{t.tipo_tratamiento}</Link> : t.tipo_tratamiento}
            meta={`${t.servicio}, con ${t.profesional}`}
            detalle={t.descripcion}>
            {(t.medicamentos || t.recomendaciones || t.proximo_control || t.peso_kg !== null) && (
              <dl className="pc-tratamiento__datos">
                {t.medicamentos && (
                  <div><dt>{esEstetica(t.categoria) ? 'Productos usados' : 'Medicamentos'}</dt><dd>{t.medicamentos}{t.dosis ? `, ${t.dosis}` : ''}</dd></div>
                )}
                {t.recomendaciones && <div><dt>{esEstetica(t.categoria) ? 'Observaciones' : 'Recomendaciones'}</dt><dd>{t.recomendaciones}</dd></div>}
                {t.proximo_control && (
                  <div><dt>{esEstetica(t.categoria) ? 'Próxima visita sugerida' : 'Próximo control'}</dt><dd className="pc-numerico">{fechaCorta(t.proximo_control)}</dd></div>
                )}
                {t.peso_kg !== null && <div><dt>Peso</dt><dd className="pc-numerico">{pesoKg(t.peso_kg)}</dd></div>}
              </dl>
            )}
          </EventoTiempo>
        ))}
      </LineaTiempo>
    </div>
  )
}

/** Resumen para el profesional durante la visita: peso más reciente y vacunas. */
export function SaludCompacta({ historial, nombre, respaldo }: { historial: HistorialMascota; nombre: string; respaldo?: string | null }) {
  const ultimo = historial.tratamientos[0]
  return (
    <div className="pc-salud-compacta">
      <TarjetaPeso pesos={historial.pesos} nombre={nombre} respaldo={respaldo} compacta />
      <TarjetaVacunas vacunas={historial.vacunas} nombre={nombre} compacta />
      {ultimo && (
        <p className="pc-nota pc-salud-compacta__ultimo">
          {esEstetica(ultimo.categoria) ? <Scissors size={16} aria-hidden="true" /> : <Stethoscope size={16} aria-hidden="true" />}
          <span><strong>Última atención, {fechaCorta(ultimo.fecha)}: </strong>{ultimo.tipo_tratamiento} con {ultimo.profesional}.</span>
        </p>
      )}
    </div>
  )
}
