import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ClipboardList, Scale, Scissors, Stethoscope, Syringe } from 'lucide-react'
import { esEstetica } from '../../lib/atencion'
import { fechaConPrecision, textoOrigen } from '../../lib/salud'
import type { EstadoVacuna, HistorialMascota, TratamientoHistorial, VacunaHistorial, VacunaRegistro, VacunaSinFecha } from '../../lib/types'
import { difKg, fechaCorta, fechaDiaMes, pesoKg } from '../../lib/format'
import { Chip, EventoTiempo, LineaTiempo, Vacio, type TonoChip } from '../../components/ui'
import '../../styles/salud.css'

// Historial de salud de la mascota (GET /mascotas/:id/historial): vacunas, peso y tratamientos.
// Compartido por la ficha del Cliente y, en versión compacta, por la atención del Personal.

const TONO_VACUNA: Record<EstadoVacuna | 'Sin fecha', TonoChip> = {
  Vencida: 'peligro', 'Por vencer': 'aviso', 'Al día': 'exito', 'Sin refuerzo': 'neutro', 'Sin fecha': 'neutro',
}

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** «1 vacuna vencida, 1 por vencer», «Todas al día» o «Sin refuerzos programados». */
function resumenVacunas(vs: (VacunaHistorial | VacunaSinFecha)[]): string {
  const vencidas = vs.filter((v) => v.estado === 'Vencida').length
  const porVencer = vs.filter((v) => v.estado === 'Por vencer').length
  if (vencidas || porVencer) {
    const partes: string[] = []
    if (vencidas) partes.push(cuenta(vencidas, 'vacuna vencida', 'vacunas vencidas'))
    if (porVencer) partes.push(vencidas ? `${porVencer} por vencer` : cuenta(porVencer, 'vacuna por vencer', 'vacunas por vencer'))
    return partes.join(', ')
  }
  // Con alguna sin fecha no se afirma que todo esté al día.
  if (vs.some((v) => v.estado === 'Sin fecha')) return cuenta(vs.filter((v) => v.estado === 'Sin fecha').length, 'vacuna sin fecha', 'vacunas sin fecha')
  return vs.some((v) => v.estado === 'Al día') ? 'Vacunas al día' : 'Sin refuerzos programados'
}

/** Una vacuna: cuándo, refuerzo, quién lo dijo y su estado. `acciones`: botones de quien puede corregirla. */
function FilaVacuna({ vacuna: v, paraElDueno, acciones }: { vacuna: VacunaHistorial | VacunaSinFecha; paraElDueno: boolean; acciones?: ReactNode }) {
  return (
    <li className="pc-vacuna">
      <span className="pc-vacuna__icono" aria-hidden="true"><Syringe size={18} /></span>
      <span className="pc-vacuna__cuerpo">
        <span className="pc-vacuna__nombre">{v.nombre}</span>
        <span className="pc-vacuna__meta">
          <span>{v.aplicada ? <>Aplicada {v.aplicada_precision === 'mes' ? 'en' : 'el'} <span className="pc-numerico">{fechaConPrecision(v.aplicada, v.aplicada_precision)}</span></> : 'No se sabe cuándo se aplicó'}</span>
          <span>{v.proxima ? <>Refuerzo: <span className="pc-numerico">{fechaCorta(v.proxima)}</span></> : 'Sin refuerzo programado'}</span>
        </span>
        {v.veterinaria && <span className="pc-origen">En {v.veterinaria}</span>}
        <span className="pc-origen">{textoOrigen(v, paraElDueno)}</span>
      </span>
      <span className="pc-vacuna__estado"><Chip tono={TONO_VACUNA[v.estado]}>{v.estado}</Chip></span>
      {acciones && <span className="pc-vacuna__acciones">{acciones}</span>}
    </li>
  )
}

/** Vacunas en el orden de la API (las urgentes primero), con su estado escrito y en color, y al final las que no tienen fecha. */
export function TarjetaVacunas({ vacunas, sinFecha = [], nombre, compacta = false, paraElDueno = true, acciones }: {
  vacunas: VacunaHistorial[]; sinFecha?: VacunaSinFecha[]; nombre: string; compacta?: boolean; paraElDueno?: boolean
  acciones?: (idVacuna: number) => ReactNode
}) {
  const todas = [...vacunas, ...sinFecha]
  if (todas.length === 0) {
    return (
      <div className="pc-tarjeta">
        <Vacio icono={Syringe} nivel="h3" titulo="Sin vacunas registradas"
          texto={paraElDueno ? `Agrega las que ${nombre} ya tiene. Las que se apliquen en una visita aparecerán aquí solas.`
            : `Cuando se aplique una vacuna a ${nombre}, aquí se verá su próximo refuerzo.`} />
      </div>
    )
  }
  const urgente = todas.some((v) => v.estado === 'Vencida') ? 'peligro' : todas.some((v) => v.estado === 'Por vencer') ? 'aviso'
    : sinFecha.length ? 'neutro' : 'ok'
  return (
    <div className={`pc-tarjeta pc-salud${compacta ? ' pc-salud--compacta' : ''}`}>
      <p className={`pc-salud__resumen pc-salud__resumen--${urgente}`}>{resumenVacunas(todas)}</p>
      <ul className="pc-vacunas">
        {todas.map((v) => (
          <FilaVacuna key={v.id_tratamiento ? `t${v.id_tratamiento}` : `v${v.id_vacuna}`} vacuna={v} paraElDueno={paraElDueno}
            acciones={v.id_vacuna ? acciones?.(v.id_vacuna) : undefined} />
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

/** Una visita en la línea de tiempo: qué se hizo, quién, con qué y qué sigue. */
function EventoVisita({ t, enlace }: { t: TratamientoHistorial; enlace: (idCita: number) => string }) {
  return (
    <EventoTiempo fecha={t.fecha} tono="exito"
      titulo={<Link className="pc-historial__enlace" to={enlace(t.id_cita)}>{t.tipo_tratamiento}</Link>}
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
  )
}

/** Misma regla que la API: es vacuna si el tratamiento o el servicio lo dicen. */
const esVacuna = (t: Pick<TratamientoHistorial, 'tipo_tratamiento' | 'servicio'>) => /vacun/i.test(`${t.tipo_tratamiento} ${t.servicio}`)

type Filtro = 'todo' | 'visitas' | 'vacunas'

/** Línea de tiempo por año: las visitas de PetCare y las vacunas informadas. Solo ofrece los filtros que tienen contenido. */
export function LineaHistorial({ tratamientos, informadas, nombre, enlace }: {
  tratamientos: TratamientoHistorial[]; informadas: VacunaRegistro[]; nombre: string
  /** Ruta al detalle de la cita del tratamiento. */
  enlace: (idCita: number) => string
}) {
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const hayVacunas = informadas.length > 0 || tratamientos.some(esVacuna)
  if (tratamientos.length === 0 && !hayVacunas) {
    return (
      <div className="pc-tarjeta">
        <Vacio icono={ClipboardList} nivel="h3" titulo="Todavía no hay historial"
          texto={`Después de cada visita, aquí quedará lo que se le hizo a ${nombre} y las recomendaciones. También verás las vacunas que agregues.`} />
      </div>
    )
  }
  // Un filtro sirve si aparta algo: con un solo tipo de contenido no se muestra ninguno.
  const conFiltros = hayVacunas && tratamientos.length > 0 && (informadas.length > 0 || tratamientos.some((t) => !esVacuna(t)))
  const activo = conFiltros ? filtro : 'todo'
  const eventos = [
    ...tratamientos.filter((t) => activo !== 'vacunas' || esVacuna(t))
      .map((t) => ({ clave: `t${t.id_tratamiento}`, fecha: t.fecha as string | null, nodo: <EventoVisita key={`t${t.id_tratamiento}`} t={t} enlace={enlace} /> })),
    ...(activo === 'visitas' ? [] : informadas).map((v) => ({
      clave: `v${v.id_vacuna}`, fecha: v.fecha,
      nodo: (
        <EventoTiempo key={`v${v.id_vacuna}`} fecha={v.fecha} soloMes={v.fecha_precision === 'mes'} tono="neutro" titulo={v.nombre}
          detalle={v.veterinaria ? `En ${v.veterinaria}` : undefined}
          meta={textoOrigen({ ...v, profesional: v.registrada_por }, true)} />
      ),
    })),
  ].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '')) // las que no tienen fecha, al final
  const grupos = new Map<string, ReactNode[]>()
  for (const e of eventos) {
    const anio = e.fecha?.slice(0, 4) ?? 'Sin fecha'
    grupos.set(anio, [...(grupos.get(anio) ?? []), e.nodo])
  }
  const opciones: [Filtro, string][] = [['todo', 'Todo'], ['visitas', 'Visitas'], ['vacunas', 'Vacunas']]
  return (
    <>
      {conFiltros && (
        <div className="pc-filtro-historial" role="group" aria-label="Qué mostrar en el historial">
          {opciones.map(([valor, texto]) => (
            <button key={valor} type="button" className="pc-filtro-historial__opcion" aria-pressed={activo === valor} onClick={() => setFiltro(valor)}>{texto}</button>
          ))}
        </div>
      )}
      <div className="pc-tarjeta pc-historial">
        {[...grupos].map(([anio, nodos]) => (
          <section key={anio} className="pc-historial__anio">
            <h2 className="pc-historial__titulo">{anio}</h2>
            <LineaTiempo etiqueta={anio === 'Sin fecha' ? `Vacunas de ${nombre} sin fecha` : `Historial de ${nombre} en ${anio}`}>{nodos}</LineaTiempo>
          </section>
        ))}
      </div>
    </>
  )
}

/** Resumen para el profesional durante la visita: peso más reciente y vacunas. */
export function SaludCompacta({ historial, nombre, respaldo }: { historial: HistorialMascota; nombre: string; respaldo?: string | null }) {
  const ultimo = historial.tratamientos[0]
  return (
    <div className="pc-salud-compacta">
      <TarjetaPeso pesos={historial.pesos} nombre={nombre} respaldo={respaldo} compacta />
      <TarjetaVacunas vacunas={historial.vacunas} sinFecha={historial.vacunas_sin_fecha} nombre={nombre} compacta paraElDueno={false} />
      {ultimo && (
        <p className="pc-nota pc-salud-compacta__ultimo">
          {esEstetica(ultimo.categoria) ? <Scissors size={16} aria-hidden="true" /> : <Stethoscope size={16} aria-hidden="true" />}
          <span><strong>Última atención, {fechaCorta(ultimo.fecha)}: </strong>{ultimo.tipo_tratamiento} con {ultimo.profesional}.</span>
        </p>
      )}
    </div>
  )
}
