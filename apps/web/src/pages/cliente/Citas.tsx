import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { CalendarDays, CalendarPlus, XCircle } from 'lucide-react'
import { useCalificar, useCambiarEstadoCita, useCita, useCitas } from '../../lib/queries'
import { hoyISO } from '../../lib/format'
import { AlertaError, AreaTexto, Boton, BotonEnlace, Consulta, Dialogo, Encabezado, Pestanas, Seccion, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { FilaCita } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { Estrellas, EstrellasFijas } from '../../components/Estrellas'
import { proximas } from '../../lib/citas'

type Pestana = 'proximas' | 'historial'
const PESTANAS: { valor: Pestana; texto: string }[] = [
  { valor: 'proximas', texto: 'Próximas' },
  { valor: 'historial', texto: 'Historial' },
]

export function ListaCitas() {
  const q = useCitas()
  const [tab, setTab] = useState<Pestana>('proximas')
  const prox = proximas(q.data ?? [])
  // Si no hay próximas, el estado vacío ya ofrece «Programar cita»: no se repite arriba.
  const conProximas = prox.length > 0
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mis citas"
        acciones={conProximas && <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar cita</BotonEnlace>} />
      <Pestanas etiqueta="Citas" opciones={PESTANAS} valor={tab} onCambiar={setTab}>
        <Consulta q={q}>
          {(cs) => {
            const ids = new Set(prox.map((c) => c.id_cita))
            const hist = cs.filter((c) => !ids.has(c.id_cita))
              .sort((a, b) => (b.fecha + b.hora_inicio).localeCompare(a.fecha + a.hora_inicio))
            const lista = tab === 'proximas' ? prox : hist
            if (lista.length === 0) {
              return tab === 'proximas'
                ? <Vacio icono={CalendarDays} titulo="No tienes citas próximas" texto="Cuando programes una visita, aparecerá aquí."
                    accion={<BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar cita</BotonEnlace>} />
                : <Vacio icono={CalendarDays} titulo="Aún no hay historial" texto="Las citas realizadas, canceladas o vencidas aparecerán aquí." />
            }
            return <ul className="pc-lista">{lista.map((c) => <FilaCita key={c.id_cita} cita={c} to={`/cliente/citas/${c.id_cita}`} />)}</ul>
          }}
        </Consulta>
      </Pestanas>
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
        <Boton type="submit" bloque disabled={puntaje === 0} cargando={calificar.isPending}>Enviar calificación</Boton>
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
      <Consulta q={q} volver={{ to: '/cliente/citas', texto: 'Volver a mis citas' }}>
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
                      {c.calificacion.comentario && <p className="pc-texto">{c.calificacion.comentario}</p>}
                    </div>
                  </Seccion>
                )}
              </FichaCita>
              {cancelable && (
                <Boton variante="secondary" icono={XCircle} className="pc-cliente__accion" onClick={() => setConfirmando(true)}>Cancelar cita</Boton>
              )}
              <Dialogo abierto={confirmando} onCerrar={() => setConfirmando(false)} titulo="¿Cancelar esta cita?">
                <p className="pc-texto">El horario quedará libre para otra persona. Esta acción no se puede deshacer.</p>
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
