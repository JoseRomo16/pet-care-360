import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { CalendarDays, CalendarPlus, XCircle } from 'lucide-react'
import { useCalificar, useCambiarEstadoCita, useCita, useCitas } from '../../lib/queries'
import { hoyISO } from '../../lib/format'
import { AlertaError, AreaTexto, Boton, BotonEnlace, Consulta, Dialogo, Encabezado, Seccion, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { FilaCita } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { Estrellas, EstrellasFijas } from '../../components/Estrellas'
import { proximas } from '../../lib/citas'

export function ListaCitas() {
  const q = useCitas()
  const [tab, setTab] = useState<'proximas' | 'historial'>('proximas')
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mis citas" acciones={<BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar</BotonEnlace>} />
      <div className="pc-tabs" role="tablist" aria-label="Citas">
        <button type="button" role="tab" className="pc-tabs__tab" aria-selected={tab === 'proximas'} onClick={() => setTab('proximas')}>Próximas</button>
        <button type="button" role="tab" className="pc-tabs__tab" aria-selected={tab === 'historial'} onClick={() => setTab('historial')}>Historial</button>
      </div>
      <Consulta q={q}>
        {(cs) => {
          const prox = proximas(cs)
          const ids = new Set(prox.map((c) => c.id_cita))
          const hist = cs.filter((c) => !ids.has(c.id_cita))
            .sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))
          const lista = tab === 'proximas' ? prox : hist
          if (lista.length === 0) {
            return tab === 'proximas'
              ? <Vacio icono={CalendarDays} titulo="No tienes citas próximas" texto="Cuando programes una visita, aparecerá aquí."
                  accion={<BotonEnlace to="/cliente/agendar">Programar cita</BotonEnlace>} />
              : <Vacio icono={CalendarDays} titulo="Aún no hay historial" texto="Las citas realizadas, canceladas o vencidas aparecerán aquí." />
          }
          return <ul className="pc-lista">{lista.map((c) => <FilaCita key={c.id_cita} cita={c} to={`/cliente/citas/${c.id_cita}`} />)}</ul>
        }}
      </Consulta>
    </div>
  )
}

function Calificar({ id }: { id: number }) {
  const [puntaje, setPuntaje] = useState(0)
  const calificar = useCalificar(id)
  const avisar = useAviso()
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const comentario = String(new FormData(e.currentTarget).get('comentario') ?? '').trim()
    calificar.mutate({ puntaje, comentario: comentario || undefined }, { onSuccess: () => avisar('Gracias, calificación enviada') })
  }
  return (
    <Seccion titulo="Califica la atención">
      <form className="pc-tarjeta pc-form" onSubmit={enviar}>
        <Estrellas valor={puntaje} onCambio={setPuntaje} />
        <AreaTexto label="Comentario" name="comentario" opcional maxLength={500} />
        <AlertaError error={calificar.error} />
        <Boton type="submit" disabled={puntaje === 0} cargando={calificar.isPending}>Enviar calificación</Boton>
      </form>
    </Seccion>
  )
}

export function DetalleCitaCliente() {
  const id = Number(useParams().id)
  const q = useCita(id)
  const cancelar = useCambiarEstadoCita(id)
  const [confirmando, setConfirmando] = useState(false)
  const avisar = useAviso()

  return (
    <div className="pc-pantalla">
      <Consulta q={q}>
        {(c) => {
          const cancelable = (c.estado === 'Programada' || c.estado === 'Confirmada') && c.fecha >= hoyISO()
          return (
            <>
              <Encabezado titulo={c.servicio} volver={{ to: '/cliente/citas', texto: 'Mis citas' }} />
              <FichaCita cita={c}>
                {c.estado === 'Realizada' && !c.calificacion && <Calificar id={id} />}
                {c.calificacion && (
                  <Seccion titulo="Tu calificación">
                    <div className="pc-tarjeta">
                      <EstrellasFijas puntaje={c.calificacion.puntaje} />
                      {c.calificacion.comentario && <p style={{ margin: 0 }}>{c.calificacion.comentario}</p>}
                    </div>
                  </Seccion>
                )}
              </FichaCita>
              {cancelable && (
                <Boton variante="secondary" icono={XCircle} onClick={() => setConfirmando(true)}>Cancelar cita</Boton>
              )}
              <Dialogo abierto={confirmando} onCerrar={() => setConfirmando(false)} titulo="¿Cancelar esta cita?">
                <p style={{ margin: 0 }}>El horario quedará libre para otra persona. Esta acción no se puede deshacer.</p>
                <AlertaError error={cancelar.error} />
                <div className="pc-dialogo__acciones">
                  <Boton variante="secondary" onClick={() => setConfirmando(false)}>Conservar cita</Boton>
                  <Boton variante="destructive" cargando={cancelar.isPending} onClick={() => cancelar.mutate('Cancelada', {
                    onSuccess: () => { setConfirmando(false); avisar('Cita cancelada') },
                  })}>Cancelar cita</Boton>
                </div>
              </Dialogo>
            </>
          )
        }}
      </Consulta>
    </div>
  )
}
