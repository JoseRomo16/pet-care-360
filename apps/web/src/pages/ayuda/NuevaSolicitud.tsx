import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Send } from 'lucide-react'
import { ApiError, erroresPorCampo } from '../../lib/api'
import { useAuth } from '../../lib/auth-context'
import {
  CATEGORIAS_AYUDA, MAX_ASUNTO, MAX_MENSAJE, MIN_ASUNTO, MIN_MENSAJE, TIPOS_DATOS_AYUDA,
  borrarBorrador, esTope, guardarBorrador, leerBorrador, nuevaClave, useBaseAyuda, useCrearSolicitud,
  type Borrador, type CategoriaAyuda, type TipoDatos,
} from '../../lib/ayuda'
import { useCitas } from '../../lib/queries'
import { fechaCorta, hora } from '../../lib/format'
import { Alerta, AlertaError, AreaTexto, Boton, Campo, Encabezado, Selector } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { AvisoTope } from '../../components/ayuda'

const CATEGORIAS_VALIDAS = new Set<string>(CATEGORIAS_AYUDA.map((c) => c.valor))
/** La cita solo se pide donde tiene sentido; en las demás categorías no se ofrece. */
const CON_CITA: CategoriaAyuda[] = ['cita', 'pagos']
/** Un fallo sin respuesta clara (sin red o 5xx) pudo haber guardado la solicitud: ahí el reintento conserva la misma clave. */
const esAmbiguo = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500)

/** Colapsa los espacios del asunto y recorta: igual que lo hace la API (se valida el mismo texto que se envía). */
const limpiarAsunto = (t: string) => t.replace(/\s+/g, ' ').trim()

function inicial(idUsuario: number, params: URLSearchParams): Borrador {
  const previo = leerBorrador(idUsuario)
  const base: Borrador = previo ?? { categoria: '', tipo_datos: '', asunto: '', mensaje: '', id_cita: '', clave: nuevaClave() }
  const cita = params.get('cita')
  // Venir desde una cita preselecciona la categoría y la cita, sin pisar lo que ya se había escrito.
  if (cita && /^\d+$/.test(cita) && !previo) return { ...base, categoria: 'cita', id_cita: cita }
  const cat = params.get('categoria')
  if (cat && CATEGORIAS_VALIDAS.has(cat) && !previo) return { ...base, categoria: cat as CategoriaAyuda }
  return base
}

/**
 * Formulario «Necesito ayuda» (cliente y profesional). Lo escrito se guarda en la sesión de la pestaña: si se llega a un tope,
 * se cae la red o se recarga la página, no se pierde. La `clave` evita que un doble clic o un reintento cree dos solicitudes.
 */
export default function NuevaSolicitud() {
  const { usuario } = useAuth()
  const idUsuario = usuario?.id_usuario ?? 0
  const base = useBaseAyuda()
  const nav = useNavigate()
  const avisar = useAviso()
  const [params] = useSearchParams()
  const crear = useCrearSolicitud()
  const citas = useCitas()
  const [f, setF] = useState<Borrador>(() => inicial(idUsuario, params))
  const [errores, setErrores] = useState<Record<string, string>>({})

  // Guarda el borrador mientras se escribe (y lo borra si el formulario queda vacío).
  useEffect(() => {
    if (!f.asunto && !f.mensaje && !f.categoria) borrarBorrador(idUsuario)
    else guardarBorrador(idUsuario, f)
  }, [f, idUsuario])

  const esDatos = f.categoria === 'datos'
  const conCita = f.categoria !== '' && CON_CITA.includes(f.categoria)
  const categoria = CATEGORIAS_AYUDA.find((c) => c.valor === f.categoria)
  const opcionesCita = useMemo(
    () => [...(citas.data ?? [])].sort((a, b) => `${b.fecha}${b.hora_inicio}`.localeCompare(`${a.fecha}${a.hora_inicio}`)).slice(0, 30),
    [citas.data],
  )

  const cambiar = (parcial: Partial<Borrador>) => {
    // Si el envío anterior quedó en duda (sin red o error del servidor) y la persona cambió lo escrito, es otra solicitud.
    const clave = crear.isError && esAmbiguo(crear.error) ? nuevaClave() : f.clave
    setF({ ...f, ...parcial, clave })
    setErrores((e) => { const resto = { ...e }; Object.keys(parcial).forEach((k) => { delete resto[k] }); return resto })
    if (crear.isError) crear.reset()
  }

  const validar = (): Record<string, string> => {
    const e: Record<string, string> = {}
    const asunto = limpiarAsunto(f.asunto)
    if (!f.categoria) e.categoria = 'Elige de qué se trata.'
    if (esDatos && !f.tipo_datos) e.tipo_datos = 'Elige si es una consulta o un reclamo.'
    if (asunto.length < MIN_ASUNTO) e.asunto = `Escribe un asunto de al menos ${MIN_ASUNTO} caracteres.`
    if (f.mensaje.trim().length < MIN_MENSAJE) e.mensaje = `Cuéntanos un poco más (al menos ${MIN_MENSAJE} caracteres).`
    return e
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    const e = validar()
    setErrores(e)
    if (Object.keys(e).length > 0) {
      document.querySelector<HTMLElement>(`[name="${Object.keys(e)[0]}"]`)?.focus()
      return
    }
    crear.mutate({
      clave: f.clave,
      categoria: f.categoria as CategoriaAyuda,
      ...(esDatos ? { tipo_datos: f.tipo_datos as TipoDatos } : {}),
      asunto: limpiarAsunto(f.asunto),
      mensaje: f.mensaje.trim(),
      ...(conCita && f.id_cita ? { id_cita: Number(f.id_cita) } : {}),
    }, {
      onSuccess: (d) => {
        borrarBorrador(idUsuario)
        avisar('Recibimos tu solicitud')
        nav(`${base}/${d.id_solicitud}`, { replace: true })
      },
    })
  }

  const delServidor = erroresPorCampo(crear.error)
  const tope = esTope(crear.error)

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Necesito ayuda" sub="Cuéntanos qué pasó. La respuesta la verás aquí y también te llegará por correo."
        volver={{ to: base, texto: 'Mis solicitudes' }} />
      <form className="pc-form pc-ayuda-form" onSubmit={enviar} noValidate>
        <Selector label="¿De qué se trata?" name="categoria" value={f.categoria} error={errores.categoria ?? delServidor.categoria}
          ayuda={categoria?.ayuda} onChange={(e) => cambiar({ categoria: e.target.value as CategoriaAyuda | '', tipo_datos: '' })}>
          <option value="">Elige una opción</option>
          {CATEGORIAS_AYUDA.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
        </Selector>

        {esDatos && (
          <>
            <fieldset className="pc-formas" aria-describedby="ayuda-datos-nota">
              <legend className="pc-formas__leyenda">¿Qué quieres hacer?</legend>
              {TIPOS_DATOS_AYUDA.map((t) => (
                <label key={t.valor} className="pc-forma">
                  <input type="radio" name="tipo_datos" value={t.valor} checked={f.tipo_datos === t.valor} onChange={() => cambiar({ tipo_datos: t.valor })} />
                  <span className="pc-forma__texto">
                    <span className="pc-forma__titulo">{t.texto} · {t.dias} días hábiles</span>
                    <span className="pc-forma__meta">{t.ayuda}</span>
                  </span>
                </label>
              ))}
              {(errores.tipo_datos ?? delServidor.tipo_datos) && <p className="pc-campo__error">{errores.tipo_datos ?? delServidor.tipo_datos}</p>}
            </fieldset>
            <Alerta tipo="info">
              <span id="ayuda-datos-nota">Estos plazos son los de nuestra <Link to="/privacidad">Política de tratamiento de datos</Link>. Te respondemos aquí en la app y te avisamos por correo.</span>
            </Alerta>
          </>
        )}

        {conCita && opcionesCita.length > 0 && (
          <Selector label="¿Con cuál cita?" opcional name="id_cita" value={f.id_cita} onChange={(e) => cambiar({ id_cita: e.target.value })}>
            <option value="">No es sobre una cita en particular</option>
            {opcionesCita.map((c) => (
              <option key={c.id_cita} value={c.id_cita}>{fechaCorta(c.fecha)} · {hora(c.hora_inicio)} · {c.servicio} · {c.mascota}</option>
            ))}
          </Selector>
        )}

        <Campo label="Asunto" name="asunto" value={f.asunto} maxLength={MAX_ASUNTO} contador autoComplete="off"
          error={errores.asunto ?? delServidor.asunto} onChange={(e) => cambiar({ asunto: e.target.value })} />
        <AreaTexto label="Cuéntanos qué pasó" name="mensaje" rows={6} value={f.mensaje} maxLength={MAX_MENSAJE} contador
          ayuda="No escribas contraseñas ni datos de tu tarjeta."
          error={errores.mensaje ?? delServidor.mensaje} onChange={(e) => cambiar({ mensaje: e.target.value })} />

        {tope
          ? <AvisoTope error={crear.error} asunto={limpiarAsunto(f.asunto)} mensaje={f.mensaje} base={base} />
          : <AlertaError error={crear.error} titulo="No se pudo enviar" />}

        <div className="pc-acciones">
          <Boton type="submit" icono={Send} cargando={crear.isPending}>Enviar solicitud</Boton>
        </div>
      </form>
    </div>
  )
}
