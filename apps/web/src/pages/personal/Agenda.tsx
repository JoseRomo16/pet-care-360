import { useMemo, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { CalendarCheck, CheckCircle2, ClipboardPlus, UserX } from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import { useCambiarEstadoCita, useCita, useCitas, useRegistrarTratamiento } from '../../lib/queries'
import { diaDelMes, diaSemanaCorto, fechaCorta, fechaLarga, hoyISO, mesCorto, nombreCorto, sumarDias } from '../../lib/format'
import { erroresPorCampo } from '../../lib/api'
import type { CitaDetalle } from '../../lib/types'
import { AlertaError, AreaTexto, Boton, Campo, Consulta, Dialogo, Encabezado, Seccion, Vacio } from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { FilaCita } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { Visita } from '../../components/Visita'

/** Agenda del día (manual, pantalla 17): la siguiente visita arriba y el resto en orden. */
export default function Agenda() {
  const { usuario } = useAuth()
  const hoy = hoyISO()
  const [fecha, setFecha] = useState(hoy)
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => sumarDias(hoy, i - 1)), [hoy])
  const q = useCitas({ fecha })

  return (
    <div className="pc-pantalla">
      <Encabezado titulo={`Hola, ${nombreCorto(usuario?.nombres ?? '')}`} sub={`Tu agenda de ${fechaLarga(fecha)}.`} />
      <div className="pc-dias" role="group" aria-label="Día de la agenda">
        {dias.map((d) => (
          <button key={d} type="button" className="pc-dia" aria-pressed={fecha === d} aria-label={fechaLarga(d)} onClick={() => setFecha(d)}>
            <span>{d === hoy ? 'Hoy' : diaSemanaCorto(d)}</span><strong>{diaDelMes(d)}</strong><span>{mesCorto(d)}</span>
          </button>
        ))}
      </div>
      <Consulta q={q}>
        {(cs) => {
          const activas = cs.filter((c) => c.estado === 'Programada' || c.estado === 'Confirmada')
          const siguiente = activas[0]
          if (cs.length === 0) {
            return <Vacio icono={CalendarCheck} titulo="Sin visitas este día" texto="Cuando un cliente agende contigo, la visita aparecerá aquí." />
          }
          return (
            <>
              {siguiente && (
                <Visita to={`/personal/citas/${siguiente.id_cita}`} fecha={siguiente.fecha} horaInicio={siguiente.hora_inicio}
                  titulo={`${siguiente.servicio} para ${siguiente.mascota}`} detalle={siguiente.especie}
                  direccion={siguiente.direccion_atencion} accion="Abrir la visita" />
              )}
              <Seccion titulo={`${cs.length} ${cs.length === 1 ? 'visita' : 'visitas'}, ${activas.length} pendientes`}>
                <ul className="pc-lista">
                  {cs.map((c) => <FilaCita key={c.id_cita} cita={c} conFecha={false} mostrar="mascota" to={`/personal/citas/${c.id_cita}`} />)}
                </ul>
              </Seccion>
            </>
          )
        }}
      </Consulta>
    </div>
  )
}

function FormTratamiento({ cita, onListo }: { cita: CitaDetalle; onListo: () => void }) {
  const registrar = useRegistrarTratamiento(cita.id_cita)
  const avisar = useAviso()
  const campos = erroresPorCampo(registrar.error)
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    registrar.mutate(datosDeFormulario(e.currentTarget) as never, { onSuccess: () => { avisar('Tratamiento registrado'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={registrar.error} titulo="No se pudo registrar" />
      <Campo label="Tipo de tratamiento" name="tipo_tratamiento" defaultValue={cita.servicio.slice(0, 40)} maxLength={40} error={campos.tipo_tratamiento} />
      <AreaTexto label="Descripción" name="descripcion" maxLength={2000} placeholder="Qué se hizo y qué se encontró." error={campos.descripcion} />
      <div className="pc-form__fila">
        <Campo label="Medicamentos" name="medicamentos" opcional maxLength={255} />
        <Campo label="Dosis" name="dosis" opcional maxLength={100} />
      </div>
      <AreaTexto label="Recomendaciones para el propietario" name="recomendaciones" opcional maxLength={2000} />
      <Campo label="Próximo control" name="proximo_control" type="date" opcional min={hoyISO()} error={campos.proximo_control} />
      <Boton type="submit" bloque cargando={registrar.isPending}>Guardar tratamiento</Boton>
    </form>
  )
}

/** Atención de una visita (CU-03): confirmar → realizada → tratamiento; o no atendida. */
export function AtencionCita() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const estado = useCambiarEstadoCita(id)
  const avisar = useAviso()
  const [tratamiento, setTratamiento] = useState(false)
  const [ausente, setAusente] = useState(false)

  return (
    <div className="pc-pantalla">
      <Consulta q={q}>
        {(c) => (
          <>
            <Encabezado titulo={c.servicio} volver={{ to: '/personal', texto: 'Agenda' }} />
            <FichaCita cita={c}>
              <AlertaError error={estado.error} />
              {c.estado === 'Programada' && (
                <div className="pc-acciones">
                  <Boton variante="rol" icono={CalendarCheck} cargando={estado.isPending}
                    onClick={() => estado.mutate('Confirmada', { onSuccess: () => avisar('Visita confirmada') })}>Confirmar visita</Boton>
                </div>
              )}
              {c.estado === 'Confirmada' && c.fecha > hoyISO() && (
                <p className="pc-campo__ayuda">Podrás marcarla como realizada a partir del día de la visita ({fechaCorta(c.fecha)}).</p>
              )}
              {c.estado === 'Confirmada' && (
                <div className="pc-acciones">
                  <Boton variante="rol" icono={CheckCircle2} cargando={estado.isPending} disabled={c.fecha > hoyISO()}
                    onClick={() => estado.mutate('Realizada', { onSuccess: () => { avisar('Visita marcada como realizada'); setTratamiento(true) } })}>
                    Marcar como realizada
                  </Boton>
                  <Boton variante="ghost" icono={UserX} onClick={() => setAusente(true)}>No atendida</Boton>
                </div>
              )}
              {c.estado === 'Realizada' && !c.tratamiento && (
                <Boton variante="rol" icono={ClipboardPlus} onClick={() => setTratamiento(true)}>Registrar tratamiento</Boton>
              )}
            </FichaCita>
            <Dialogo abierto={tratamiento} onCerrar={() => setTratamiento(false)} titulo={`Tratamiento de ${c.mascota.nombre}`}>
              <FormTratamiento cita={c} onListo={() => setTratamiento(false)} />
            </Dialogo>
            <Dialogo abierto={ausente} onCerrar={() => setAusente(false)} titulo="¿Marcar como no atendida?">
              <p style={{ margin: 0 }}>Úsalo si nadie recibió la visita en la dirección indicada.</p>
              <div className="pc-dialogo__acciones">
                <Boton variante="secondary" onClick={() => setAusente(false)}>Volver</Boton>
                <Boton variante="destructive" cargando={estado.isPending}
                  onClick={() => estado.mutate('No atendida', { onSuccess: () => { setAusente(false); avisar('Visita marcada como no atendida') } })}>
                  Marcar no atendida
                </Boton>
              </div>
            </Dialogo>
          </>
        )}
      </Consulta>
    </div>
  )
}
