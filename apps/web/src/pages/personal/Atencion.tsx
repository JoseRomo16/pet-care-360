import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, FileDown, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useRegistrarTratamiento } from '../../lib/queries'
import { useEmitirFormula, useVistaPrevia, type ContextoAtencion, type RecetaEnvio } from '../../lib/formulas'
import { ApiError, apiPdf, erroresPorCampo } from '../../lib/api'
import { borrarBorrador, guardarBorrador, leerBorrador } from '../../lib/borrador'
import { textosAtencion } from '../../lib/atencion'
import { fechaCorta, pesoKg, sumarDias } from '../../lib/format'
import { leerPeso, useConfirmarPeso } from '../../lib/peso'
import { textoAlergias } from '../../lib/salud'
import { OTRA_VACUNA, nombreDeVacuna } from '../../lib/vacunas'
import type { CitaDetalle } from '../../lib/types'
import { Alerta, AlertaError, AreaTexto, Boton, Campo, Dialogo } from '../../components/ui'
import { AlertaSalud } from '../../components/DetalleCita'
import { useAviso } from '../../components/aviso-context'
import { CampoVacuna } from './CampoVacuna'
import { aEnvio, duracionEnTexto, erroresDeMedicamentos, nuevaClave, type Medicamento } from './medicamentos'
import { PasoFormula } from './MedicamentosFormula'
import '../../styles/atencion.css'

// Atención por pasos (plan §4.3): registra lo que se hizo y, si hace falta, emite la fórmula. En el celular ocupa la pantalla,
// «Guardar» está siempre a la vista y lo escrito queda en un borrador del dispositivo (B4).

const PASOS = {
  antes: 'Antes', valoracion: 'Valoración', tratamiento: 'Tratamiento', formula: 'Fórmula', examenes: 'Exámenes',
  recomendaciones: 'Recomendaciones', revisar: 'Revisar',
} as const
type Paso = keyof typeof PASOS

interface Borrador {
  clave: string
  motivo: string; peso: string; motivoSinPeso: string; temperatura: string; hallazgos: string; diagnostico: string
  tipo: string; vacuna?: string; otraVacuna: string; descripcion: string; productos: string; dosis: string
  medicamentos: Medicamento[]
  examenes: { id: string; nombre: string; nota: string }[]
  recomendaciones: string; proximo: string; pronostico: string; notaCompra: string; antecedentes?: string; alergias: string
  tratamientoGuardado: boolean
}

const opcional = (t?: string) => t?.trim() || undefined

/** En qué paso está cada campo, para llevar al error. */
function pasoDe(campo: string): Paso {
  if (/^(peso_kg|motivo_sin_peso|motivo|temperatura_c|hallazgos|diagnostico)$/.test(campo)) return 'valoracion'
  if (/^(tipo_tratamiento|descripcion|medicamentos|dosis)$/.test(campo)) return 'tratamiento'
  if (campo === 'formula' || campo.startsWith('medicamentos.')) return 'formula'
  if (campo.startsWith('examenes')) return 'examenes'
  if (/^(recomendaciones|proximo_control|pronostico|nota_compra|antecedentes)$/.test(campo)) return 'recomendaciones'
  return 'revisar'
}

export function Atencion({ cita, contexto, modo, onListo }: {
  cita: CitaDetalle; contexto: ContextoAtencion
  /** 'completa': registra el tratamiento (y fórmula opcional). 'formula': solo la fórmula. */
  modo: 'completa' | 'formula'
  onListo: () => void
}) {
  const { usuario } = useAuth()
  const idUsuario = usuario!.id_usuario
  const t = textosAtencion(cita.categoria)
  const avisar = useAviso()
  const esVacuna = /vacun/i.test(cita.servicio)

  // Si la visita ya tiene peso, llega escrito (H4).
  const pesoDeVisita = contexto.peso_visita_kg == null ? '' : String(contexto.peso_visita_kg)
  const vacio = (): Borrador => ({
    clave: nuevaClave(), motivo: '', peso: pesoDeVisita, motivoSinPeso: '', temperatura: '', hallazgos: '', diagnostico: '',
    tipo: cita.servicio.slice(0, 40), otraVacuna: '', descripcion: '', productos: '', dosis: '', medicamentos: [], examenes: [],
    recomendaciones: '', proximo: '', pronostico: '', notaCompra: '', alergias: '', tratamientoGuardado: false,
  })
  const [guardado] = useState(() => leerBorrador<Borrador>(idUsuario, cita.id_cita))
  const [d, setD] = useState<Borrador>(() => (guardado ? { ...guardado, peso: guardado.peso || (guardado.motivoSinPeso ? '' : pesoDeVisita) } : vacio()))
  const [recuperado, setRecuperado] = useState(!!guardado)
  const tocado = useRef(!!guardado)
  useEffect(() => { if (tocado.current) guardarBorrador(idUsuario, cita.id_cita, d) }, [d, idUsuario, cita.id_cita])
  const cambiar = useCallback((cambios: Partial<Borrador>) => {
    tocado.current = true
    setD((previo) => ({ ...previo, ...cambios }))
  }, [])
  // CampoVacuna propone una vacuna sola: eso no es algo escrito por el profesional.
  const proponerVacuna = useCallback((vacuna: string) => setD((previo) => ({ ...previo, vacuna })), [])

  const puedeFormular = contexto.puede_formular
  const completa = modo === 'completa' && !d.tratamientoGuardado && !contexto.tiene_registro
  const pasos = (Object.keys(PASOS) as Paso[]).filter((p) => (completa || p !== 'tratamiento') && (puedeFormular || (p !== 'formula' && p !== 'revisar')))
  const [pasoElegido, setPaso] = useState<Paso>(pasos[0])
  const paso = pasos.includes(pasoElegido) ? pasoElegido : pasos[0]
  const conMedicamentos = puedeFormular && d.medicamentos.length > 0
  const antecedentes = d.antecedentes ?? contexto.enfermedades.join(', ')

  const [errores, setErrores] = useState<Record<string, string>>({})
  const [alergiasRevisadas, setAlergiasRevisadas] = useState(false)
  const [sinControl, setSinControl] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [validando, setValidando] = useState(false)
  const [errorRevision, setErrorRevision] = useState<unknown>(null)
  const confirmarPeso = useConfirmarPeso()
  const registrar = useRegistrarTratamiento(cita.id_cita)
  const emitir = useEmitirFormula(cita.id_cita, cita.id_mascota)
  const vista = useVistaPrevia(cita.id_cita)
  const ocupado = registrar.isPending || emitir.isPending || validando

  const listaDePasos = useRef<HTMLOListElement>(null)
  // En pantallas angostas la fila de pasos se desplaza: el actual queda siempre a la vista.
  useEffect(() => {
    const lista = listaDePasos.current
    const actual = lista?.querySelector('[aria-current="step"]')
    if (!lista || !actual) return
    const marco = lista.getBoundingClientRect()
    const caja = actual.getBoundingClientRect()
    lista.scrollLeft += caja.left - marco.left - (marco.width - caja.width) / 2
  }, [paso])

  const cuerpo = useRef<HTMLDivElement>(null)
  const porEnfocar = useRef<string>(undefined)
  useEffect(() => {
    const nombre = porEnfocar.current
    if (!nombre) return
    porEnfocar.current = undefined
    const control = cuerpo.current?.querySelector<HTMLElement>(`[name="${CSS.escape(nombre)}"]`)
    control?.scrollIntoView({ block: 'center' })
    control?.focus()
  })

  /** Muestra los errores y lleva al primero. Devuelve `true` si no había ninguno. */
  function revisarErrores(e: Record<string, string>): boolean {
    setErrores(e)
    const primero = Object.keys(e)[0]
    if (!primero) return true
    porEnfocar.current = primero
    setPaso(pasoDe(primero))
    return false
  }

  const peso = leerPeso(d.peso)
  function erroresDePeso(obligatorio: boolean): Record<string, string> {
    const aviso = peso.error ?? (peso.valor !== undefined ? confirmarPeso(peso.valor, cita.mascota.especie) : undefined)
    if (aviso) return { peso_kg: aviso }
    if (obligatorio && peso.valor === undefined && !d.motivoSinPeso.trim()) return { peso_kg: 'Escribe el peso o, abajo, por qué no se pudo pesar.' }
    return {}
  }
  const vacunaElegida = esVacuna ? nombreDeVacuna(d.vacuna ?? '', d.otraVacuna) : undefined
  function erroresDeTratamiento(): Record<string, string> {
    const e: Record<string, string> = {}
    if (esVacuna && !vacunaElegida) e.tipo_tratamiento = d.vacuna === OTRA_VACUNA ? 'Escribe el nombre de la vacuna.' : 'Elige la vacuna.'
    else if (!esVacuna && !d.tipo.trim()) e.tipo_tratamiento = 'Escribe qué fue.'
    if (!d.descripcion.trim()) e.descripcion = 'Escribe qué se hizo.'
    return e
  }
  function erroresDeValoracion(): Record<string, string> {
    const temperatura = d.temperatura.trim() && Number(d.temperatura.replace(',', '.'))
    return temperatura !== '' && !(temperatura >= 30 && temperatura <= 45) ? { temperatura_c: 'Entre 30 y 45 °C.' } : {}
  }

  const examenes = d.examenes.filter((x) => x.nombre.trim()).map((x) => ({ nombre: x.nombre.trim(), nota: opcional(x.nota) }))
  const receta = (): RecetaEnvio => ({
    clave: d.clave,
    alergias_revisadas: alergiasRevisadas,
    sin_control_especial: sinControl,
    peso_kg: peso.valor,
    motivo_sin_peso: peso.valor === undefined ? opcional(d.motivoSinPeso) : undefined,
    alergias_adicionales: d.alergias.split(',').map((a) => a.trim()).filter((a) => a.length > 1),
    medicamentos: aEnvio(d.medicamentos),
    diagnostico: opcional(d.diagnostico),
    antecedentes: opcional(antecedentes),
    pronostico: opcional(d.pronostico),
    examenes_solicitados: examenes,
    recomendaciones: opcional(d.recomendaciones),
    nota_compra: opcional(d.notaCompra),
    proximo_control: d.proximo || undefined,
  })

  const tratamiento = () => ({
    tipo_tratamiento: vacunaElegida ?? d.tipo.trim(),
    descripcion: d.descripcion.trim(),
    medicamentos: opcional(d.productos),
    dosis: opcional(d.dosis),
    recomendaciones: opcional(d.recomendaciones),
    proximo_control: d.proximo || undefined,
    peso_kg: peso.valor,
    motivo: opcional(d.motivo),
    temperatura_c: d.temperatura.trim() ? Number(d.temperatura.replace(',', '.')) : undefined,
    hallazgos: opcional(d.hallazgos),
    diagnostico: opcional(d.diagnostico),
    // Quedan pedidos aunque la fórmula no llegue a emitirse; si se emite, la API los pasa a ella sin duplicarlos.
    examenes: examenes.length ? examenes : undefined,
  })

  function terminar() {
    tocado.current = false
    borrarBorrador(idUsuario, cita.id_cita)
    onListo()
  }

  function llevarAlError(error: unknown) {
    const campos = erroresPorCampo(error)
    if (Object.keys(campos).length) revisarErrores(campos)
  }

  /** «Guardar tratamiento», sin fórmula. */
  function guardarSolo() {
    // El peso se revisa de último: su aviso de «poco común» solo cuenta como visto si es lo que queda en pantalla.
    if (!revisarErrores({ ...erroresDeTratamiento(), ...erroresDeValoracion() }) || !revisarErrores(erroresDePeso(false))) return
    registrar.mutate(tratamiento(), {
      onSuccess: () => {
        avisar(t.aviso)
        if (!d.medicamentos.length) return terminar()
        // No se pudo emitir (falta la firma o la tarjeta): lo formulado no se pierde.
        guardarBorrador(idUsuario, cita.id_cita, { ...d, tratamientoGuardado: true })
        onListo()
      },
      onError: llevarAlError,
    })
  }

  function revisarFormula() {
    return revisarErrores({
      ...(completa ? { ...erroresDeTratamiento(), ...erroresDeValoracion() } : {}),
      ...erroresDeMedicamentos(d.medicamentos),
      ...(d.medicamentos.length ? {} : { formula: 'Agrega al menos un medicamento.' }),
    }) && revisarErrores(erroresDePeso(true))
  }

  /** Antes de confirmar, la API revisa todo (la vista previa no guarda nada): así no queda la atención a medias. */
  async function pedirConfirmacion() {
    setErrorRevision(null)
    if (!revisarFormula()) return
    const faltan: Record<string, string> = {}
    if (!alergiasRevisadas) faltan.alergias_revisadas = 'Confirma que revisaste las alergias.'
    if (!sinControl) faltan.sin_control_especial = 'Confirma que no hay medicamentos de control especial.'
    if (!revisarErrores(faltan)) return
    setValidando(true)
    try {
      await apiPdf(`/citas/${cita.id_cita}/formula/vista-previa`, receta())
      setConfirmando(true)
    } catch (err) {
      setErrorRevision(err)
      llevarAlError(err)
    } finally {
      setValidando(false)
    }
  }

  async function confirmarEmision() {
    try {
      if (completa) {
        await registrar.mutateAsync(tratamiento())
        cambiar({ tratamientoGuardado: true })
        // El borrador se escribe ya: si la emisión falla y se cierra, no vuelve a registrar el tratamiento.
        guardarBorrador(idUsuario, cita.id_cita, { ...d, tratamientoGuardado: true })
      }
      const f = await emitir.mutateAsync(receta())
      avisar(`Fórmula ${f.consecutivo} emitida`)
      setConfirmando(false)
      terminar()
    } catch (err) {
      // La clave ya quedó en una fórmula anulada o distinta: el siguiente intento es un envío nuevo.
      if (err instanceof ApiError && err.code === 'ENVIO_YA_USADO') cambiar({ clave: nuevaClave() })
      setConfirmando(false) // el error queda a la vista en «Revisar»
    }
  }

  const indice = pasos.indexOf(paso)
  const irA = (p: Paso) => { setPaso(p); cuerpo.current?.closest('dialog')?.scrollTo({ top: 0 }) }
  const alergiasDeFicha = contexto.alergias.map((a) => a.descripcion)
  const errorDeEnvio = registrar.error ?? emitir.error ?? errorRevision
  const enFormula = conMedicamentos || modo === 'formula'
  const puedeEmitir = contexto.tiene_firma && contexto.tiene_tarjeta
  const botonGuardar = <Boton variante={enFormula && puedeFormular ? 'secondary' : undefined} cargando={registrar.isPending} onClick={guardarSolo}>{t.guardar}</Boton>

  return (
    <div className="pc-atencion-pasos" ref={cuerpo}>
      <nav aria-label="Pasos de la atención">
        <ol className="pc-pasos-atencion" ref={listaDePasos}>
          {pasos.map((p, i) => (
            <li key={p}>
              <button type="button" className="pc-pasos-atencion__paso" aria-current={p === paso ? 'step' : undefined} onClick={() => irA(p)}>
                <span className="pc-pasos-atencion__numero" aria-hidden="true">{i + 1}</span>{PASOS[p]}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {recuperado && (
        <Alerta tipo="info">
          <p><strong>Recuperamos tu borrador</strong> de esta visita.</p>
          <Boton variante="secondary" pequeno onClick={() => { tocado.current = false; borrarBorrador(idUsuario, cita.id_cita); setD(vacio()); setRecuperado(false) }}>
            Descartar borrador
          </Boton>
        </Alerta>
      )}
      <AlertaError error={errorDeEnvio} titulo={d.tratamientoGuardado ? 'El tratamiento quedó guardado, pero la fórmula no se emitió' : 'No se pudo guardar'} />

      <form className="pc-form pc-atencion-pasos__paso" noValidate onSubmit={(e) => e.preventDefault()} aria-label={PASOS[paso]}>
        {paso === 'antes' && (
          <>
            <AlertaSalud mascota={cita.mascota} variante="lateral" />
            <dl className="pc-resumen-atencion">
              <dt>Alergias registradas</dt>
              <dd>{textoAlergias(alergiasDeFicha.join(', '), contexto.condiciones_medicas)}</dd>
              <dt>Qué toma ahora</dt>
              <dd>
                {contexto.medicamentos.length
                  ? <ul>{contexto.medicamentos.map((m, i) => <li key={i}>{[m.nombre, m.dosis, m.frecuencia].filter(Boolean).join(' · ')}{m.origen === 'cliente' && ' (informado por el propietario)'}</li>)}</ul>
                  : 'Nada registrado'}
              </dd>
              <dt>Vacunas informadas por verificar</dt>
              <dd>{contexto.vacunas_por_verificar ? `${contexto.vacunas_por_verificar}: verifícalas en la pantalla de la visita.` : 'Ninguna'}</dd>
              <dt>Último peso</dt>
              <dd>{contexto.peso_kg ? pesoKg(contexto.peso_kg) : 'Sin registrar'}</dd>
            </dl>
            {!puedeFormular && contexto.formula_vigente && (
              <Alerta tipo="info"><p>Esta visita ya tiene la fórmula {contexto.formula_vigente.consecutivo}. Para emitir otra, anúlala primero.</p></Alerta>
            )}
          </>
        )}

        {/* Motivo, temperatura y hallazgos son de la historia: solo se piden cuando se va a registrar el tratamiento. */}
        {paso === 'valoracion' && (
          <>
            {completa && <Campo label="Motivo de la consulta" name="motivo" value={d.motivo} maxLength={500} opcional onChange={(e) => cambiar({ motivo: e.target.value })} error={errores.motivo} />}
            <div className="pc-form__fila">
              <Campo label="Peso (kg)" name="peso_kg" type="number" step="0.01" min="0.01" max={200} inputMode="decimal" value={d.peso} opcional={completa && !conMedicamentos}
                ayuda="Ej.: 12,5" error={errores.peso_kg} onChange={(e) => { cambiar({ peso: e.target.value }); setErrores({}) }} />
              {completa && (
                <Campo label="Temperatura (°C)" name="temperatura_c" type="number" step="0.1" min="30" max="45" inputMode="decimal" value={d.temperatura} opcional
                  error={errores.temperatura_c} onChange={(e) => cambiar({ temperatura: e.target.value })} />
              )}
            </div>
            {enFormula && (
              <Campo label="Motivo por el que no se pesó" name="motivo_sin_peso" value={d.motivoSinPeso} maxLength={200} opcional ayuda="Solo si no hay peso: sale en la fórmula."
                onChange={(e) => { cambiar({ motivoSinPeso: e.target.value }); setErrores({}) }} error={errores.motivo_sin_peso} />
            )}
            {completa && <AreaTexto label="Hallazgos" name="hallazgos" value={d.hallazgos} maxLength={2000} opcional onChange={(e) => cambiar({ hallazgos: e.target.value })} error={errores.hallazgos} />}
            <AreaTexto label="Diagnóstico o impresión" name="diagnostico" value={d.diagnostico} maxLength={1000} opcional onChange={(e) => cambiar({ diagnostico: e.target.value })} error={errores.diagnostico} />
          </>
        )}

        {paso === 'tratamiento' && (
          <>
            <AlertaSalud mascota={cita.mascota} variante="lateral" />
            {esVacuna ? (
              <CampoVacuna idMascota={cita.id_mascota} nombreMascota={cita.mascota.nombre} especie={cita.mascota.especie} valor={d.vacuna} otra={d.otraVacuna}
                onValor={d.vacuna === undefined ? proponerVacuna : (vacuna) => cambiar({ vacuna })} onOtra={(otraVacuna) => cambiar({ otraVacuna })} error={errores.tipo_tratamiento} />
            ) : (
              <Campo label={t.tipo} name="tipo_tratamiento" value={d.tipo} maxLength={40} onChange={(e) => cambiar({ tipo: e.target.value })} error={errores.tipo_tratamiento} />
            )}
            <AreaTexto label={t.descripcion} name="descripcion" value={d.descripcion} maxLength={2000} placeholder="Qué se hizo en la visita." onChange={(e) => cambiar({ descripcion: e.target.value })} error={errores.descripcion} />
            <div className="pc-form__fila">
              <Campo label="Medicamentos aplicados" name="medicamentos" value={d.productos} maxLength={255} opcional onChange={(e) => cambiar({ productos: e.target.value })} />
              <Campo label="Dosis" name="dosis" value={d.dosis} maxLength={100} opcional onChange={(e) => cambiar({ dosis: e.target.value })} />
            </div>
          </>
        )}

        {paso === 'formula' && (
          <>
            <Alerta tipo={alergiasDeFicha.length || contexto.condiciones_medicas ? 'aviso' : 'info'}>
              <p><strong>Alergias:</strong> {textoAlergias(alergiasDeFicha.join(', '), contexto.condiciones_medicas, 'ninguna registrada')}</p>
            </Alerta>
            {errores.formula && <p className="pc-campo__error" role="alert">{errores.formula}</p>}
            <PasoFormula lista={d.medicamentos} onCambiar={(medicamentos) => { cambiar({ medicamentos }); setErrores({}) }} errores={errores} hoy={contexto.fecha_hoy} anteriores={contexto.formulas_anteriores}
              enfocar={(nombre) => { porEnfocar.current = nombre }} />
          </>
        )}

        {paso === 'examenes' && (
          <>
            <p className="pc-texto">Quedan pendientes en la ficha de {cita.mascota.nombre} hasta que se suba el resultado.</p>
            {d.examenes.map((x, i) => (
              <div key={x.id} className="pc-medicamento__etapa" role="group" aria-label={`Examen ${i + 1}`}>
                <div className="pc-form__fila">
                  <Campo label="Examen" name={`examenes.${i}.nombre`} value={x.nombre} maxLength={120} error={errores[`examenes.${i}.nombre`] ?? errores[`examenes_solicitados.${i}.nombre`]}
                    onChange={(e) => cambiar({ examenes: d.examenes.map((y) => (y.id === x.id ? { ...y, nombre: e.target.value } : y)) })} />
                  <Campo label="Nota" name={`examenes.${i}.nota`} value={x.nota} maxLength={200} opcional
                    onChange={(e) => cambiar({ examenes: d.examenes.map((y) => (y.id === x.id ? { ...y, nota: e.target.value } : y)) })} />
                </div>
                <Boton variante="secondary" pequeno icono={Trash2} onClick={() => cambiar({ examenes: d.examenes.filter((y) => y.id !== x.id) })}>
                  Quitar<span className="pc-sr"> el examen {i + 1}</span>
                </Boton>
              </div>
            ))}
            {d.examenes.length < 15 && (
              <Boton variante="secondary" bloque icono={Plus} onClick={() => { porEnfocar.current = `examenes.${d.examenes.length}.nombre`; cambiar({ examenes: [...d.examenes, { id: nuevaClave(), nombre: '', nota: '' }] }) }}>
                Agregar examen
              </Boton>
            )}
          </>
        )}

        {paso === 'recomendaciones' && (
          <>
            <AreaTexto label={t.recomendaciones} name="recomendaciones" value={d.recomendaciones} maxLength={2000} opcional onChange={(e) => cambiar({ recomendaciones: e.target.value })} error={errores.recomendaciones} />
            <Campo label={t.proximo} name="proximo_control" type="date" value={d.proximo} opcional
              min={sumarDias(cita.fecha, 1) > contexto.fecha_hoy ? sumarDias(cita.fecha, 1) : contexto.fecha_hoy}
              onChange={(e) => cambiar({ proximo: e.target.value })} error={errores.proximo_control} />
            {enFormula && (
              <>
                <AreaTexto label="Antecedentes" name="antecedentes" value={antecedentes} maxLength={1000} opcional ayuda="Sale en la fórmula." onChange={(e) => cambiar({ antecedentes: e.target.value })} error={errores.antecedentes} />
                <Campo label="Pronóstico" name="pronostico" value={d.pronostico} maxLength={200} opcional ayuda="Sale en la fórmula solo si lo escribes." onChange={(e) => cambiar({ pronostico: e.target.value })} error={errores.pronostico} />
                <Campo label="Nota de compra" name="nota_compra" value={d.notaCompra} maxLength={300} opcional ayuda="Sale en la fórmula solo si la escribes." onChange={(e) => cambiar({ notaCompra: e.target.value })} error={errores.nota_compra} />
              </>
            )}
          </>
        )}

        {paso === 'revisar' && (
          <>
            <dl className="pc-resumen-atencion">
              <dt>Mascota</dt>
              <dd>{cita.mascota.nombre} · {peso.valor !== undefined ? pesoKg(peso.valor) : d.motivoSinPeso ? `sin peso: ${d.motivoSinPeso}` : 'falta el peso'}</dd>
              <dt>Medicamentos</dt>
              <dd>
                {d.medicamentos.length ? (
                  <ul>
                    {d.medicamentos.map((m) => (
                      <li key={m.id}>
                        <strong>{m.nombre || 'Sin nombre'}</strong> {[m.concentracion, m.forma, m.via, `${m.cantidad} ${m.unidad}`.trim()].filter(Boolean).join(' · ')}
                        {m.inicio && ` · empieza el ${fechaCorta(m.inicio)}`}
                        <ul>{m.etapas.map((e) => <li key={e.id}>{[e.dosis, e.frecuencia, duracionEnTexto(e)].filter(Boolean).join(', ')}</li>)}</ul>
                      </li>
                    ))}
                  </ul>
                ) : 'Ninguno todavía'}
              </dd>
              {examenes.length > 0 && (<><dt>Exámenes</dt><dd>{examenes.map((x) => x.nombre).join(', ')}</dd></>)}
              {d.proximo && (<><dt>{t.proximo}</dt><dd>{fechaCorta(d.proximo)}</dd></>)}
              <dt>Alergias</dt>
              <dd>{textoAlergias(alergiasDeFicha.join(', '), contexto.condiciones_medicas)}</dd>
            </dl>
            <Campo label="Otra alergia que deba quedar en la ficha" name="alergias_adicionales" value={d.alergias} maxLength={200} opcional ayuda="Si son varias, sepáralas con comas."
              onChange={(e) => cambiar({ alergias: e.target.value })} />
            <label className="pc-check">
              <input type="checkbox" name="alergias_revisadas" checked={alergiasRevisadas} onChange={(e) => { setAlergiasRevisadas(e.target.checked); setErrores({}) }} />
              <span className="pc-check__texto">Revisé las alergias de {cita.mascota.nombre} antes de formular.</span>
            </label>
            {errores.alergias_revisadas && <p className="pc-campo__error" role="alert">{errores.alergias_revisadas}</p>}
            <label className="pc-check">
              <input type="checkbox" name="sin_control_especial" checked={sinControl} onChange={(e) => { setSinControl(e.target.checked); setErrores({}) }} />
              <span className="pc-check__texto">La fórmula no incluye medicamentos de control especial.</span>
            </label>
            {errores.sin_control_especial && <p className="pc-campo__error" role="alert">{errores.sin_control_especial}</p>}
            <p className="pc-nota">Esta fórmula no reemplaza el recetario oficial de medicamentos de control especial, así que aquí no se formulan.</p>
            {!contexto.tiene_firma && (
              <Alerta tipo="aviso"><p>Para emitir necesitas tu firma. <Link to="/personal/perfil">Cárgala en tu perfil</Link>: tu borrador se conserva.</p></Alerta>
            )}
            {!contexto.tiene_tarjeta && (
              <Alerta tipo="aviso"><p>Tu ficha no tiene tarjeta profesional. Pídele a la administración que la registre.</p></Alerta>
            )}
            <AlertaError error={vista.error} titulo="No se pudo generar la vista previa" />
            <Boton variante="secondary" bloque icono={FileDown} cargando={vista.isPending} disabled={!d.medicamentos.length}
              onClick={() => { if (revisarFormula()) vista.mutate({ ...receta(), alergias_revisadas: true, sin_control_especial: true }) }}>
              Vista previa (PDF)
            </Boton>
            <p className="pc-campo__ayuda">La vista previa dice «BORRADOR» y no guarda nada.</p>
          </>
        )}
      </form>

      <div className="pc-atencion-pie">
        <div className="pc-atencion-pie__pasos">
          <Boton variante="secondary" icono={ArrowLeft} disabled={indice === 0} onClick={() => irA(pasos[indice - 1])}>Atrás</Boton>
          <Boton variante="secondary" icono={ArrowRight} disabled={indice === pasos.length - 1} onClick={() => irA(pasos[indice + 1])}>Siguiente</Boton>
        </div>
        {enFormula && completa && !puedeEmitir && botonGuardar}
        {paso === 'revisar' ? (
          <Boton cargando={ocupado} disabled={!puedeEmitir} onClick={() => void pedirConfirmacion()}>Emitir fórmula</Boton>
        ) : enFormula && puedeFormular ? (
          <Boton onClick={() => irA('revisar')}>Revisar y emitir</Boton>
        ) : completa ? botonGuardar : null}
      </div>

      <Dialogo abierto={confirmando} onCerrar={() => setConfirmando(false)} titulo="¿Emitir la fórmula?">
        <div className="pc-form">
          <p className="pc-texto">Una fórmula emitida no se edita. Si hay un error, la anulas con el motivo y emites otra.</p>
          <div className="pc-dialogo__acciones">
            <Boton variante="secondary" onClick={() => setConfirmando(false)}>Volver</Boton>
            <Boton cargando={registrar.isPending || emitir.isPending} onClick={() => void confirmarEmision()}>Sí, emitir</Boton>
          </div>
        </div>
      </Dialogo>
    </div>
  )
}
