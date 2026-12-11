import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CalendarCheck, Check, Clock, PawPrint, Stethoscope, UserRound, Wallet } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useDisponibilidad, useMascotas, useProgramarCita, useServicios } from '../../lib/queries'
import { diaDelMes, diaSemanaCorto, dinero, fechaLarga, hoyISO, hora, mesCorto, primerDiaAgendable, sumarDias } from '../../lib/format'
import type { Horario } from '../../lib/types'
import {
  Alerta, AlertaError, AreaTexto, Boton, BotonEnlace, Campo, Cargando, Consulta, Encabezado, ErrorCarga, Vacio,
} from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'

const DIAS_VISIBLES = 14
const PASOS = ['Mascota', 'Servicio', 'Día y hora', 'Confirmar'] as const
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section className="pc-paso" aria-labelledby={`paso-${n}`}>
      <h2 className="pc-paso__titulo" id={`paso-${n}`} tabIndex={-1}>
        <span className="pc-paso__num" aria-hidden="true">{n}</span>{titulo}
      </h2>
      {children}
    </section>
  )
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

/** Asistente de agendamiento (CU-02): mascota, servicio, día y hora, dirección. */
export default function Agendar() {
  const [params] = useSearchParams()
  const { usuario } = useAuth()
  const mascotas = useMascotas()
  const servicios = useServicios()
  const programar = useProgramarCita()
  const navegar = useNavigate()
  const avisar = useAviso()

  const [idElegida, setIdElegida] = useState<number | undefined>(() => Number(params.get('mascota')) || undefined)
  const [idServicio, setIdServicio] = useState<number>()
  const [fecha, setFecha] = useState(() => primerDiaAgendable())
  const [horario, setHorario] = useState<Horario>()
  const [direccion, setDireccion] = useState(usuario?.direccion ?? '')
  const [observaciones, setObservaciones] = useState('')

  // Con una sola mascota activa no hay nada que elegir: queda seleccionada.
  const idMascota = idElegida ?? (mascotas.data?.length === 1 ? mascotas.data[0].id_mascota : undefined)

  const dias = useMemo(() => Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoyISO(), i)), [])
  const disp = useDisponibilidad(idServicio, fecha)
  const servicio = servicios.data?.find((s) => s.id_servicio === idServicio)
  const mascota = mascotas.data?.find((m) => m.id_mascota === idMascota)
  const libres = disp.data?.horarios.filter((h) => h.disponible).length ?? 0
  const pasoActual = !mascota ? 1 : !idServicio ? 2 : !horario ? 3 : 4

  // Tras cada elección se lleva la vista (y el foco) al paso que acaba de quedar disponible.
  const destino = useRef<number | null>(null)
  useEffect(() => {
    if (destino.current === null) return
    const titulo = document.getElementById(`paso-${destino.current}`)
    if (!titulo) return
    destino.current = null
    titulo.closest('section')?.scrollIntoView({ block: 'start', behavior: comportamiento() })
    titulo.focus({ preventScroll: true })
  })

  function elegirMascota(id: number) {
    setIdElegida(id)
    if (!idServicio) destino.current = 2
  }
  function elegirServicio(id: number) {
    setIdServicio(id)
    setHorario(undefined)
    destino.current = 3
  }
  function elegirHorario(h: Horario) {
    if (!horario) destino.current = 4
    setHorario(h)
  }

  function confirmar() {
    if (!idMascota || !idServicio || !horario?.id_personal) return
    programar.mutate({
      id_mascota: idMascota, id_servicio: idServicio, id_personal: horario.id_personal, fecha,
      hora_inicio: horario.hora_inicio, direccion_atencion: direccion.trim() || undefined,
      observaciones: observaciones.trim() || undefined,
    }, {
      onSuccess: (c) => { avisar('Cita programada'); navegar(`/cliente/citas/${c.id_cita}`, { replace: true }) },
      // Si alguien tomó el horario entre la consulta y la confirmación, se refresca la lista.
      onError: () => { setHorario(undefined); void disp.refetch() },
    })
  }

  const porElegir = <span className="pc-muted">Por elegir</span>

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Programar cita" volver={{ to: '/cliente', texto: 'Inicio' }}
        sub="El profesional va hasta tu casa. Elige y confirma en un minuto." />

      <Progreso actual={pasoActual} />

      <div className="pc-detalle">
        <div className="pc-detalle__principal">
          <Paso n={1} titulo="¿Para quién es la cita?">
            <Consulta q={mascotas} filas={2}>
              {(ms) => ms.length === 0 ? (
                <Vacio icono={PawPrint} nivel="h3" titulo="Primero registra a tu mascota"
                  accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
              ) : (
                <div className="pc-opciones pc-opciones--2">
                  {ms.map((m) => (
                    <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota}
                      onClick={() => elegirMascota(m.id_mascota)}>
                      <span className="pc-avatar"><IconoEspecie especie={m.especie} /></span>
                      <span className="pc-opcion__texto">
                        <span className="pc-opcion__titulo">{m.nombre}</span>
                        <span className="pc-opcion__meta">{m.raza ?? m.especie}</span>
                      </span>
                      {idMascota === m.id_mascota && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </Consulta>
          </Paso>

          <Paso n={2} titulo="¿Qué servicio necesitas?">
            <Consulta q={servicios} filas={3}>
              {(ss) => (
                <div className="pc-opciones pc-opciones--2">
                  {ss.map((s) => (
                    <button key={s.id_servicio} type="button" className="pc-opcion" aria-pressed={idServicio === s.id_servicio}
                      onClick={() => elegirServicio(s.id_servicio)}>
                      <span className="pc-opcion__texto">
                        <span className="pc-opcion__titulo">{s.nombre}</span>
                        <span className="pc-opcion__meta">
                          {s.duracion_min} min, desde <span className="pc-numerico">{dinero(s.precio_base)}</span>
                          {s.requiere_veterinario ? ', con veterinario' : ''}
                        </span>
                      </span>
                      {idServicio === s.id_servicio && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </Consulta>
          </Paso>

          {idServicio && (
            <Paso n={3} titulo="Elige el día y la hora">
              <div className="pc-dias" role="group" aria-label="Día de la cita">
                {dias.map((d) => (
                  <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d}
                    aria-label={fechaLarga(d)} onClick={() => { setFecha(d); setHorario(undefined) }}>
                    <span>{d === hoyISO() ? 'Hoy' : diaSemanaCorto(d)}</span>
                    <strong>{diaDelMes(d)}</strong>
                    <span>{mesCorto(d)}</span>
                  </button>
                ))}
              </div>
              {disp.isPending ? <Cargando filas={2} etiqueta="Buscando horarios" /> : disp.error ? (
                <ErrorCarga error={disp.error} reintentar={() => void disp.refetch()} />
              ) : libres === 0 ? (
                <Alerta>No quedan horarios para {fechaLarga(fecha)}. Prueba con otro día.</Alerta>
              ) : (
                <>
                  <p className="pc-texto pc-muted">
                    {libres} horarios libres para {fechaLarga(fecha)}.
                    {libres < (disp.data?.horarios.length ?? 0) ? ' Los tachados ya están ocupados.' : ''}
                  </p>
                  <div className="pc-horas" role="group" aria-label="Hora de inicio">
                    {disp.data?.horarios.map((h) => (
                      <button key={h.hora_inicio} type="button" className="pc-hora" disabled={!h.disponible}
                        aria-pressed={horario?.hora_inicio === h.hora_inicio}
                        aria-label={`${hora(h.hora_inicio)}${h.disponible ? '' : ', ocupado'}`}
                        onClick={() => elegirHorario(h)}>
                        {hora(h.hora_inicio)}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </Paso>
          )}

          {horario && servicio && mascota && (
            <Paso n={4} titulo="Confirma los detalles">
              {/* En escritorio este resumen vive en la columna lateral. */}
              <div className="pc-tarjeta pc-agendar__resumen-paso">
                <dl className="pc-datos">
                  <dt><Stethoscope size={16} role="img" aria-label="Servicio" /></dt>
                  <dd><strong>{servicio.nombre}</strong> para {mascota.nombre}</dd>
                  <dt><Clock size={16} role="img" aria-label="Cuándo" /></dt>
                  <dd>{mayus(fechaLarga(fecha))}, de {hora(horario.hora_inicio)} a {hora(horario.hora_fin)}</dd>
                  <dt><UserRound size={16} role="img" aria-label="Profesional" /></dt><dd>Te atiende {horario.personal}</dd>
                </dl>
              </div>
              <div className="pc-form">
                <Campo label="Dirección de la visita" value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={150}
                  ayuda="Por defecto usamos la dirección de tu perfil." />
                <AreaTexto label="Indicaciones para el profesional" opcional value={observaciones} maxLength={500}
                  onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej.: timbre dañado, llamar al llegar." />
                <AlertaError error={programar.error} titulo="No se pudo programar" />
              </div>
              <div className="pc-barra-accion pc-agendar__barra">
                <Boton bloque icono={CalendarCheck} cargando={programar.isPending} onClick={confirmar}>Confirmar cita</Boton>
              </div>
              <p className="pc-texto pc-muted pc-agendar__nota">
                Puedes cancelarla desde <Link to="/cliente/citas">Mis citas</Link> mientras no se haya realizado.
              </p>
            </Paso>
          )}
        </div>

        <aside className="pc-detalle__lateral pc-agendar__lateral" aria-labelledby="resumen-cita">
          <div className="pc-tarjeta">
            <h2 className="pc-tarjeta__titulo" id="resumen-cita">Tu cita</h2>
            <dl className="pc-datos">
              <dt><PawPrint size={16} role="img" aria-label="Mascota" /></dt><dd>{mascota ? <strong>{mascota.nombre}</strong> : porElegir}</dd>
              <dt><Stethoscope size={16} role="img" aria-label="Servicio" /></dt><dd>{servicio?.nombre ?? porElegir}</dd>
              <dt><Clock size={16} role="img" aria-label="Cuándo" /></dt>
              <dd>{horario ? `${mayus(fechaLarga(fecha))}, ${hora(horario.hora_inicio)}` : idServicio ? `${mayus(fechaLarga(fecha))}, hora por elegir` : porElegir}</dd>
              {horario?.personal && (<><dt><UserRound size={16} role="img" aria-label="Profesional" /></dt><dd>{horario.personal}</dd></>)}
              {servicio && (<><dt><Wallet size={16} role="img" aria-label="Valor" /></dt>
                <dd>Desde <span className="pc-numerico">{dinero(servicio.precio_base)}</span></dd></>)}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  )
}
