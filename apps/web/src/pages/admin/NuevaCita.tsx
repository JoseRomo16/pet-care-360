import { useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Search, SearchX } from 'lucide-react'
import { useBuscarMascotas, useProgramarCita, useServicios } from '../../lib/queries'
import { dinero, fechaLarga, hora, primerDiaAgendable } from '../../lib/format'
import { erroresPorCampo } from '../../lib/api'
import type { Horario, MascotaEncontrada } from '../../lib/types'
import { Alerta, AlertaError, AreaTexto, Avatar, Boton, Campo, Consulta, Datos, Encabezado, ErrorCarga, Vacio } from '../../components/ui'
import { IconoEspecie } from '../../components/Filas'
import { SelectorHorario } from '../../components/SelectorHorario'
import { useAviso } from '../../components/aviso-context'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section className="pc-paso pc-tarjeta" aria-labelledby={`paso-${n}`}>
      <h2 className="pc-paso__titulo" id={`paso-${n}`}>
        <span className="pc-paso__num" aria-hidden="true">{n}</span>{titulo}
      </h2>
      {children}
    </section>
  )
}

/**
 * «Nueva cita» del administrador (QA P2-4): agenda una visita a nombre de un cliente, sin cobro (cortesía o atención ya
 * cobrada fuera de la plataforma). La API asigna al profesional libre con menos visitas ese día; después se puede cambiar.
 */
export default function NuevaCita() {
  const [escrito, setEscrito] = useState('')
  const [buscado, setBuscado] = useState('')
  // Desde la ficha de un cliente llega la mascota ya elegida (en el estado de navegación, no en la URL).
  const { state } = useLocation() as { state: { mascota?: MascotaEncontrada } | null }
  const [mascota, setMascota] = useState(state?.mascota)
  const [idServicio, setIdServicio] = useState<number>()
  const [diaElegido, setDiaElegido] = useState<string>()
  const [horario, setHorario] = useState<Horario>()
  const [observaciones, setObservaciones] = useState('')
  const hallazgos = useBuscarMascotas(buscado)
  const servicios = useServicios()
  const programar = useProgramarCita()
  const navegar = useNavigate()
  const qc = useQueryClient()
  const avisar = useAviso()

  const servicio = servicios.data?.find((s) => s.id_servicio === idServicio)
  const fecha = diaElegido ?? primerDiaAgendable(0, servicio?.duracion_min)
  const campos = erroresPorCampo(programar.error)

  function buscar(e: FormEvent) {
    e.preventDefault()
    setBuscado(escrito.trim())
    setMascota(undefined); setIdServicio(undefined); setHorario(undefined); setDiaElegido(undefined); programar.reset()
  }

  function confirmar() {
    if (!mascota || !servicio || !horario?.id_personal || programar.isPending) return // doble clic: una sola solicitud
    programar.mutate({
      id_mascota: mascota.id_mascota, id_servicio: servicio.id_servicio, id_personal: horario.id_personal,
      fecha, hora_inicio: horario.hora_inicio, observaciones: observaciones.trim() || undefined,
    }, {
      onSuccess: (c) => { avisar('Cita agendada'); navegar(`/admin/citas/${c.id_cita}`) },
      // Si alguien tomó el horario mientras tanto, la lista se vuelve a pedir para no ofrecerlo otra vez.
      onError: () => { void qc.invalidateQueries({ queryKey: ['disponibilidad'] }); setHorario(undefined) },
    })
  }

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Nueva cita" volver={{ to: '/admin/citas', texto: 'Volver a citas' }}
        sub="Agenda una visita a nombre de un cliente. No genera cobro: úsala para cortesías o para atenciones ya cobradas fuera de la plataforma." />
      <div className="pc-agendar-admin">
        <Paso n={1} titulo="Cliente y mascota">
          <form className="pc-form" onSubmit={buscar} role="search">
            <Campo label="Nombre de la mascota, del propietario o su correo" name="q" value={escrito} onChange={(e) => setEscrito(e.target.value)}
              maxLength={60} autoComplete="off" ayuda="Escribe al menos 2 letras." />
            <Boton type="submit" icono={Search} disabled={escrito.trim().length < 2} cargando={hallazgos.isFetching && buscado === escrito.trim()}>Buscar</Boton>
          </form>
          {mascota && buscado.length < 2 && <p className="pc-texto">Agendas para <strong>{mascota.nombre}</strong>, de {mascota.propietario}. Si es otra mascota, búscala arriba.</p>}
          {buscado.length >= 2 && (
            hallazgos.isPending ? null : hallazgos.error ? <ErrorCarga error={hallazgos.error} reintentar={() => void hallazgos.refetch()} /> : (
              hallazgos.data.length === 0 ? (
                <Vacio icono={SearchX} nivel="h3" titulo="No encontramos esa mascota" texto="Prueba con otro nombre. Solo aparecen mascotas activas de clientes con la cuenta activa." />
              ) : (
                <div className="pc-opciones pc-opciones--2" role="group" aria-label="Mascotas encontradas">
                  {hallazgos.data.map((m) => (
                    <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={mascota?.id_mascota === m.id_mascota}
                      onClick={() => { setMascota(m); setIdServicio(undefined); setHorario(undefined); programar.reset() }}>
                      <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                      <span className="pc-opcion__texto">
                        <span className="pc-opcion__titulo">{m.nombre}</span>
                        <span className="pc-opcion__meta">{m.raza ?? m.especie} · de {m.propietario}{m.ciudad ? `, ${m.ciudad}` : ''}</span>
                      </span>
                      {mascota?.id_mascota === m.id_mascota && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )
            )
          )}
        </Paso>

        {mascota && (
          <Paso n={2} titulo="Servicio">
            <Consulta q={servicios} filas={3}>
              {(ss) => (
                <div className="pc-opciones pc-opciones--2" role="group" aria-label="Servicio">
                  {ss.map((s) => (
                    <button key={s.id_servicio} type="button" className="pc-opcion" aria-pressed={idServicio === s.id_servicio}
                      disabled={s.atendible === false}
                      onClick={() => { setIdServicio(s.id_servicio); setHorario(undefined); setDiaElegido(undefined); programar.reset() }}>
                      <span className="pc-opcion__texto">
                        <span className="pc-opcion__titulo">{s.nombre}</span>
                        <span className="pc-opcion__meta">
                          {s.duracion_min} min, <span className="pc-numerico">{dinero(s.precio_base)}</span>{s.requiere_veterinario ? ', con veterinario' : ''}
                        </span>
                        {s.atendible === false && <span className="pc-opcion__meta">Ahora no hay un profesional habilitado para este servicio.</span>}
                      </span>
                      {idServicio === s.id_servicio && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </Consulta>
          </Paso>
        )}

        {mascota && servicio && (
          <Paso n={3} titulo="Día y hora">
            <SelectorHorario idServicio={servicio.id_servicio} fecha={fecha} horario={horario}
              onFecha={(d) => { setDiaElegido(d); setHorario(undefined); programar.reset() }} onHorario={(h) => { setHorario(h); programar.reset() }} />
          </Paso>
        )}

        {mascota && servicio && horario && (
          <Paso n={4} titulo="Confirma">
            <Datos items={[
              { etiqueta: 'Cliente', valor: mascota.propietario },
              { etiqueta: 'Mascota', valor: mascota.nombre },
              { etiqueta: 'Servicio', valor: servicio.nombre },
              { etiqueta: 'Cuándo', valor: `${mayus(fechaLarga(fecha))}, ${hora(horario.hora_inicio)} a ${hora(horario.hora_fin)}` },
              { etiqueta: 'Atiende', valor: horario.personal ?? 'Por asignar' },
              { etiqueta: 'Cobro', valor: 'Ninguno: la visita queda sin pago registrado' },
            ]} />
            <AreaTexto label="Indicaciones para el profesional" name="observaciones" opcional value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)} maxLength={255} contador error={campos.observaciones} />
            <Alerta tipo="info">
              La visita usa la dirección y la ciudad del perfil del cliente. Después puedes cambiar el profesional o el horario desde la cita.
            </Alerta>
            <AlertaError error={programar.error} titulo="No se pudo agendar" />
            <Boton onClick={confirmar} cargando={programar.isPending}>Agendar cita</Boton>
          </Paso>
        )}
      </div>
    </div>
  )
}
