import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, CalendarDays, CalendarPlus, ChevronDown, Pencil, Pill, Plus, ShieldPlus, Syringe } from 'lucide-react'
import { useCitas, useDarDeBajaMascota, useHistorialMascota, useMascota } from '../../lib/queries'
import { edad, fechaCorta, hoyISO, NOMBRE_ESPECIE, pesoKg } from '../../lib/format'
import { proximas } from '../../lib/citas'
import { fechaConPrecision, textoAlergias, textoOrigen, useRetirarRegistro, useSalud, type TipoRegistro } from '../../lib/salud'
import type { HistorialMascota, Mascota, MedicamentoMascota, SaludMascota } from '../../lib/types'
import { Confirmar } from '../../components/kit'
import { Avatar, Boton, BotonEnlace, ChipEstado, Consulta, Datos, Pestanas, Seccion, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'
import { SeccionFormulas } from '../../components/Formulas'
import { FilaCitaCliente } from './Citas'
import { DialogoSalud, type EdicionSalud } from './FormulariosSalud'
import { LineaHistorial, TarjetaPeso, TarjetaVacunas } from './Salud'

// Ficha de la mascota: encabezado con lo esencial y cuatro pestañas enlazables (?pestana=vacunas).

const PESTANAS = [
  { valor: 'resumen', texto: 'Resumen' }, { valor: 'vacunas', texto: 'Vacunas' },
  { valor: 'medicamentos', texto: 'Medicamentos' }, { valor: 'historial', texto: 'Historial' },
] as const
type Pestana = (typeof PESTANAS)[number]['valor']

interface ARetirar { tipo: TipoRegistro; id: number; nombre: string }
/** Lo que comparten las pestañas: los datos y cómo abrir los diálogos. */
interface PropsPestana {
  m: Mascota; h: HistorialMascota; s: SaludMascota
  editar: (e: EdicionSalud) => void; retirar: (r: ARetirar) => void
}

/** Nombre, edad, último peso y alergias: lo que se busca primero, en cualquier pestaña. */
function CabeceraMascota({ m, salud }: { m: Mascota; salud?: SaludMascota }) {
  useEffect(() => { document.title = `${m.nombre} · PetCare 360°` }, [m.nombre])
  const sobre = [NOMBRE_ESPECIE[m.especie], m.raza, edad(m.fecha_nacimiento)].filter(Boolean).join(', ')
  const alergias = salud?.condiciones.filter((c) => c.tipo === 'alergia').map((c) => c.descripcion).join(', ')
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
      <dl className="pc-perfil-mascota__datos">
        <div><dt>Último peso</dt><dd className="pc-numerico">{m.peso_kg ? pesoKg(Number(m.peso_kg)) : 'Sin registrar'}</dd></div>
        {salud && <div><dt>Alergias</dt><dd>{textoAlergias(alergias ?? '', m.condiciones_medicas)}</dd></div>}
      </dl>
    </header>
  )
}

function AccionesRegistro({ nombre, onEditar, onRetirar }: { nombre: string; onEditar: () => void; onRetirar: () => void }) {
  return (
    <span className="pc-registro__acciones">
      <Boton variante="ghost" pequeno onClick={onEditar}>Corregir<span className="pc-sr"> {nombre}</span></Boton>
      <Boton variante="ghost" pequeno onClick={onRetirar}>Retirar<span className="pc-sr"> {nombre}</span></Boton>
    </span>
  )
}

/** Fila de un medicamento o una condición, con su origen siempre a la vista. */
function FilaRegistro({ titulo, detalle, origen, acciones }: { titulo: string; detalle?: ReactNode; origen: string; acciones?: ReactNode }) {
  return (
    <li className="pc-registro">
      <span className="pc-registro__titulo">{titulo}</span>
      {detalle}
      <span className="pc-origen">{origen}</span>
      {acciones}
    </li>
  )
}

function FilaMedicamento({ med, acciones }: { med: MedicamentoMascota; acciones?: ReactNode }) {
  const como = [med.dosis, med.frecuencia].filter(Boolean).join(', ')
  const cuando = [med.desde && `Desde el ${fechaCorta(med.desde)}`, med.hasta ? `${med.desde ? 'hasta' : 'Hasta'} el ${fechaCorta(med.hasta)}` : med.desde ? null : 'Aún lo toma']
    .filter(Boolean).join(' ')
  return (
    <FilaRegistro titulo={med.nombre} acciones={acciones}
      origen={`${textoOrigen({ ...med, profesional: med.registrada_por }, true)}${med.indicado_por ? `. Lo indicó ${med.indicado_por}` : ''}`}
      detalle={(
        <>
          {med.formula && med.etapas?.length
            ? med.etapas.map((e, i) => <span key={i} className="pc-registro__detalle">{e.dosis} · {e.frecuencia} · {e.duracion}</span>)
            : como && <span className="pc-registro__detalle">{como}</span>}
          {med.formula && <span className="pc-registro__detalle pc-numerico">Según la fórmula {med.formula.consecutivo}</span>}
          {med.para_que && <span className="pc-registro__detalle">Para: {med.para_que}</span>}
          <span className="pc-registro__detalle pc-numerico">{cuando}</span>
        </>
      )} />
  )
}

/** Invitación a contar lo que la mascota ya tiene: al registrarla (se puede omitir) y mientras la ficha no tenga nada. */
function InvitacionDatos({ nombre, editar, onOmitir, conDatos }: {
  nombre: string; editar: (e: EdicionSalud) => void; onOmitir?: () => void; conDatos: boolean
}) {
  return (
    <section className="pc-tarjeta pc-invitacion" aria-labelledby="invitacion-titulo">
      <h2 id="invitacion-titulo" className="pc-invitacion__titulo">¿{nombre} ya tiene vacunas o toma algo?</h2>
      <p className="pc-texto">Agrégalo para que el veterinario lo sepa antes de llegar. No hace falta tener todo: lo que recuerdes sirve.</p>
      <div className="pc-invitacion__botones">
        <Boton variante="secondary" icono={Syringe} onClick={() => editar({ tipo: 'vacunas' })}>Agregar vacuna anterior</Boton>
        <Boton variante="secondary" icono={Pill} onClick={() => editar({ tipo: 'medicamentos' })}>Agregar medicamento que ya toma</Boton>
        <Boton variante="secondary" icono={ShieldPlus} onClick={() => editar({ tipo: 'condiciones' })}>Agregar alergia o enfermedad</Boton>
      </div>
      {onOmitir && <Boton variante="ghost" className="pc-alinear-inicio" onClick={onOmitir}>{conDatos ? 'Listo' : 'Omitir por ahora'}</Boton>}
    </section>
  )
}

/** Enlace a otra pestaña de la ficha. El foco pasa a la pestaña: el enlace pulsado desaparece con su panel. */
function EnlacePestana({ a, children }: { a: Pestana; children: ReactNode }) {
  const { state } = useLocation()
  return (
    <Link className="pc-enlace-seccion" to={`?pestana=${a}`} replace state={state}
      onClick={() => requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus())}>
      {children}
    </Link>
  )
}

/** Lo próximo (vacunas y visitas), lo que toma, alergias y enfermedades, peso y ficha. «Dar de baja», al final. */
function Resumen({ m, h, s, editar, retirar, onBaja }: PropsPestana & { onBaja: () => void }) {
  const citas = useCitas({ id_mascota: m.id_mascota })
  const activa = m.estado === 'Activa'
  const actuales = s.medicamentos.filter((x) => x.actual)
  const vacuna = [...h.vacunas, ...h.vacunas_sin_fecha].filter((v) => v.proxima).sort((a, b) => a.proxima!.localeCompare(b.proxima!))[0]
  const control = h.tratamientos.filter((t) => t.proximo_control && t.proximo_control >= hoyISO() && !/vacun/i.test(`${t.tipo_tratamiento} ${t.servicio}`))
    .sort((a, b) => a.proximo_control!.localeCompare(b.proximo_control!))[0]
  return (
    <>
    <div className="pc-mascota-cuerpo">
      <div className="pc-mascota-cuerpo__proximas">
        <Seccion titulo="Próxima vacuna o control" accion={<EnlacePestana a="vacunas">Ver vacunas</EnlacePestana>}>
          <div className="pc-tarjeta">
            {!vacuna && !control ? <p className="pc-texto pc-muted">No hay refuerzos ni controles programados.</p> : (
              <Datos items={[
                ...(vacuna ? [{ etiqueta: vacuna.nombre, valor: `${vacuna.proxima! < hoyISO() ? 'Venció el' : 'Refuerzo el'} ${fechaCorta(vacuna.proxima!)}` }] : []),
                ...(control ? [{ etiqueta: `Control: ${control.tipo_tratamiento}`, valor: fechaCorta(control.proximo_control!) }] : []),
              ]} />
            )}
          </div>
        </Seccion>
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
        <Seccion titulo="Qué toma ahora" accion={<EnlacePestana a="medicamentos">Ver medicamentos</EnlacePestana>}>
          <div className="pc-tarjeta">
            {actuales.length === 0 ? <p className="pc-texto pc-muted">No hay medicamentos registrados.</p>
              : <ul className="pc-registros">{actuales.map((x) => <FilaMedicamento key={x.id_medicamento} med={x} />)}</ul>}
          </div>
        </Seccion>
        <Seccion titulo="Alergias y enfermedades">
          <div className="pc-tarjeta">
            {s.condiciones.length === 0 && !m.condiciones_medicas && <p className="pc-texto pc-muted">Ninguna registrada.</p>}
            {s.condiciones.length > 0 && (
              <ul className="pc-registros">
                {s.condiciones.map((c) => (
                  <FilaRegistro key={c.id_condicion} titulo={`${c.tipo === 'alergia' ? 'Alergia' : 'Enfermedad'}: ${c.descripcion}`}
                    origen={textoOrigen({ ...c, profesional: c.registrada_por }, true)}
                    acciones={c.puede_editar && (
                      <AccionesRegistro nombre={c.descripcion} onEditar={() => editar({ tipo: 'condiciones', registro: c })}
                        onRetirar={() => retirar({ tipo: 'condiciones', id: c.id_condicion, nombre: c.descripcion })} />
                    )} />
                ))}
              </ul>
            )}
            {m.condiciones_medicas && (
              <div className={s.condiciones.length ? 'pc-ficha-condiciones' : undefined}>
                <span className="pc-ficha-condiciones__etiqueta">Lo que escribiste en la ficha</span>
                <p className="pc-texto">{m.condiciones_medicas}</p>
              </div>
            )}
            {activa && <Boton variante="secondary" icono={Plus} className="pc-alinear-inicio" onClick={() => editar({ tipo: 'condiciones' })}>Agregar alergia o enfermedad</Boton>}
          </div>
        </Seccion>
      </div>

      <div className="pc-mascota-cuerpo__ficha">
        <Seccion titulo="Peso"><TarjetaPeso pesos={h.pesos} nombre={m.nombre} respaldo={m.peso_kg} /></Seccion>
        <Seccion titulo="Ficha">
          <div className="pc-tarjeta pc-datos-en-linea">
            <Datos items={[
              { etiqueta: 'Sexo', valor: m.sexo === 'M' ? 'Macho' : 'Hembra' },
              { etiqueta: 'Nacimiento', valor: m.fecha_nacimiento ? fechaCorta(m.fecha_nacimiento) : 'Sin registrar' },
              { etiqueta: 'Color', valor: m.color ?? 'Sin registrar' },
              { etiqueta: 'Esterilizado', valor: m.esterilizado ? 'Sí' : 'No' },
              { etiqueta: 'Estado', valor: <ChipEstado estado={m.estado} /> },
            ]} />
          </div>
        </Seccion>
      </div>
    </div>
    {/* Fuera de la rejilla: en escritorio también queda debajo de toda la información. */}
    {activa && (
      <Plegable titulo="Más opciones">
        <Boton variante="peligro" className="pc-alinear-inicio" onClick={onBaja}>Dar de baja a {m.nombre}</Boton>
      </Plegable>
    )}
    </>
  )
}

/** Contenido secundario, cerrado al entrar (<details> nativo: teclado y lector de pantalla sin código). */
function Plegable({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="pc-plegable">
      <summary><span>{titulo}</span><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="pc-plegable__cuerpo">{children}</div>
    </details>
  )
}

function Vacunas({ m, h, s, editar, retirar }: PropsPestana) {
  const enLista = new Set([...h.vacunas, ...h.vacunas_sin_fecha].map((v) => v.id_vacuna))
  // Lo informado que ya no cuenta (hay una aplicación más reciente) sigue a la vista para poder corregirlo.
  const anteriores = s.vacunas.filter((v) => !enLista.has(v.id_vacuna))
  const acciones = (id: number) => {
    const registro = s.vacunas.find((v) => v.id_vacuna === id)
    return registro?.puede_editar && (
      <AccionesRegistro nombre={registro.nombre} onEditar={() => editar({ tipo: 'vacunas', registro })}
        onRetirar={() => retirar({ tipo: 'vacunas', id, nombre: registro.nombre })} />
    )
  }
  return (
    <>
      {m.estado === 'Activa' && <Boton icono={Plus} className="pc-alinear-inicio" onClick={() => editar({ tipo: 'vacunas' })}>Agregar vacuna anterior</Boton>}
      <TarjetaVacunas vacunas={h.vacunas} sinFecha={h.vacunas_sin_fecha} nombre={m.nombre} acciones={acciones} />
      {anteriores.length > 0 && (
        <Plegable titulo={`Aplicaciones anteriores (${anteriores.length})`}>
          <ul className="pc-registros">
            {anteriores.map((v) => (
              <FilaVacunaAnterior key={v.id_vacuna} v={v} acciones={acciones(v.id_vacuna)} />
            ))}
          </ul>
        </Plegable>
      )}
    </>
  )
}

function FilaVacunaAnterior({ v, acciones }: { v: SaludMascota['vacunas'][number]; acciones: ReactNode }) {
  return (
    <FilaRegistro titulo={v.nombre} origen={textoOrigen({ ...v, profesional: v.registrada_por }, true)} acciones={acciones}
      detalle={<span className="pc-registro__detalle pc-numerico">{v.fecha ? `Aplicada: ${fechaConPrecision(v.fecha, v.fecha_precision)}` : 'No se sabe cuándo se aplicó'}</span>} />
  )
}

function Historial({ m, h, s }: PropsPestana) {
  return (
    <>
      <SeccionFormulas idMascota={m.id_mascota} titulo="Fórmulas" />
      {s.examenes.length > 0 && (
        <Seccion titulo="Exámenes solicitados">
          <div className="pc-tarjeta">
            <ul className="pc-registros">
              {s.examenes.map((x) => (
                <FilaRegistro key={x.id_examen} titulo={x.nombre} origen={`Pedido el ${fechaCorta(x.creado_en)}. Pendiente`}
                  detalle={x.nota && <span className="pc-registro__detalle">{x.nota}</span>} />
              ))}
            </ul>
          </div>
        </Seccion>
      )}
      <LineaHistorial tratamientos={h.tratamientos} informadas={s.vacunas} nombre={m.nombre} enlace={(idCita) => `/cliente/citas/${idCita}`} />
    </>
  )
}

function Medicamentos({ m, s, editar, retirar }: PropsPestana) {
  const actuales = s.medicamentos.filter((x) => x.actual)
  const terminados = s.medicamentos.filter((x) => !x.actual)
  const lista = (ms: MedicamentoMascota[]) => (
    <ul className="pc-registros">
      {ms.map((x) => (
        <FilaMedicamento key={x.id_medicamento} med={x} acciones={x.puede_editar && (
          <AccionesRegistro nombre={x.nombre} onEditar={() => editar({ tipo: 'medicamentos', registro: x })}
            onRetirar={() => retirar({ tipo: 'medicamentos', id: x.id_medicamento, nombre: x.nombre })} />
        )} />
      ))}
    </ul>
  )
  return (
    <>
      {m.estado === 'Activa' && <Boton icono={Plus} className="pc-alinear-inicio" onClick={() => editar({ tipo: 'medicamentos' })}>Agregar medicamento que ya toma</Boton>}
      <Seccion titulo="Actuales">
        <div className="pc-tarjeta">
          {actuales.length > 0 ? lista(actuales) : (
            <Vacio icono={Pill} nivel="h3" titulo="Sin medicamentos actuales" texto={`Si ${m.nombre} toma algo, agrégalo para que el veterinario lo sepa antes de llegar.`} />
          )}
        </div>
      </Seccion>
      {terminados.length > 0 && <Plegable titulo={`Terminados (${terminados.length})`}>{lista(terminados)}</Plegable>}
      <p className="pc-nota">Esta lista guarda lo que se anotó, tal como se escribió. La app no calcula dosis: ante una duda, pregúntale a tu veterinario. Lo que se usó en cada visita está en «Historial».</p>
    </>
  )
}

export function DetalleMascota() {
  const id = Number(useParams().id)
  const q = useMascota(id)
  const historial = useHistorialMascota(id)
  const salud = useSalud(id)
  const [params, setParams] = useSearchParams()
  const estado = useLocation().state as { recienRegistrada?: boolean; omitida?: boolean } | null
  const [edicion, setEdicion] = useState<EdicionSalud | null>(null)
  const [aRetirar, setARetirar] = useState<ARetirar | null>(null)
  const [bajaAbierta, setBajaAbierta] = useState(false)
  const baja = useDarDeBajaMascota()
  const quitar = useRetirarRegistro(id)
  const navegar = useNavigate()
  const avisar = useAviso()
  const pestana = PESTANAS.find((p) => p.valor === params.get('pestana'))?.valor ?? 'resumen'
  const irA = (p: Pestana) => setParams(p === 'resumen' ? {} : { pestana: p }, { replace: true, state: estado })
  const cerrarRetiro = () => { setARetirar(null); quitar.reset() }
  // Una sola espera para las cuatro pestañas: historial y datos informados van juntos.
  const juntas = {
    data: historial.data && salud.data ? { h: historial.data, s: salud.data } : undefined,
    isPending: historial.isPending || salud.isPending,
    error: historial.error ?? salud.error,
    refetch: () => Promise.all([historial.refetch(), salud.refetch()]),
  }

  return (
    <div className="pc-pantalla">
      <Consulta q={q} esqueleto="detalle" filas={5} tituloError="Mascota" volver={{ to: '/cliente/mascotas', texto: 'Volver a mis mascotas' }}>
        {(m) => (
          <>
            <CabeceraMascota m={m} salud={salud.data} />
            <div className="pc-acciones">
              {m.estado === 'Activa' && (
                <BotonEnlace to={`/cliente/agendar?mascota=${id}`} icono={CalendarPlus}>Programar cita</BotonEnlace>
              )}
              <BotonEnlace to={`/cliente/mascotas/${id}/editar`} variante="secondary" icono={Pencil}>Editar</BotonEnlace>
            </div>

            <div className="pc-ficha-pestanas">
              <Pestanas etiqueta={`Ficha de ${m.nombre}`} opciones={[...PESTANAS]} valor={pestana} onCambiar={irA}>
                <Consulta q={juntas} filas={3}>
                  {({ h, s }) => {
                    const comun: PropsPestana = { m, h, s, editar: setEdicion, retirar: setARetirar }
                    const conDatos = s.vacunas.length + s.medicamentos.length + s.condiciones.length > 0
                    const invitar = m.estado === 'Activa' && !estado?.omitida
                      && (estado?.recienRegistrada || (!conDatos && h.tratamientos.length === 0 && !m.condiciones_medicas))
                    return (
                      <>
                        {pestana === 'resumen' && (
                          <>
                            {invitar && (
                              <InvitacionDatos nombre={m.nombre} editar={setEdicion} conDatos={conDatos}
                                onOmitir={estado?.recienRegistrada ? () => navegar('.', { replace: true, state: { omitida: true } }) : undefined} />
                            )}
                            <Resumen {...comun} onBaja={() => setBajaAbierta(true)} />
                          </>
                        )}
                        {pestana === 'vacunas' && <Vacunas {...comun} />}
                        {pestana === 'medicamentos' && <Medicamentos {...comun} />}
                        {pestana === 'historial' && <Historial {...comun} />}
                      </>
                    )
                  }}
                </Consulta>
              </Pestanas>
            </div>

            <DialogoSalud edicion={edicion} idMascota={id} nombre={m.nombre} especie={m.especie} onCerrar={() => setEdicion(null)} />
            <Confirmar abierto={!!aRetirar} onCerrar={cerrarRetiro} titulo={`¿Retirar ${aRetirar?.nombre ?? ''}?`}
              texto={`Dejará de aparecer en la ficha de ${m.nombre} y el veterinario no lo verá.`}
              etiquetaConfirmar="Retirar" etiquetaCancelar="Conservar" cargando={quitar.isPending} error={quitar.error}
              onConfirmar={() => aRetirar && quitar.mutate(aRetirar, { onSuccess: () => { avisar('Dato retirado'); cerrarRetiro() } })} />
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
