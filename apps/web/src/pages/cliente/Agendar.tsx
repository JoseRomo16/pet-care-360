import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CalendarCheck, Check, Clock, PawPrint, Stethoscope, UserRound } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useDisponibilidad, useMascotas, useProgramarCita, useServicios } from '../../lib/queries'
import { diaDelMes, diaSemanaCorto, dinero, fechaLarga, hoyISO, hora, mesCorto, sumarDias } from '../../lib/format'
import type { Horario } from '../../lib/types'
import {
  Alerta, AlertaError, AreaTexto, Boton, BotonEnlace, Campo, Cargando, Consulta, Encabezado, ErrorCarga, Vacio,
} from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'

const DIAS_VISIBLES = 14

function Paso({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="pc-paso" aria-labelledby={`paso-${n}`}>
      <h2 className="pc-paso__titulo" id={`paso-${n}`}><span className="pc-paso__num" aria-hidden="true">{n}</span>{titulo}</h2>
      {children}
    </section>
  )
}

/** Asistente de agendamiento (CU-02): mascota → servicio → día → hora → dirección. */
export default function Agendar() {
  const [params] = useSearchParams()
  const { usuario } = useAuth()
  const mascotas = useMascotas()
  const servicios = useServicios()
  const programar = useProgramarCita()
  const navegar = useNavigate()
  const avisar = useAviso()

  const [idMascota, setIdMascota] = useState<number | undefined>(() => Number(params.get('mascota')) || undefined)
  const [idServicio, setIdServicio] = useState<number>()
  const [fecha, setFecha] = useState(() => hoyISO())
  const [horario, setHorario] = useState<Horario>()
  const [direccion, setDireccion] = useState(usuario?.direccion ?? '')
  const [observaciones, setObservaciones] = useState('')

  const dias = useMemo(() => Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoyISO(), i)), [])
  const disp = useDisponibilidad(idServicio, fecha)
  const servicio = servicios.data?.find((s) => s.id_servicio === idServicio)
  const mascota = mascotas.data?.find((m) => m.id_mascota === idMascota)
  const libres = disp.data?.horarios.filter((h) => h.disponible).length ?? 0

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

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Programar cita" volver={{ to: '/cliente', texto: 'Inicio' }}
        sub="El profesional va hasta tu casa. Elige y confirma en un minuto." />

      <Paso n={1} titulo="¿Para quién es la cita?">
        <Consulta q={mascotas} filas={2}>
          {(ms) => ms.length === 0 ? (
            <Vacio icono={PawPrint} titulo="Primero registra a tu mascota"
              accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
          ) : (
            <div className="pc-opciones pc-opciones--2">
              {ms.map((m) => (
                <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota}
                  onClick={() => setIdMascota(m.id_mascota)}>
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
                  onClick={() => { setIdServicio(s.id_servicio); setHorario(undefined) }}>
                  <span className="pc-opcion__texto">
                    <span className="pc-opcion__titulo">{s.nombre}</span>
                    <span className="pc-opcion__meta">
                      {s.duracion_min} min, desde {dinero(s.precio_base)}{s.requiere_veterinario ? ', con veterinario' : ''}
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
              <p className="pc-muted" style={{ margin: 0 }}>{libres} horarios libres para {fechaLarga(fecha)}.{libres < (disp.data?.horarios.length ?? 0) ? ' Los tachados ya están ocupados.' : ''}</p>
              <div className="pc-horas" role="group" aria-label="Hora de inicio">
                {disp.data?.horarios.map((h) => (
                  <button key={h.hora_inicio} type="button" className="pc-hora" disabled={!h.disponible}
                    aria-pressed={horario?.hora_inicio === h.hora_inicio}
                    aria-label={`${hora(h.hora_inicio)}${h.disponible ? '' : ', ocupado'}`}
                    onClick={() => setHorario(h)}>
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
          <div className="pc-tarjeta">
            <dl className="pc-datos">
              <dt><Stethoscope size={16} aria-label="Servicio" /></dt><dd><strong>{servicio.nombre}</strong> para {mascota.nombre}</dd>
              <dt><Clock size={16} aria-label="Cuándo" /></dt>
              <dd>{fechaLarga(fecha).replace(/^./, (c) => c.toUpperCase())}, de {hora(horario.hora_inicio)} a {hora(horario.hora_fin)}</dd>
              <dt><UserRound size={16} aria-label="Profesional" /></dt><dd>Te atiende {horario.personal}</dd>
            </dl>
          </div>
          <Campo label="Dirección de la visita" value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={150}
            ayuda="Por defecto usamos la dirección de tu perfil." />
          <AreaTexto label="Indicaciones para el profesional" opcional value={observaciones} maxLength={500}
            onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej.: timbre dañado, llamar al llegar." />
          <AlertaError error={programar.error} titulo="No se pudo programar" />
          <div className="pc-barra-accion">
            <Boton bloque icono={CalendarCheck} cargando={programar.isPending} onClick={confirmar}>Confirmar cita</Boton>
          </div>
          <p className="pc-muted" style={{ margin: 0, textAlign: 'center' }}>
            Puedes cancelarla desde <Link to="/cliente/citas">Mis citas</Link> mientras no se haya realizado.
          </p>
        </Paso>
      )}
    </div>
  )
}
