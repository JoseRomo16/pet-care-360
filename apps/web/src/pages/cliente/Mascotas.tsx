import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarDays, CalendarPlus, ChevronRight, Pencil, PawPrint, Plus } from 'lucide-react'
import { useCitas, useDarDeBajaMascota, useHistorialMascota, useGuardarMascota, useMascota, useMascotas, type MascotaEntrada } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { edad, fechaCorta } from '../../lib/format'
import { errorNacimiento } from '../../lib/nacimiento'
import { leerPeso, useConfirmarPeso } from '../../lib/peso'
import type { Mascota } from '../../lib/types'
import { Confirmar } from '../../components/kit'
import {
  AlertaError, AreaTexto, Avatar, Boton, BotonEnlace, Campo, ChipEstado, Consulta, Datos, Encabezado, Seccion, Selector, Vacio,
} from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { proximas } from '../../lib/citas'
import { FilaCitaCliente } from './Citas'
import { CasillaMascota, SIN_AUTORIZACION_MASCOTA } from '../../components/Consentimientos'
import { useConsentimientos, useOtorgarConsentimientos } from '../../lib/consentimientos'
import { LineaTratamientos, TarjetaPeso, TarjetaVacunas } from './Salud'

const ESPECIE: Record<Mascota['especie'], string> = { Canino: 'Perro', Felino: 'Gato', Otro: 'Otra especie' }

export function ListaMascotas() {
  const q = useMascotas()
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mis mascotas" acciones={<BotonEnlace to="/cliente/mascotas/nueva" icono={Plus}>Registrar mascota</BotonEnlace>} />
      <Consulta q={q} esqueleto="tarjetas" filas={3}>
        {(ms) => ms.length === 0 ? (
          <Vacio icono={PawPrint} titulo="Aún no has registrado mascotas"
            texto="Registra a tu perro, gato u otra mascota para agendar citas y ver su historial."
            accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
        ) : (
          <ul className="pc-lista">
            {ms.map((m) => (
              <li key={m.id_mascota}>
                <Link to={`/cliente/mascotas/${m.id_mascota}`} className="pc-fila">
                  <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{m.nombre}</span>
                    <span className="pc-fila__meta">
                      <span>{m.raza ?? ESPECIE[m.especie]}</span>
                      {edad(m.fecha_nacimiento) && <span>{edad(m.fecha_nacimiento)}</span>}
                    </span>
                  </span>
                  <span className="pc-fila__fin">
                    {m.estado !== 'Activa' && <ChipEstado estado={m.estado} />}
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Consulta>
    </div>
  )
}

/** Cabecera del perfil: avatar de la especie junto al nombre, como una ficha de salud. */
function CabeceraMascota({ m }: { m: Mascota }) {
  useEffect(() => { document.title = `${m.nombre} · PetCare 360°` }, [m.nombre])
  const sobre = [ESPECIE[m.especie], m.raza, edad(m.fecha_nacimiento)].filter(Boolean).join(', ')
  return (
    <header className="pc-encabezado">
      <Link className="pc-volver" to="/cliente/mascotas"><ArrowLeft size={18} aria-hidden="true" />Mis mascotas</Link>
      <div className="pc-perfil-mascota">
        <Avatar tamano="lg"><IconoEspecie especie={m.especie} size={28} /></Avatar>
        <div className="pc-perfil-mascota__texto">
          <h1 className="pc-encabezado__titulo">{m.nombre}</h1>
          <p className="pc-encabezado__sub">{sobre}</p>
        </div>
        {m.estado !== 'Activa' && <ChipEstado estado={m.estado} />}
      </div>
    </header>
  )
}

export function DetalleMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  const citas = useCitas({ id_mascota: id })
  const historial = useHistorialMascota(id)
  const [bajaAbierta, setBajaAbierta] = useState(false)
  const baja = useDarDeBajaMascota()
  const navegar = useNavigate()
  const avisar = useAviso()

  return (
    <div className="pc-pantalla">
      <Consulta q={q} esqueleto="detalle" filas={5} tituloError="Mascota" volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>
        {(m) => (
          <>
            <CabeceraMascota m={m} />
            <div className="pc-acciones">
              {m.estado === 'Activa' && (
                <BotonEnlace to={`/cliente/agendar?mascota=${id}`} icono={CalendarPlus}>Programar cita</BotonEnlace>
              )}
              <BotonEnlace to={`/cliente/mascotas/${id}/editar`} variante="secondary" icono={Pencil}>Editar</BotonEnlace>
            </div>

            <div className="pc-mascota-cuerpo">
              <div className="pc-mascota-cuerpo__proximas">
                <Seccion titulo="Próximas visitas">
                  <Consulta q={citas} filas={1}>
                    {(cs) => {
                      const prox = proximas(cs)
                      return prox.length > 0
                        ? <ul className="pc-lista">{prox.map((c) => <FilaCitaCliente key={c.id_cita} cita={c} conMascota={false} />)}</ul>
                        : <Vacio icono={CalendarDays} nivel="h3" titulo={`${m.nombre} no tiene visitas próximas`} />
                    }}
                  </Consulta>
                </Seccion>
              </div>

              <div className="pc-mascota-cuerpo__ficha">
                <Seccion titulo="Ficha">
                  <div className="pc-tarjeta pc-datos-en-linea">
                    <Datos items={[
                      { etiqueta: 'Sexo', valor: m.sexo === 'M' ? 'Macho' : 'Hembra' },
                      { etiqueta: 'Nacimiento', valor: m.fecha_nacimiento ? fechaCorta(m.fecha_nacimiento) : 'Sin registrar' },
                      { etiqueta: 'Peso', valor: m.peso_kg ? `${Number(m.peso_kg).toLocaleString('es-CO')} kg` : 'Sin registrar' },
                      { etiqueta: 'Color', valor: m.color ?? 'Sin registrar' },
                      { etiqueta: 'Esterilizado', valor: m.esterilizado ? 'Sí' : 'No' },
                      { etiqueta: 'Estado', valor: <ChipEstado estado={m.estado} /> },
                    ]} />
                    <div className="pc-ficha-condiciones">
                      <span className="pc-ficha-condiciones__etiqueta">Condiciones médicas</span>
                      <p className="pc-texto">{m.condiciones_medicas ?? 'Ninguna registrada'}</p>
                    </div>
                  </div>
                  {m.estado === 'Activa' && (
                    <Boton variante="peligro" className="pc-alinear-inicio" onClick={() => setBajaAbierta(true)}>
                      Dar de baja a {m.nombre}
                    </Boton>
                  )}
                </Seccion>
              </div>

              <div className="pc-mascota-cuerpo__historial">
                <Consulta q={historial} filas={3}>
                  {(h) => (
                    <div className="pc-salud-secciones">
                      <div className="pc-salud-par">
                        <Seccion titulo="Vacunas"><TarjetaVacunas vacunas={h.vacunas} nombre={m.nombre} /></Seccion>
                        <Seccion titulo="Peso"><TarjetaPeso pesos={h.pesos} nombre={m.nombre} respaldo={m.peso_kg} /></Seccion>
                      </div>
                      <Seccion titulo="Tratamientos y servicios">
                        <LineaTratamientos tratamientos={h.tratamientos} nombre={m.nombre} enlace={(idCita) => `/cliente/citas/${idCita}`} />
                      </Seccion>
                    </div>
                  )}
                </Consulta>
              </div>
            </div>

            <Confirmar abierto={bajaAbierta} onCerrar={() => setBajaAbierta(false)} titulo={`¿Dar de baja a ${m.nombre}?`}
              texto="Ya no aparecerá para agendar citas. Su historial se conserva."
              etiquetaConfirmar="Dar de baja" etiquetaCancelar="Conservar" cargando={baja.isPending} error={baja.error}
              onConfirmar={() => baja.mutate(id, {
                onSuccess: () => { avisar(`${m.nombre} fue dado de baja`); navegar('/cliente/mascotas') },
              })} />
          </>
        )}
      </Consulta>
    </div>
  )
}

function FormMascota({ inicial, id }: { inicial?: Mascota; id?: number }) {
  const guardar = useGuardarMascota(id)
  const navegar = useNavigate()
  const avisar = useAviso()
  const consentimientos = useConsentimientos(!id)
  const otorgar = useOtorgarConsentimientos()
  const [autoriza, setAutoriza] = useState(false)
  const [sinAutorizar, setSinAutorizar] = useState<string>()
  // La autorización de datos de salud se pide al registrar la primera mascota (no en el registro de la cuenta).
  const pideAutorizacion = !id && !consentimientos.data?.consentimientos.find((c) => c.tipo === 'datos_mascota')?.vigente
  const campos = erroresPorCampo(guardar.error)
  const [errores, setErrores] = useState<{ peso_kg?: string; fecha_nacimiento?: string }>({})
  const confirmarPeso = useConfirmarPeso()

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // e.currentTarget vale null tras un await: se guarda el formulario antes de otorgar la autorización.
    const formulario = e.currentTarget
    const d = datosDeFormulario(formulario)
    // Lo que no cambió no se valida ni se envía: un registro antiguo fuera de rango no impide editar el resto.
    const nacimiento = d.fecha_nacimiento === inicial?.fecha_nacimiento ? undefined : d.fecha_nacimiento
    const mismoPeso = !!inicial?.peso_kg && !!d.peso_kg && Number(d.peso_kg.replace(',', '.')) === Number(inicial.peso_kg)
    const peso = mismoPeso ? {} : leerPeso(d.peso_kg)
    const nuevos = {
      fecha_nacimiento: errorNacimiento(nacimiento),
      peso_kg: peso.error ?? (peso.valor !== undefined ? confirmarPeso(peso.valor, d.especie) : undefined),
    }
    setErrores(nuevos)
    const conError = nuevos.fecha_nacimiento ? 'fecha_nacimiento' : nuevos.peso_kg ? 'peso_kg' : undefined
    if (conError) {
      formulario.querySelector<HTMLInputElement>(`[name="${conError}"]`)?.focus()
      return
    }
    if (pideAutorizacion) {
      if (!autoriza) {
        setSinAutorizar(SIN_AUTORIZACION_MASCOTA)
        // El foco va a la casilla: el lector de pantalla lee su etiqueta y el error enlazado (aria-describedby).
        requestAnimationFrame(() => formulario.querySelector<HTMLElement>('input[name="autoriza_datos_mascota"]')?.focus())
        return
      }
      setSinAutorizar(undefined)
      try { await otorgar.mutateAsync({ tipos: ['datos_mascota'], origen: 'mascota' }) } catch { return }
    }
    const body: MascotaEntrada = {
      nombre: d.nombre, especie: d.especie as Mascota['especie'], sexo: d.sexo as Mascota['sexo'],
      raza: d.raza, color: d.color, fecha_nacimiento: nacimiento, condiciones_medicas: d.condiciones_medicas,
      peso_kg: peso.valor,
      esterilizado: d.esterilizado === 'si',
    }
    // En edición se envían solo los campos con valor (PATCH parcial).
    Object.keys(body).forEach((k) => body[k as keyof MascotaEntrada] === undefined && delete body[k as keyof MascotaEntrada])
    guardar.mutate(body, {
      onSuccess: (m) => { avisar(id ? 'Cambios guardados' : `${m.nombre} quedó registrado`); navegar(`/cliente/mascotas/${m.id_mascota}`, { replace: true }) },
    })
  }

  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={otorgar.error ?? guardar.error} titulo="No se pudo guardar" />
      <Campo label="Nombre" name="nombre" defaultValue={inicial?.nombre} maxLength={40} error={campos.nombre} />
      <Selector label="Especie" name="especie" defaultValue={inicial?.especie ?? 'Canino'}>
        <option value="Canino">Perro</option><option value="Felino">Gato</option><option value="Otro">Otra</option>
      </Selector>
      <Selector label="Sexo" name="sexo" defaultValue={inicial?.sexo ?? 'H'}>
        <option value="H">Hembra</option><option value="M">Macho</option>
      </Selector>
      <Campo label="Raza" name="raza" opcional defaultValue={inicial?.raza ?? ''} maxLength={40} />
      <Campo label="Color" name="color" opcional defaultValue={inicial?.color ?? ''} maxLength={30} />
      <Campo label="Fecha de nacimiento" name="fecha_nacimiento" type="date" opcional defaultValue={inicial?.fecha_nacimiento ?? ''} error={errores.fecha_nacimiento ?? campos.fecha_nacimiento}
        onInput={() => errores.fecha_nacimiento && setErrores((x) => ({ ...x, fecha_nacimiento: undefined }))} />
      <Campo label="Peso (kg)" name="peso_kg" inputMode="decimal" opcional defaultValue={inicial?.peso_kg ? String(Number(inicial.peso_kg)) : ''}
        pattern="[0-9]+([.,][0-9]{1,2})?" ayuda="Ej.: 12,5" error={errores.peso_kg ?? campos.peso_kg}
        onInput={() => errores.peso_kg && setErrores((x) => ({ ...x, peso_kg: undefined }))} />
      <Selector label="¿Está esterilizado?" name="esterilizado" defaultValue={inicial?.esterilizado ? 'si' : 'no'}>
        <option value="no">No</option><option value="si">Sí</option>
      </Selector>
      <AreaTexto label="Condiciones médicas" name="condiciones_medicas" opcional maxLength={1000}
        ayuda="Alergias, enfermedades o cuidados especiales que deba conocer el profesional." defaultValue={inicial?.condiciones_medicas ?? ''} />
      {pideAutorizacion && <CasillaMascota marcado={autoriza} onCambio={setAutoriza} error={sinAutorizar} />}
      <div className="pc-barra-accion">
        <Boton type="submit" bloque cargando={guardar.isPending || otorgar.isPending}>{id ? 'Guardar cambios' : 'Registrar mascota'}</Boton>
      </div>
    </form>
  )
}

export function NuevaMascota() {
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Registrar mascota" volver={{ to: '/cliente/mascotas', texto: 'Mis mascotas' }} />
      <FormMascota />
    </div>
  )
}

export function EditarMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Editar mascota" volver={{ to: `/cliente/mascotas/${id}`, texto: 'Volver' }} />
      <Consulta q={q} volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>{(m) => <FormMascota inicial={m} id={id} />}</Consulta>
    </div>
  )
}
