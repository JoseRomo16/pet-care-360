import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CalendarCheck, Check, CreditCard, MapPin, PawPrint } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useAhora } from '../../lib/useAhora'
import { useMascotas, usePlanes, usePoliticas, useProgramarCita, useServicios, useSuscripciones } from '../../lib/queries'
import { irACheckout, useIniciarPagoCita } from '../../lib/pagos'
import { usePerfil } from '../../lib/perfil'
import { borrarPreferencia, leerPreferencia } from '../../lib/preferenciaReserva'
import { planMasConveniente, planParaServicio } from '../../lib/planes'
import { diaDelMes, diaSemanaCorto, dinero, fechaLarga, hora, mesCorto, NOMBRE_ESPECIE, primerDiaAgendable, siguienteDiaAtendido } from '../../lib/format'
import { useConfiguracion } from '../../lib/configuracion'
import { avisoSinCobertura, buscarCiudad, listaLegible } from '../../lib/ciudades'
import type { Horario, MedioPago, Servicio, Suscripcion } from '../../lib/types'
import { ApiError, erroresPorCampo } from '../../lib/api'
import { inicioDeVisita, textoLimite } from '../../lib/citas'
import {
  Alerta, AlertaError, AreaTexto, Avatar, Boton, BotonEnlace, Campo, Consulta, Datos, Encabezado, Vacio,
} from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { SelectorHorario } from '../../components/SelectorHorario'
import { SelectorCiudad } from '../../components/SelectorCiudad'
import { FormaDePago } from '../../components/FormaDePago'

/** Errores que significan que el plan ya no sirve para esta cita: se vuelve a leer el plan, no el horario. */
const CODIGOS_DE_PLAN = new Set(['PLAN_SIN_USOS', 'PLAN_VENCIDO', 'PLAN_FUERA_DE_VIGENCIA', 'SERVICIO_FUERA_DEL_PLAN', 'SUSCRIPCION_INVALIDA'])

const PASOS = ['Mascota y servicio', 'Día y hora', 'Pago y confirmación'] as const
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Un paso del asistente. Con `resumen` está terminado: queda en una fila y «Cambiar» lo vuelve a abrir. */
function Paso({ n, titulo, resumen, cambiar, onCambiar, children }: {
  n: number; titulo: string; resumen?: ReactNode; cambiar?: string; onCambiar?: () => void; children: ReactNode
}) {
  const plegado = resumen !== undefined
  return (
    <section className="pc-paso pc-tarjeta" data-plegado={plegado || undefined} aria-labelledby={`paso-${n}`}>
      <div className="pc-paso__cabeza">
        <h2 className="pc-paso__titulo" id={`paso-${n}`} tabIndex={-1}>
          <span className="pc-paso__num" aria-hidden="true">{n}</span>{titulo}
        </h2>
        {plegado && <Boton variante="secondary" aria-label={`Cambiar ${cambiar}`} onClick={onCambiar}>Cambiar</Boton>}
      </div>
      {plegado ? <p className="pc-paso__resumen">{resumen}</p> : children}
    </section>
  )
}

/** Grupo dentro de un paso (mascota, servicio): su título recibe el foco al avanzar. */
function Grupo({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <div className="pc-agendar__grupo" role="group" aria-labelledby={id}>
      <h3 className="pc-agendar__subtitulo" id={id} tabIndex={-1}>{titulo}</h3>
      {children}
    </div>
  )
}

/** Aviso en la tarjeta de un servicio: el plan de la mascota lo cubre (QA P3-4: antes solo se sabía en el paso 3). */
function IncluidoEnPlan({ subs, idMascota, servicio, fecha }: { subs: Suscripcion[]; idMascota: number; servicio: Servicio; fecha: string }) {
  const usable = planParaServicio(subs, idMascota, servicio, fecha).usable
  if (!usable) return null
  const quedan = usable.uso.restantes
  return <span className="pc-opcion__meta pc-opcion__plan">Incluido en tu plan · {quedan === 1 ? 'te queda 1 uso' : `te quedan ${quedan} usos`}</span>
}

/** Indicador compacto del asistente: es una secuencia, así que se numera. */
function Progreso({ actual }: { actual: number }) {
  return (
    <ol className="pc-progreso" aria-label="Pasos para programar la cita">
      {PASOS.map((texto, i) => {
        const n = i + 1
        const estado = n < actual ? 'hecho' : n === actual ? 'actual' : 'pendiente'
        return (
          <li key={texto} className="pc-progreso__paso" data-estado={estado} aria-current={estado === 'actual' ? 'step' : undefined}>
            <span className="pc-progreso__num" aria-hidden="true">{estado === 'hecho' ? <Check size={14} strokeWidth={3} /> : n}</span>
            <span className="pc-progreso__texto">{texto}{estado === 'hecho' && <span className="pc-sr"> (listo)</span>}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Respeta la preferencia de movimiento reducido al desplazar. */
const comportamiento = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

/** Asistente de agendamiento (CU-02) en tres pasos: mascota y servicio, día y hora, confirmación con dirección. */
export default function Agendar() {
  const [params] = useSearchParams()
  const { usuario } = useAuth()
  const mascotas = useMascotas()
  const servicios = useServicios()
  const programar = useProgramarCita()
  const pagarCita = useIniciarPagoCita()
  const subs = useSuscripciones()
  const planes = usePlanes()
  const preferido = usePerfil().data?.preferencias.medio_pago_preferido
  const politicas = usePoliticas().data
  const config = useConfiguracion().data
  const ahora = useAhora()
  const navegar = useNavigate()
  const qc = useQueryClient()
  const avisar = useAviso()

  const [idElegida, setIdElegida] = useState<number | undefined>(() => Number(params.get('mascota')) || undefined)
  // `?servicio=` llega, por ejemplo, desde la tarjeta «Vacuna vencida» del Inicio; solo vale si el servicio existe en el catálogo.
  const [servicioElegido, setIdServicio] = useState<number>()
  const servicioDelEnlace = Number(params.get('servicio')) || undefined
  // Lo elegido en la portada (si lo hubo) llega prellenado; el horario se elige con la disponibilidad real.
  const [preferencia] = useState(leerPreferencia)
  // El día solo queda fijo cuando la persona lo toca; mientras tanto se propone el primer día con cupos (hoy, o mañana
  // si con la anticipación mínima ya no quedan; depende de la duración del servicio elegido).
  const [diaElegido, setDiaElegido] = useState<string>()
  const [horario, setHorario] = useState<Horario>()
  const [ciudadElegida, setCiudadElegida] = useState<string>()
  const [direccion, setDireccion] = useState(usuario?.direccion ?? '')
  const [observaciones, setObservaciones] = useState('')
  const [elegida, setElegida] = useState<'plan' | 'pago'>()
  // Paso ya terminado que la persona reabrió con «Cambiar» (0: ninguno).
  const [editando, setEditando] = useState<0 | 1 | 2>(0)

  // Sin elección propia todavía, vale el servicio que se escogió en la portada.
  const idServicio = servicioElegido
    ?? servicios.data?.find((s) => s.id_servicio === servicioDelEnlace && s.atendible !== false)?.id_servicio
    ?? servicios.data?.find((s) => s.nombre === preferencia?.servicio)?.id_servicio
  // Se usa una sola vez: queda en el estado de esta pantalla y se borra del navegador.
  useEffect(() => { if (preferencia) borrarPreferencia() }, [preferencia])

  // Con una sola mascota activa no hay nada que elegir: queda seleccionada.
  const idMascota = idElegida ?? (mascotas.data?.length === 1 ? mascotas.data[0].id_mascota : undefined)

  const servicio = servicios.data?.find((s) => s.id_servicio === idServicio)
  const diaSugerido = primerDiaAgendable(config?.cita_antelacion_min, servicio?.duracion_min, config?.festivos)
  const fecha = diaElegido
    ?? (preferencia && preferencia.fecha >= diaSugerido ? siguienteDiaAtendido(preferencia.fecha, config?.festivos) : diaSugerido)
  const mascota = mascotas.data?.find((m) => m.id_mascota === idMascota)
  const pasoActual = !mascota || !idServicio ? 1 : !horario ? 2 : 3

  // Ciudad de LA VISITA (no la del perfil): por defecto la del perfil. Solo hay selector si hay varias ciudades o si la del
  // perfil quedó fuera de la cobertura; en ese caso el aviso sale aquí, al agendar, y no al entrar a la app.
  const ciudades = config?.ciudades ?? []
  const ciudadPerfil = usuario?.ciudad ?? ''
  const ciudadVisita = ciudadElegida ?? (buscarCiudad(ciudadPerfil, ciudades) ?? ciudadPerfil.trim())
  const ciudadOficial = buscarCiudad(ciudadVisita, ciudades)
  const sinCobertura = !!config && !ciudadOficial
  const conSelectorDeCiudad = !!config && (ciudades.length > 1 || !buscarCiudad(ciudadPerfil, ciudades))

  // Tras cada elección se lleva la vista (y el foco) a lo que acaba de quedar disponible.
  const destino = useRef<string | null>(null)
  useEffect(() => {
    if (destino.current === null) return
    const titulo = document.getElementById(destino.current)
    if (!titulo) return
    destino.current = null
    ;(titulo.closest('.pc-agendar__grupo') ?? titulo.closest('section'))?.scrollIntoView({ block: 'start', behavior: comportamiento() })
    titulo.focus({ preventScroll: true })
  })

  function elegirMascota(id: number) {
    setIdElegida(id)
    if (!idServicio) destino.current = 'grupo-servicio'
    else if (!mascota) destino.current = horario ? 'paso-3' : 'paso-2'
  }
  function elegirServicio(id: number) {
    limpiarError()
    setIdServicio(id)
    // Volver a tocar el mismo servicio solo cierra el paso: no se pierde la hora.
    if (id !== idServicio) setHorario(undefined)
    setEditando(0)
    destino.current = id === idServicio && horario ? 'paso-3' : 'paso-2'
  }
  function elegirHorario(h: Horario) {
    limpiarError()
    // Sin mascota todavía no hay paso 3: el foco va a lo que falta.
    destino.current = mascota ? 'paso-3' : 'grupo-mascota'
    setEditando(0)
    // Elegida la hora, el día queda fijo: ya no lo mueve el paso del tiempo.
    setDiaElegido(fecha)
    setHorario(h)
  }
  function abrirPaso(n: 1 | 2) {
    destino.current = `paso-${n}`
    setEditando(n)
  }
  function cerrarEdicion() {
    destino.current = !horario ? 'paso-2' : mascota ? 'paso-3' : 'grupo-mascota'
    setEditando(0)
  }

  // Cómo se cubre la atención: con el plan de la mascota (si le sirve para este servicio y día) o pagándola.
  const cobertura = idMascota && servicio && subs.data ? planParaServicio(subs.data, idMascota, servicio, fecha) : undefined
  const usable = cobertura?.usable
  const via: 'plan' | 'pago' = usable ? (elegida ?? 'plan') : 'pago'
  const sugerido = servicio && planes.data ? planMasConveniente(planes.data, servicio.id_servicio) : undefined
  const medio: MedioPago = (['Tarjeta', 'PSE', 'Otro'] as const).find((m) => m === preferido) ?? 'Tarjeta'
  const enCurso = programar.isPending || pagarCita.isPending
  const error = programar.error ?? pagarCita.error
  const camposConError = erroresPorCampo(error)
  const limpiarError = () => { programar.reset(); pagarCita.reset() }

  function confirmar() {
    if (!idMascota || !idServicio || !horario?.id_personal || !ciudadOficial) return
    const datos = {
      id_mascota: idMascota, id_servicio: idServicio, id_personal: horario.id_personal, fecha,
      hora_inicio: horario.hora_inicio, direccion_atencion: direccion.trim() || undefined,
      ciudad_atencion: ciudadOficial, observaciones: observaciones.trim() || undefined,
    }
    // Solo se descarta el horario si de verdad se ocupó (la alerta vive fuera del paso 3, así que el error se ve igual);
    // cualquier otro fallo (validación, pago, red) conserva lo elegido y lo escrito para corregirlo y reintentar.
    const alFallar = (err: unknown) => {
      const codigo = err instanceof ApiError ? err.code : ''
      if (codigo === 'CITA_SOLAPADA' || codigo === 'HORARIO_NO_DISPONIBLE' || codigo === 'ANTICIPACION_INSUFICIENTE') {
        setHorario(undefined)
        void qc.invalidateQueries({ queryKey: ['disponibilidad'] })
      } else if (CODIGOS_DE_PLAN.has(codigo)) {
        void qc.invalidateQueries({ queryKey: ['suscripciones'] })
      }
    }
    if (via === 'plan' && usable) {
      programar.mutate({ ...datos, id_suscripcion: usable.sub.id_suscripcion }, {
        onSuccess: (c) => { avisar('Cita programada con tu plan'); navegar(`/cliente/citas/${c.id_cita}`, { replace: true }) },
        onError: alFallar,
      })
    } else {
      // El horario queda retenido mientras se paga; la cita se confirma cuando el pago se aprueba.
      pagarCita.mutate({ ...datos, medio_pago: medio }, {
        onSuccess: ({ pago, checkout }) => { if (!irACheckout(checkout)) navegar(`/cliente/pagos/${pago.referencia}`) },
        onError: alFallar,
      })
    }
  }

  const paso1Listo = !!mascota && !!servicio && editando !== 1
  const paso2Listo = !!horario && editando !== 2
  const conPlan = via === 'plan' && !!usable
  const porElegir = <span className="pc-muted">Por elegir</span>
  const cuando = horario ? `${mayus(fechaLarga(fecha))}, ${hora(horario.hora_inicio)}` : idServicio ? `${mayus(fechaLarga(fecha))}, hora por elegir` : porElegir

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Programar cita" volver={{ to: '/cliente', texto: 'Inicio' }}
        sub="El profesional va hasta tu casa. Elige y confirma en un minuto." />

      {config && !conSelectorDeCiudad && (
        <p className="pc-texto pc-muted pc-agendar__cobertura" data-testid="cobertura">
          <MapPin size={16} aria-hidden="true" /><span>Atendemos en <strong>{listaLegible(ciudades)}</strong>.</span>
        </p>
      )}

      <Progreso actual={pasoActual} />

      {/* Siempre montada: si el horario se ocupa, el paso 3 desaparece pero el motivo sigue a la vista. */}
      <AlertaError error={error} titulo={via === 'plan' ? 'No se pudo programar' : 'No se pudo iniciar el pago'} />

      {conSelectorDeCiudad && (
        <section className="pc-tarjeta pc-agendar__ciudad" aria-labelledby="ciudad-visita">
          <h2 className="pc-tarjeta__titulo" id="ciudad-visita">¿En qué ciudad es la visita?</h2>
          <SelectorCiudad name="ciudad_atencion" label="Ciudad de la visita" valor={ciudadVisita}
            onCambio={(c) => { limpiarError(); setCiudadElegida(c) }} />
          {sinCobertura && (
            <Alerta tipo="aviso">
              <p><strong>{avisoSinCobertura(ciudades)}.</strong> Tu perfil dice «{ciudadPerfil.trim()}». Si la visita es en {listaLegible(ciudades)}, elígelo arriba; si no, todavía no podemos atenderte.</p>
            </Alerta>
          )}
        </section>
      )}

      <div className="pc-detalle">
        <div className="pc-detalle__principal pc-agendar__principal">
          <Paso n={1} titulo="Mascota y servicio" cambiar="mascota y servicio" onCambiar={() => abrirPaso(1)}
            resumen={paso1Listo ? <><strong>{mascota.nombre}</strong> · {servicio.nombre} · {servicio.duracion_min} min, <span className="pc-numerico">{dinero(servicio.precio_base)}</span></> : undefined}>
            <Grupo id="grupo-mascota" titulo="¿Para quién es la cita?">
              <Consulta q={mascotas} filas={2}>
                {(ms) => ms.length === 0 ? (
                  <Vacio icono={PawPrint} nivel="h4" titulo="Primero registra a tu mascota"
                    accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
                ) : (
                  <div className="pc-opciones pc-opciones--2">
                    {ms.map((m) => (
                      <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota}
                        onClick={() => elegirMascota(m.id_mascota)}>
                        <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                        <span className="pc-opcion__texto">
                          <span className="pc-opcion__titulo">{m.nombre}</span>
                          <span className="pc-opcion__meta">{m.raza ?? NOMBRE_ESPECIE[m.especie]}</span>
                        </span>
                        {idMascota === m.id_mascota && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </Consulta>
            </Grupo>

            <Grupo id="grupo-servicio" titulo="¿Qué servicio necesitas?">
              <Consulta q={servicios} filas={3}>
                {(ss) => (
                  <div className="pc-opciones pc-opciones--2">
                    {ss.map((s) => (
                      <button key={s.id_servicio} type="button" className="pc-opcion" aria-pressed={idServicio === s.id_servicio}
                        disabled={s.atendible === false} onClick={() => elegirServicio(s.id_servicio)}>
                        <span className="pc-opcion__texto">
                          <span className="pc-opcion__titulo">{s.nombre}</span>
                          <span className="pc-opcion__meta">
                            {s.duracion_min} min, <span className="pc-numerico">{dinero(s.precio_base)}</span>
                            {s.requiere_veterinario ? ', con veterinario' : ''}
                          </span>
                          {idMascota && subs.data && <IncluidoEnPlan subs={subs.data} idMascota={idMascota} servicio={s} fecha={fecha} />}
                          {s.atendible === false && <span className="pc-opcion__meta">Por ahora no hay un profesional disponible para este servicio.</span>}
                        </span>
                        {idServicio === s.id_servicio && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </Consulta>
            </Grupo>
            {editando === 1 && mascota && servicio && (
              <Boton variante="secondary" onClick={cerrarEdicion}>Listo</Boton>
            )}
          </Paso>

          {idServicio && editando !== 1 && (
            <Paso n={2} titulo="Elige el día y la hora" cambiar="día y hora" onCambiar={() => abrirPaso(2)}
              resumen={paso2Listo ? <><strong>{mayus(fechaLarga(fecha))}, {hora(horario.hora_inicio)}</strong>{horario.personal ? ` · con ${horario.personal}` : ''}</> : undefined}>
              {preferencia && <p className="pc-texto pc-muted">En la portada preferiste las {preferencia.hora}. Elige entre los horarios disponibles.</p>}
              <SelectorHorario idServicio={idServicio} fecha={fecha} horario={horario}
                onFecha={(d) => { limpiarError(); setDiaElegido(d); setHorario(undefined) }} onHorario={elegirHorario} />
              {editando === 2 && horario && <Boton variante="secondary" onClick={cerrarEdicion}>Listo</Boton>}
            </Paso>
          )}

          {horario && servicio && mascota && editando === 0 && (
            <Paso n={3} titulo="Confirma los detalles">
              {/* En escritorio este resumen vive en la columna lateral. */}
              <div className="pc-agendar__resumen-paso pc-datos-en-linea">
                <Datos items={[
                  { etiqueta: 'Mascota', valor: mascota.nombre },
                  { etiqueta: 'Servicio', valor: servicio.nombre },
                  { etiqueta: 'Cuándo', valor: `${mayus(fechaLarga(fecha))}, ${hora(horario.hora_inicio)} a ${hora(horario.hora_fin)}` },
                  { etiqueta: 'Te atiende', valor: horario.personal ?? 'Por asignar' },
                  { etiqueta: 'Ciudad', valor: ciudadOficial ?? ciudadVisita },
                  { etiqueta: 'Valor', valor: via === 'plan' && usable ? 'Incluido en tu plan' : dinero(servicio.precio_base) },
                ]} />
              </div>
              <div className="pc-form">
                <Campo label="Dirección de la visita" value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={150}
                  ayuda={`Por defecto usamos la dirección de tu perfil. La visita es en ${ciudadOficial ?? (ciudadVisita || 'tu ciudad')}.`} error={camposConError.direccion_atencion} />
                <AreaTexto label="Indicaciones para el profesional" opcional value={observaciones} maxLength={255} contador
                  onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej.: timbre dañado, llamar al llegar."
                  error={camposConError.observaciones} />
                <FormaDePago servicio={servicio.nombre} precio={servicio.precio_base} cargando={subs.isLoading}
                  usable={usable} motivo={cobertura?.motivo} sugerido={sugerido} via={via} onVia={setElegida} />
              </div>
              {politicas && (
                <div className="pc-agendar__avisos">
                  <Alerta tipo="aviso">
                    <p>
                      Puedes cancelar o reprogramar desde la app hasta <b>{textoLimite(fecha, horario.hora_inicio, politicas.cancelar_antelacion_min)}</b>
                      {inicioDeVisita(fecha, horario.hora_inicio) - ahora < (politicas.cancelar_antelacion_min + 60) * 60_000
                        && ' Reservas con poco tiempo: casi no tendrás margen para cancelar.'}
                    </p>
                    {politicas.politica_no_atendida_activa && (
                      <p>Asegúrate de que alguien reciba al profesional. Si nadie abre tras {politicas.no_atendida_espera_min} minutos de espera, la visita no se devuelve (ni el pago ni el uso del plan).</p>
                    )}
                  </Alerta>
                </div>
              )}
              <p className="pc-texto pc-muted pc-agendar__nota">
                {via === 'plan'
                  ? <>La encuentras en <Link to="/cliente/citas">Mis citas</Link>. Si la cancelas a tiempo, el uso vuelve a tu plan.</>
                  : <>Apartamos el horario mientras pagas. Si cancelas a tiempo, te devolvemos el pago.</>}
              </p>
            </Paso>
          )}

          {/* Barra inferior: lo elegido, su valor y continuar. En el celular queda fija sobre el menú. */}
          {servicio && editando !== 1 && (
            <div className="pc-barra-accion pc-agendar__barra" data-testid="barra-reserva" data-listo={!!(horario && mascota && editando === 0)}>
              <p className="pc-agendar__barra-resumen">
                <span>
                  {servicio.nombre} · {diaSemanaCorto(fecha)} {diaDelMes(fecha)} {mesCorto(fecha)}
                  {horario ? `, ${hora(horario.hora_inicio)}` : ''}
                </span>
                <strong className="pc-numerico">{conPlan ? 'Incluido en tu plan' : dinero(servicio.precio_base)}</strong>
              </p>
              {horario && mascota && editando === 0 ? (
                <Boton bloque icono={via === 'plan' ? CalendarCheck : CreditCard} cargando={enCurso} disabled={subs.isLoading || sinCobertura} onClick={confirmar}>
                  {via === 'plan' ? 'Confirmar cita con mi plan' : `Continuar al pago · ${dinero(servicio.precio_base)}`}
                </Boton>
              ) : (
                <Boton bloque disabled={!horario || !mascota} onClick={cerrarEdicion}>
                  {!horario ? 'Continuar: elige una hora' : !mascota ? 'Continuar: elige la mascota' : 'Continuar'}
                </Boton>
              )}
            </div>
          )}
        </div>

        <aside className="pc-detalle__lateral pc-agendar__lateral" aria-labelledby="resumen-cita">
          <div className="pc-tarjeta pc-datos-en-linea">
            <h2 className="pc-tarjeta__titulo" id="resumen-cita">Tu cita</h2>
            <Datos items={[
              { etiqueta: 'Mascota', valor: mascota ? mascota.nombre : porElegir },
              { etiqueta: 'Servicio', valor: servicio?.nombre ?? porElegir },
              { etiqueta: 'Cuándo', valor: cuando },
              ...(horario?.personal ? [{ etiqueta: 'Te atiende', valor: horario.personal }] : []),
              ...(servicio ? [{ etiqueta: 'Valor', valor: horario && via === 'plan' && usable ? 'Incluido en tu plan' : dinero(servicio.precio_base) }] : []),
            ]} />
          </div>
        </aside>
      </div>
    </div>
  )
}
