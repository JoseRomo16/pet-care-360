import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { Lock, Plus, RotateCcw, Send } from 'lucide-react'
import { useAuth, inicioDeRol } from '../../lib/auth-context'
import {
  diaDe, esTope, instante, nuevaClave, textoPlazo, useBaseAyuda, useCerrarSolicitud, useMarcarVista, useReabrirSolicitud, useResponderSolicitud, useSolicitud,
  MAX_MENSAJE, type DetalleSolicitud,
} from '../../lib/ayuda'
import { fechaCorta, hora } from '../../lib/format'
import { Alerta, AlertaError, AreaTexto, Boton, BotonEnlace, Consulta, Datos, Encabezado } from '../../components/ui'
import { Confirmar } from '../../components/kit'
import { useAviso } from '../../components/aviso-context'
import { AvisoTope, ChipEstadoAyuda, ChipPlazo } from '../../components/ayuda'


/** Por qué está cerrada, dicho a quien la mira. */
function textoCierre(d: DetalleSolicitud, admin: boolean): string {
  if (d.cerrada_por === 'sistema') return admin
    ? 'Se cerró sola: pasaron varios días sin que la persona contestara la respuesta del equipo.'
    : 'Se cerró sola: pasaron varios días sin que contestaras la respuesta del equipo.'
  if (d.cerrada_por === 'persona') return admin ? 'La persona cerró esta solicitud.' : 'Cerraste esta solicitud.'
  return admin ? 'La cerró el equipo.' : 'El equipo cerró esta solicitud.'
}

/** Lo que dice la alerta de una solicitud de datos personales cuando el equipo ya respondió: el plazo dejó de correr, pero la solicitud sigue abierta hasta cerrarse. */
function AvisoRespondida({ d, admin }: { d: DetalleSolicitud; admin: boolean }) {
  const dia = d.plazo?.respondida_en ? diaDe(d.plazo.respondida_en) : null
  const volvio = d.estado === 'Abierta' // la persona escribió de nuevo después de la respuesta
  if (admin) {
    return volvio
      ? <p><strong>La persona volvió a escribir.</strong>{dia ? ` Respondiste el ${dia}; ` : ' '}respóndele o ciérrala si quedó resuelta.</p>
      : <p><strong>{dia ? `Ya respondiste el ${dia}.` : 'Ya respondiste.'}</strong> Ciérrala si quedó resuelta. Esta solicitud no se cierra sola.</p>
  }
  return volvio
    ? <p>Recibimos tu nuevo mensaje. El equipo te responde aquí mismo y te avisamos por correo.</p>
    : <p>El equipo respondió tu solicitud{dia ? ` el ${dia}` : ''}. Léela aquí en la app; si quedó resuelta, puedes cerrarla, y si no, escribe en la conversación.</p>
}

function Detalle({ d, admin }: { d: DetalleSolicitud; admin: boolean }) {
  const base = useBaseAyuda()
  const { usuario } = useAuth()
  const avisar = useAviso()
  const responder = useResponderSolicitud(d.id_solicitud)
  const cerrar = useCerrarSolicitud(d.id_solicitud)
  const reabrir = useReabrirSolicitud(d.id_solicitud)
  const vista = useMarcarVista()
  const [texto, setTexto] = useState('')
  const [errorLocal, setErrorLocal] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  // La clave sobrevive a un reintento (no duplica el mensaje) y se renueva cuando el envío salió bien.
  const clave = useRef(nuevaClave())
  const marcada = useRef<number | null>(null)
  const cerrada = d.estado === 'Cerrada'
  const esDatos = d.categoria === 'datos'
  // El equipo no puede cerrar una de «Mis datos personales» que aún no respondió (la API también lo rechaza); la persona sí puede cerrar la suya.
  const puedeCerrar = !(admin && esDatos && !d.primera_respuesta_en)

  // Quien escribió abre la conversación: se apaga «Respuesta nueva» (una sola vez por respuesta).
  useEffect(() => {
    if (admin || !d.respuesta_nueva || marcada.current === d.id_solicitud) return
    marcada.current = d.id_solicitud
    vista.mutate(d.id_solicitud)
  }, [admin, d.respuesta_nueva, d.id_solicitud]) // eslint-disable-line react-hooks/exhaustive-deps -- `vista` cambia en cada render

  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    const limpio = texto.trim()
    if (limpio.length < 2) { setErrorLocal('Escribe al menos 2 caracteres.'); return }
    setErrorLocal(null)
    responder.mutate({ texto: limpio, clave: clave.current }, {
      onSuccess: () => { setTexto(''); clave.current = nuevaClave(); avisar(admin ? 'Respuesta enviada' : 'Mensaje enviado') },
    })
  }

  const quien = (autor: 'persona' | 'equipo') =>
    autor === 'equipo' ? 'PetCare 360°' : admin ? (d.persona?.nombre ?? 'Persona') : 'Tú'

  const sub = [d.categoria_nombre, d.tipo_datos === 'reclamo' ? 'Reclamo' : d.tipo_datos === 'consulta' ? 'Consulta' : null, `enviada ${instante(d.creada_en)}`]
    .filter(Boolean).join(' · ')

  const datosAdmin = admin && d.persona ? [
    { etiqueta: 'Persona', valor: d.persona.id_cliente ? <><Link className="pc-enlace-cliente" to={`/admin/clientes/${d.persona.id_cliente}`}>{d.persona.nombre}</Link> · Cliente</> : `${d.persona.nombre} · ${d.persona.rol === 'Personal' ? 'Profesional' : 'Cliente'}` },
    { etiqueta: 'Correo', valor: <a href={`mailto:${d.persona.correo}`}>{d.persona.correo}</a> },
    ...(d.persona.telefono ? [{ etiqueta: 'Teléfono', valor: d.persona.telefono }] : []),
  ] : []
  const datosCita = d.cita ? [{
    etiqueta: 'Cita',
    valor: <Link to={`${inicioDeRol(usuario?.rol ?? 'Cliente')}/citas/${d.cita.id_cita}`}>{fechaCorta(d.cita.fecha)} · {hora(d.cita.hora)} · {d.cita.servicio} · {d.cita.mascota}</Link>,
  }] : []

  return (
    <>
      <Encabezado titulo={d.asunto} sub={sub} volver={{ to: base, texto: admin ? 'Bandeja de ayuda' : 'Mis solicitudes' }} />

      <div className="pc-ayuda-estado">
        <ChipEstadoAyuda estado={d.estado} />
        {d.plazo && !cerrada && <ChipPlazo plazo={d.plazo} estado={d.estado} admin={admin} />}
      </div>

      {d.plazo && !cerrada && (
        <Alerta tipo={d.plazo.nivel === 'en_plazo' || d.plazo.nivel === 'respondida' ? 'info' : 'aviso'}>
          {d.plazo.nivel === 'respondida'
            ? <AvisoRespondida d={d} admin={admin} />
            : admin
            ? <p><strong>{d.tipo_datos === 'reclamo' ? 'Reclamo' : 'Consulta'} sobre datos personales · {textoPlazo(d.plazo)}.</strong> El plazo es el de la Política: {d.plazo.dias_plazo} días hábiles. Esta solicitud no se cierra sola. Para cerrarla, primero respóndela.</p>
            : <p>Es {d.tipo_datos === 'reclamo' ? 'un reclamo' : 'una consulta'} sobre tus datos personales: te respondemos a más tardar el <span className="pc-ayuda-enfasis">{fechaCorta(d.plazo.fecha_limite)}</span> ({d.plazo.dias_plazo} días hábiles). Cuando haya respuesta te avisamos por correo; léela aquí en la app.</p>}
        </Alerta>
      )}

      {(datosAdmin.length > 0 || datosCita.length > 0) && <Datos items={[...datosAdmin, ...datosCita]} />}

      <section aria-label="Conversación">
        <ol className="pc-ayuda-mensajes">
          {d.mensajes.map((m) => (
            <li key={m.id_mensaje} className={`pc-ayuda-mensaje pc-ayuda-mensaje--${(m.autor === 'equipo') === admin ? 'mio' : 'otro'}`}>
              <p className="pc-ayuda-mensaje__quien"><strong>{quien(m.autor)}</strong><time dateTime={m.creado_en}>{instante(m.creado_en)}</time></p>
              <p className="pc-ayuda-mensaje__texto">{m.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {cerrada ? (
        <Alerta tipo="info">
          <p><strong>Esta solicitud está cerrada.</strong> {textoCierre(d, admin)}{d.cerrada_en ? ` (${instante(d.cerrada_en)})` : ''}</p>
          {!admin && <p>Si necesitas algo más, abre una nueva solicitud.</p>}
        </Alerta>
      ) : (
        <form className="pc-form pc-ayuda-responder" onSubmit={enviar} noValidate>
          <AreaTexto label={admin ? 'Tu respuesta' : 'Escribe un mensaje'} name="texto" rows={4} value={texto} maxLength={MAX_MENSAJE} contador
            ayuda={admin
              ? (esDatos ? 'La persona recibe un correo con el aviso, sin el texto: lo lee dentro de la app.' : 'La persona la lee en la app y le llega por correo.')
              : 'No escribas contraseñas ni datos de tu tarjeta.'}
            error={errorLocal ?? undefined}
            onChange={(e) => { setTexto(e.target.value); if (errorLocal) setErrorLocal(null); if (responder.isError) responder.reset() }} />
          {esTope(responder.error)
            ? <AvisoTope error={responder.error} asunto={d.asunto} mensaje={texto} base={base} />
            : <AlertaError error={responder.error} titulo="No se pudo enviar" />}
          <div className="pc-acciones">
            <Boton type="submit" icono={Send} cargando={responder.isPending}>{admin ? 'Enviar respuesta' : 'Enviar mensaje'}</Boton>
          </div>
        </form>
      )}

      <div className="pc-ayuda-acciones">
        {!cerrada && puedeCerrar && <Boton variante="secondary" icono={Lock} onClick={() => setConfirmando(true)}>Cerrar solicitud</Boton>}
        {cerrada && admin && (
          <Boton variante="secondary" icono={RotateCcw} cargando={reabrir.isPending}
            onClick={() => reabrir.mutate(undefined, { onSuccess: () => avisar('Solicitud reabierta') })}>Reabrir</Boton>
        )}
        {cerrada && !admin && <BotonEnlace to={`${base}/nueva`} icono={Plus}>Nueva solicitud</BotonEnlace>}
      </div>
      {reabrir.error && <AlertaError error={reabrir.error} titulo="No se pudo reabrir" />}

      <Confirmar abierto={confirmando} onCerrar={() => setConfirmando(false)} titulo="¿Cerrar esta solicitud?" tono="primary"
        texto={admin
          ? 'La persona ya no podrá escribir en ella. Podrás reabrirla si hace falta.'
          : 'Ya no podrás escribir en ella y no se puede reabrir. Si necesitas algo más, abre una nueva solicitud.'}
        nota={admin && esDatos ? 'Es una solicitud de datos personales: ciérrala solo cuando ya respondiste lo que pidió.' : undefined}
        etiquetaConfirmar="Cerrar solicitud" etiquetaCancelar="Mantener abierta" cargando={cerrar.isPending} error={cerrar.error}
        onConfirmar={() => cerrar.mutate(undefined, { onSuccess: () => { setConfirmando(false); avisar('Solicitud cerrada') } })} />
    </>
  )
}

/** La conversación de una solicitud: la ven la persona que la escribió y la administración (la misma pantalla, con permisos distintos). */
export default function Conversacion({ admin = false }: { admin?: boolean }) {
  const id = Number(useParams().id)
  const base = useBaseAyuda()
  const q = useSolicitud(id)
  return (
    <div className="pc-pantalla">
      <Consulta q={q} esqueleto="detalle" tituloError="Solicitud de ayuda"
        volver={{ to: base, texto: admin ? 'Volver a la bandeja' : 'Volver a mis solicitudes' }}>
        {(d) => <Detalle key={d.id_solicitud} d={d} admin={admin} />}
      </Consulta>
    </div>
  )
}
