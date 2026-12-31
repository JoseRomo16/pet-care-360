import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarDays, CalendarPlus, ChevronRight, CreditCard, XCircle } from 'lucide-react'
import { usePagos } from '../../lib/pagos'
import { useCalificar, useCambiarEstadoCita, useCita, useCitas } from '../../lib/queries'
import { useAhora } from '../../lib/useAhora'
import { CONTACTO } from '../../landing/contacto'
import { diaDelMes, diaSemanaCorto, hoyISO, hora, horaDeInstante, mesCorto, sumarDias } from '../../lib/format'
import type { Cita } from '../../lib/types'
import { Confirmar } from '../../components/kit'
import {
  Alerta, AlertaError, AreaTexto, Avatar, Boton, BotonEnlace, ChipEstado, Consulta, Datos, Encabezado, Pestanas, Seccion, Vacio,
} from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { FichaCita } from '../../components/DetalleCita'
import { ReprogramarCita } from '../../components/ReprogramarCita'
import { Estrellas, EstrellasFijas } from '../../components/Estrellas'
import { estadoVisible, proximas, textoInstante, ventanaAbierta } from '../../lib/citas'
import { CoberturaCita } from '../../components/CoberturaCita'
import { efectoDeCancelar } from '../../lib/devoluciones'

/** Rótulo del día en la columna de fecha: «hoy», «mañana» o el día de la semana abreviado. */
function rotuloDia(iso: string) {
  const hoy = hoyISO()
  if (iso === hoy) return 'hoy'
  if (iso === sumarDias(hoy, 1)) return 'mañana'
  return diaSemanaCorto(iso)
}

/**
 * Fila de cita del Cliente: columna de fecha (día de la semana, número, mes) y, al lado,
 * servicio, hora, mascota y profesional. El estado va bajo el título en móvil y a la derecha en pantallas anchas.
 */
export function FilaCitaCliente({ cita, conMascota = true }: { cita: Cita; conMascota?: boolean }) {
  return (
    <li>
      <Link to={`/cliente/citas/${cita.id_cita}`} className="pc-fila">
        <span className="pc-cita-fecha">
          <span className="pc-cita-fecha__sem">{rotuloDia(cita.fecha)}</span>
          <span className="pc-cita-fecha__dia">{diaDelMes(cita.fecha)}</span>
          <span className="pc-cita-fecha__mes">{mesCorto(cita.fecha)}</span>
        </span>
        <span className="pc-fila__cuerpo">
          <span className="pc-fila__titulo">{cita.servicio}</span>
          <span className="pc-fila__meta">
            <span className="pc-numerico">{hora(cita.hora_inicio)}</span>
            {conMascota && <span><IconoEspecie especie={cita.especie} size={15} />{cita.mascota}</span>}
            <span>{cita.personal}</span>
          </span>
          <span className="pc-fila__estado"><ChipEstado estado={estadoVisible(cita)} /></span>
        </span>
        <span className="pc-fila__fin">
          <span className="pc-fila__estado-lateral"><ChipEstado estado={estadoVisible(cita)} /></span>
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </li>
  )
}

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
            return <ul className="pc-lista">{lista.map((c) => <FilaCitaCliente key={c.id_cita} cita={c} />)}</ul>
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

/** Qué hacer cuando ya no se puede cancelar desde la app. Sin canal publicado no se inventa uno. */
function AyudaCita({ id }: { id: number }) {
  const escribir = <Link to={`/cliente/ayuda/nueva?cita=${id}`}>escríbenos desde la app</Link>
  return CONTACTO.correo
    ? <>{escribir} o a <a href={`mailto:${CONTACTO.correo}`}>{CONTACTO.correo}</a></>
    : <>{escribir}</>
}

export function DetalleCitaCliente() {
  const id = Number(useParams().id)
  const ahora = useAhora(15_000)
  const q = useCita(id, { vivo: true })
  const cancelar = useCambiarEstadoCita(id)
  const pagos = usePagos()
  const [confirmando, setConfirmando] = useState(false)
  const avisar = useAviso()

  return (
    <div className="pc-pantalla">
      <Consulta q={q} esqueleto="detalle" filas={5} tituloError="Detalle de la cita" volver={{ to: '/cliente/citas', texto: 'Volver a mis citas' }}>
        {(c) => {
          // La API fija hasta cuándo se puede cancelar y reprogramar; aquí solo se lee.
          const abierta = c.estado === 'Programada' || c.estado === 'Confirmada'
          const cancelable = abierta && ventanaAbierta(c.cancelable_hasta, ahora)
          // Con el plan pagado en el otro modo de pago la API no deja reprogramar.
          const otroModo = !!c.plan?.otro_modo
          const reprogramable = abierta && !otroModo && ventanaAbierta(c.reprogramable_hasta, ahora)
          const porPagar = c.estado === 'Pendiente de pago'
          const pagoPendiente = porPagar ? pagos.data?.find((p) => p.id_cita === c.id_cita && p.estado === 'Pendiente') : undefined
          const efecto = efectoDeCancelar(c)
          return (
            <>
              <Encabezado titulo={c.servicio} volver={{ to: '/cliente/citas', texto: 'Mis citas' }}
                sub={`Visita a domicilio para ${c.mascota.nombre}`} />
              <div className="pc-detalle">
                <div className="pc-detalle__principal">
                  {porPagar && (
                    <Alerta tipo="aviso">
                      <strong>Tu horario está apartado, falta el pago</strong>
                      {/* Con el pago aprobado la cita queda «Programada»; la confirma el profesional, no el pago. */}
                      <p>
                        Cuando se apruebe el pago, tu cita quedará programada y el profesional la confirmará.
                        {pagoPendiente && !pagoPendiente.id_transaccion
                          ? <> Tienes hasta las {horaDeInstante(pagoPendiente.expira_en)} para pagar; si no se completa a tiempo, el horario se libera.</>
                          : ' Si el pago no se completa a tiempo, el horario se libera.'}
                      </p>
                      {pagoPendiente && (
                        <BotonEnlace to={`/cliente/pagos/${pagoPendiente.referencia}`} icono={CreditCard}>
                          {pagoPendiente.id_transaccion ? 'Ver estado del pago' : 'Ir a pagar'}
                        </BotonEnlace>
                      )}
                    </Alerta>
                  )}
                  <FichaCita cita={c}>
                    <CoberturaCita cita={c} />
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
                </div>
                <aside className="pc-detalle__lateral" aria-label="Profesional y gestión de la cita">
                  <Seccion titulo="Quién te atiende">
                    <div className="pc-tarjeta pc-datos-en-linea">
                      <div className="pc-tarjeta__cabeza">
                        <Avatar nombre={c.personal.nombre} />
                        <div className="pc-tarjeta__cabeza-texto">
                          <span className="pc-tarjeta__titulo">{c.personal.nombre}</span>
                          <span className="pc-tarjeta__meta">{c.personal.cargo}</span>
                        </div>
                      </div>
                      <Datos items={[
                        { etiqueta: 'Duración', valor: `${c.duracion_min} min` },
                      ]} />
                    </div>
                  </Seccion>
                  {(cancelable || reprogramable) && (
                    <div className="pc-tarjeta">
                      {otroModo && <p className="pc-texto">Esta visita no se puede reprogramar: su plan se pagó en otro modo de pago (de prueba o real).</p>}
                      <p className="pc-texto pc-muted">
                        ¿Cambiaron tus planes? {otroModo ? 'Puedes cancelarla' : 'Puedes cancelar o reprogramar'} hasta <strong>{textoInstante((cancelable ? c.cancelable_hasta : c.reprogramable_hasta)!, ahora)}</strong>
                      </p>
                      {reprogramable && <ReprogramarCita cita={c} />}
                      {cancelable && <Boton variante="peligro" icono={XCircle} bloque onClick={() => setConfirmando(true)}>Cancelar cita</Boton>}
                    </div>
                  )}
                  {abierta && !cancelable && !reprogramable && (
                    <div className="pc-tarjeta" role="note">
                      <p className="pc-texto"><strong>{otroModo ? 'Puedes cancelar' : 'Puedes cancelar o reprogramar'} hasta {c.cancelable_hasta ? textoInstante(c.cancelable_hasta, ahora) : 'unas horas antes de la visita'}</strong></p>
                      <p className="pc-texto pc-muted">Ese momento ya pasó, así que no puedes hacerlo desde la app. Si tienes una emergencia, <AyudaCita id={c.id_cita} />: revisaremos tu caso.</p>
                    </div>
                  )}
                  <p className="pc-texto pc-muted"><Link to="/ayuda">¿Necesitas ayuda con esta cita?</Link> Cancelaciones, devoluciones y contacto.</p>
                </aside>
              </div>
              <Confirmar abierto={confirmando} onCerrar={() => setConfirmando(false)} titulo="¿Cancelar esta cita?"
                texto="El horario quedará libre para otra persona. Esta acción no se puede deshacer." nota={efecto}
                etiquetaConfirmar="Cancelar cita" etiquetaCancelar="Conservar cita" cargando={cancelar.isPending} error={cancelar.error}
                onConfirmar={() => cancelar.mutate('Cancelada', {
                  onSuccess: (r) => {
                    setConfirmando(false)
                    avisar(r.plan_uso_devuelto ? 'Cita cancelada. Se te devolvió 1 uso de tu plan' : r.devolucion ? 'Cita cancelada. Registramos tu devolución' : 'Cita cancelada')
                  },
                })} />
            </>
          )
        }}
      </Consulta>
    </div>
  )
}
