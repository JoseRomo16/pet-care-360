import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Pencil, Plus, Tags, TriangleAlert, X } from 'lucide-react'
import { useGuardarPlan, useGuardarServicio, usePlanes, useServicios } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { dinero } from '../../lib/format'
import type { Plan, Servicio } from '../../lib/types'
import {
  Alerta, AlertaError, AreaTexto, Boton, Campo, Chip, ChipEstado, Consulta, Encabezado, Pestanas, Selector, Vacio,
} from '../../components/ui'
import { CeldaFila, Tabla } from '../../components/kit'
import { BotonIcono } from '../../components/tooltip'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { AtajosTeclado } from '../../components/AtajosTeclado'
import { useAtajosTabla } from '../../lib/useAtajosTabla'

/**
 * Panel lateral de edición (sin modal): en escritorio acompaña a la tabla, en móvil aparece encima.
 * Al abrir lleva el foco al título; Escape o «Cerrar» lo cierran y el foco vuelve a quien lo abrió.
 */
export function PanelEdicion({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const id = useId()
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => { if (previo?.isConnected) previo.focus() }
  }, [])
  useEffect(() => { ref.current?.focus() }, [titulo])
  return (
    <section className="pc-tarjeta pc-edicion" aria-labelledby={id}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrar() } }}>
      <div className="pc-edicion__cabeza">
        <h2 className="pc-edicion__titulo" id={id} ref={ref} tabIndex={-1}>{titulo}</h2>
        <BotonIcono etiqueta="Cerrar edición" icono={X} onClick={onCerrar} />
      </div>
      {children}
    </section>
  )
}

/** Botón de editar en la fila: texto corto visible, nombre completo para lectores de pantalla. */
export function EditarFila({ nombre, onClick, tabIndex }: { nombre: string; onClick: () => void; tabIndex?: number }) {
  return (
    <Boton variante="ghost" pequeno icono={Pencil} className="pc-editar" onClick={onClick} tabIndex={tabIndex}>
      <span className="pc-editar__texto">Editar</span><span className="pc-sr"> {nombre}</span>
    </Boton>
  )
}

function FormServicio({ s, onListo }: { s?: Servicio; onListo: () => void }) {
  const guardar = useGuardarServicio(s?.id_servicio)
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    guardar.mutate({
      nombre: d.nombre, categoria: d.categoria, descripcion: d.descripcion,
      duracion_min: Number(d.duracion_min), precio_base: Number(d.precio_base),
      requiere_veterinario: d.requiere_veterinario === 'si',
      ...(s ? { estado: d.estado as Servicio['estado'] } : {}),
    }, { onSuccess: () => { avisar(s ? 'Servicio actualizado' : 'Servicio creado'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Campo label="Nombre" name="nombre" defaultValue={s?.nombre} maxLength={60} error={campos.nombre} />
      <Campo label="Categoría" name="categoria" defaultValue={s?.categoria} maxLength={30} placeholder="Salud, Estética, Bienestar…" error={campos.categoria}
        ayuda="Los servicios de Estética solo los atienden estilistas." />
      <AreaTexto label="Descripción" name="descripcion" opcional defaultValue={s?.descripcion ?? ''} maxLength={1000} />
      <div className="pc-form__fila">
        <Campo label="Duración (min)" name="duracion_min" type="number" min={10} max={600} step={5} defaultValue={s?.duracion_min ?? 60} error={campos.duracion_min} />
        <Campo label="Precio base (COP)" name="precio_base" type="number" min={0} step={1000} defaultValue={s ? Number(s.precio_base) : ''} error={campos.precio_base} />
      </div>
      <div className="pc-form__fila">
        <Selector label="¿Requiere veterinario?" name="requiere_veterinario" defaultValue={s?.requiere_veterinario ? 'si' : 'no'}
          ayuda="Con «No», los servicios de categoría Estética los atiende un estilista y el resto, cualquier profesional.">
          <option value="no">No</option><option value="si">Sí</option>
        </Selector>
        {s && (
          <Selector label="Estado" name="estado" defaultValue={s.estado}>
            <option>Activo</option><option>Inactivo</option>
          </Selector>
        )}
      </div>
      <div className="pc-edicion__acciones">
        <Boton type="submit" cargando={guardar.isPending}>{s ? 'Guardar cambios' : 'Crear servicio'}</Boton>
        <Boton variante="secondary" onClick={onListo}>Cancelar</Boton>
      </div>
    </form>
  )
}

const VIGENCIA_ANUAL = 365

/** ¿La portada muestra este plan anual? Solo si el plan del que es versión sigue activo (la portada parte de los planes por periodo). */
const anualOculto = (a: Plan, planes: Plan[]) =>
  a.periodo === 'Anual' && a.estado === 'Activo' && planes.some((b) => b.id_plan === a.id_plan_base && b.estado !== 'Activo')

function FormPlan({ p, planes, servicios, onListo }: { p?: Plan; planes: Plan[]; servicios: Servicio[]; onListo: () => void }) {
  const guardar = useGuardarPlan(p?.id_plan)
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  const [incluidos, setIncluidos] = useState<Record<number, number>>(
    () => Object.fromEntries((p?.servicios ?? []).map((s) => [s.id_servicio, s.cantidad_incluida])),
  )
  const [estado, setEstado] = useState<Plan['estado']>(p?.estado ?? 'Activo')

  // Al crear se elige el tipo; al editar el tipo y el plan base quedan fijos.
  const [tipo, setTipo] = useState<'Periodo' | 'Anual'>('Periodo')
  const esAnual = p ? p.periodo === 'Anual' : tipo === 'Anual'
  const tieneAnual = (b: Plan) => planes.some((a) => a.periodo === 'Anual' && a.estado === 'Activo' && a.id_plan_base === b.id_plan)
  const elegibles = planes.filter((b) => b.periodo !== 'Anual' && b.estado === 'Activo' && (b.periodos_anuales ?? 0) >= 2 && b.servicios.length > 0)
  const libres = elegibles.filter((b) => !tieneAnual(b))
  const [idBase, setIdBase] = useState('')
  const base = libres.find((b) => String(b.id_plan) === idBase) ?? libres[0]
  const padre = p?.id_plan_base ? planes.find((b) => b.id_plan === p.id_plan_base) : undefined
  const periodos = base?.periodos_anuales ?? 0

  // Avisos del punto «la portada»: nunca se desactiva nada solo.
  const anualesActivos = p && p.periodo !== 'Anual' ? planes.filter((a) => a.periodo === 'Anual' && a.estado === 'Activo' && a.id_plan_base === p.id_plan) : []
  const avisoBaseInactivo = anualesActivos.length > 0 && estado === 'Inactivo'
  const avisoPadreInactivo = !!p && p.periodo === 'Anual' && estado === 'Activo' && !!padre && padre.estado !== 'Activo'

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    const comunes = { nombre: d.nombre, descripcion: d.descripcion, precio: Number(d.precio) }
    const alGuardar = { onSuccess: () => { avisar(p ? 'Plan actualizado' : 'Plan creado'); onListo() } }
    if (!p && esAnual) {
      // El contenido del anual lo calcula la API (el del base × periodos): aquí solo se elige el base.
      if (base) guardar.mutate({ ...comunes, periodo: 'Anual', id_plan_base: base.id_plan }, alGuardar)
      return
    }
    guardar.mutate({
      ...comunes, vigencia_dias: Number(d.vigencia_dias),
      servicios: Object.entries(incluidos).filter(([, n]) => n > 0).map(([id, n]) => ({ id_servicio: Number(id), cantidad_incluida: n })),
      ...(p ? { estado } : {}),
    }, alGuardar)
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      {!p && (
        <Selector label="Tipo de plan" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'Periodo' | 'Anual')}
          ayuda={esAnual ? 'Pago único de 365 días: equivale a comprar varias veces un plan por periodo.' : undefined}>
          <option value="Periodo">Por periodo (30, 90 días…)</option>
          <option value="Anual">Anual (pago único de 365 días)</option>
        </Selector>
      )}
      {p?.periodo === 'Anual' && (
        <p className="pc-texto pc-muted">Versión anual de «{padre?.nombre ?? 'un plan base'}». Dura siempre {VIGENCIA_ANUAL} días.</p>
      )}
      {avisoPadreInactivo && (
        <Alerta tipo="aviso">El plan base «{padre?.nombre}» está inactivo, así que la portada no muestra este anual aunque esté activo. Activa el base o desactiva este plan.</Alerta>
      )}
      <Campo label="Nombre" name="nombre" defaultValue={p?.nombre} maxLength={60} error={campos.nombre} />
      <AreaTexto label="Descripción" name="descripcion" defaultValue={p?.descripcion} maxLength={2000} error={campos.descripcion} />
      <div className="pc-form__fila">
        <Campo label="Precio (COP)" name="precio" type="number" min={0} step={1000} defaultValue={p ? Number(p.precio) : ''} error={campos.precio} />
        {esAnual
          ? <Campo label="Vigencia (días)" name="vigencia_dias" type="number" value={VIGENCIA_ANUAL} readOnly ayuda="Un plan anual siempre dura 365 días." />
          : <Campo label="Vigencia (días)" name="vigencia_dias" type="number" min={1} max={3650} defaultValue={p?.vigencia_dias ?? 30} error={campos.vigencia_dias} />}
      </div>
      {p && (
        <Selector label="Estado" name="estado" value={estado} onChange={(e) => setEstado(e.target.value as Plan['estado'])}>
          <option>Activo</option><option>Inactivo</option>
        </Selector>
      )}
      {avisoBaseInactivo && (
        <Alerta tipo="aviso">
          Si lo guardas como Inactivo, la portada dejará de mostrar {anualesActivos.length === 1 ? 'su plan anual' : 'sus planes anuales'} ({anualesActivos.map((a) => `«${a.nombre}»`).join(', ')}), aunque {anualesActivos.length === 1 ? 'siga activo' : 'sigan activos'}.
          No se desactiva solo: si tampoco quieres ofrecerlo, desactívalo aparte.
        </Alerta>
      )}
      {!p && esAnual ? (
        <fieldset className="pc-incluidos">
          <legend className="pc-campo__label">Plan base</legend>
          {libres.length === 0 ? (
            <Alerta tipo="aviso">
              No hay un plan por periodo al que hacerle versión anual: debe estar activo, incluir servicios, durar 182 días o menos y no tener ya un anual activo.
              {elegibles.length > 0 && ` Ya tienen anual activo: ${elegibles.filter(tieneAnual).map((b) => `«${b.nombre}»`).join(', ')}.`}
            </Alerta>
          ) : (
            <>
              <Selector label="Versión anual de" name="id_plan_base" value={base ? String(base.id_plan) : ''} onChange={(e) => setIdBase(e.target.value)} error={campos.id_plan_base}>
                {libres.map((b) => <option key={b.id_plan} value={b.id_plan}>{b.nombre} ({b.vigencia_dias} días)</option>)}
              </Selector>
              {base && (
                <div className="pc-incluidos__vista" aria-live="polite">
                  <p className="pc-texto"><strong>Incluirá {periodos} veces «{base.nombre}»</strong> (365 ÷ {base.vigencia_dias} días, redondeado hacia abajo):</p>
                  <ul className="pc-catalogo__incluye">
                    {base.servicios.map((s) => (
                      <li key={s.id_servicio}><span className="pc-numerico">{s.cantidad_incluida * periodos}</span> × {s.nombre} <span className="pc-muted">({s.cantidad_incluida} × {periodos})</span></li>
                    ))}
                  </ul>
                  <p className="pc-texto pc-muted">Es una copia: después, editar o desactivar «{base.nombre}» no cambia este plan.</p>
                </div>
              )}
            </>
          )}
        </fieldset>
      ) : (
        <fieldset className="pc-incluidos">
          <legend className="pc-campo__label">{esAnual ? 'Servicios incluidos (en total, por los 365 días)' : 'Servicios incluidos (cantidad por vigencia)'}</legend>
          {servicios.map((s) => (
            <label key={s.id_servicio} className="pc-incluidos__fila">
              <input className="pc-campo__control pc-incluidos__cantidad" type="number" min={0} max={1000} inputMode="numeric"
                value={incluidos[s.id_servicio] ?? 0}
                onChange={(e) => setIncluidos({ ...incluidos, [s.id_servicio]: Math.max(0, Number(e.target.value) || 0) })} />
              <span>{s.nombre}{s.estado === 'Inactivo' ? ' (inactivo)' : ''}</span>
            </label>
          ))}
          {p && p.periodo !== 'Anual' && planes.some((a) => a.periodo === 'Anual' && a.id_plan_base === p.id_plan) && (
            <p className="pc-texto pc-muted">Sus planes anuales ya creados no cambian al editar este plan.</p>
          )}
        </fieldset>
      )}
      <div className="pc-edicion__acciones">
        <Boton type="submit" cargando={guardar.isPending} disabled={!p && esAnual && !base}>{p ? 'Guardar cambios' : 'Crear plan'}</Boton>
        <Boton variante="secondary" onClick={onListo}>Cancelar</Boton>
      </div>
    </form>
  )
}

type Edicion = { tipo: 'plan'; p?: Plan } | { tipo: 'servicio'; s?: Servicio } | null

export default function Catalogo() {
  const [tab, setTab] = useState<'planes' | 'servicios'>('planes')
  const [edicion, setEdicion] = useState<Edicion>(null)
  const planes = usePlanes(true)
  const servicios = useServicios(true)
  const cerrar = () => setEdicion(null)
  // Una tabla visible a la vez: la navegación por teclado sigue a la pestaña activa.
  const nav = useAtajosTabla((tab === 'planes' ? planes.data : servicios.data)?.length ?? 0, tab)

  const tituloEdicion = edicion?.tipo === 'plan'
    ? (edicion.p ? `Editar ${edicion.p.nombre}` : 'Nuevo plan')
    : edicion?.tipo === 'servicio' ? (edicion.s ? `Editar ${edicion.s.nombre}` : 'Nuevo servicio') : ''

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Catálogo" sub="Lo que ven los clientes al contratar y agendar. Lo inactivo deja de ofrecerse."
        acciones={<>
          <AtajosTeclado />
          <Boton icono={Plus} onClick={() => setEdicion(tab === 'planes' ? { tipo: 'plan' } : { tipo: 'servicio' })}>
            {tab === 'planes' ? 'Nuevo plan' : 'Nuevo servicio'}</Boton>
        </>} />
      <div className={`pc-gestion${edicion ? ' pc-gestion--editando' : ''}`}>
        <div className="pc-gestion__principal">
          <Pestanas etiqueta="Catálogo" valor={tab} onCambiar={setTab}
            opciones={[{ valor: 'planes', texto: 'Planes' }, { valor: 'servicios', texto: 'Servicios' }]}>
            {tab === 'planes' ? (
              <Consulta q={planes} esqueleto="tabla" filas={4}>
                {(ps) => ps.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay planes" texto="Crea el primero con «Nuevo plan»." /> : (
                  <Tabla etiqueta="Planes" columnas={[
                    { texto: 'Plan' }, { texto: 'Precio', num: true }, { texto: 'Vigencia', num: true, amplia: true },
                    { texto: 'Incluye', amplia: true }, { texto: 'Estado' }, { texto: 'Acciones', oculta: true },
                  ]}>

                        {ps.map((p, i) => (
                          <tr key={p.id_plan} {...nav.fila(i)} aria-current={edicion?.tipo === 'plan' && edicion.p?.id_plan === p.id_plan ? 'true' : undefined}>
                            <CeldaFila className="pc-catalogo__nombre">
                              {p.nombre}
                              <span className="pc-tabla__secundario pc-solo-estrecho">Por {p.vigencia_dias} días</span>
                              {p.periodo === 'Anual' && (
                                <span className="pc-tabla__secundario">Anual · versión de «{(ps.find((b) => b.id_plan === p.id_plan_base))?.nombre ?? 'plan base'}»</span>
                              )}
                              {anualOculto(p, ps) && (
                                <Chip tono="aviso" icono={TriangleAlert}>No se ve en la portada: su plan base está inactivo</Chip>
                              )}
                            </CeldaFila>
                            <td className="pc-tabla__num">{dinero(p.precio)}</td>
                            <td className="pc-tabla__num pc-col-amplia">{p.vigencia_dias} días</td>
                            <td className="pc-col-amplia">
                              {p.servicios.length > 0 ? (
                                <ul className="pc-catalogo__incluye">
                                  {p.servicios.map((s) => <li key={s.id_servicio}><span className="pc-numerico">{s.cantidad_incluida}</span> × {s.nombre}</li>)}
                                </ul>
                              ) : <span className="pc-muted">Sin servicios incluidos</span>}
                            </td>
                            <td><ChipEstado estado={p.estado} /></td>
                            <td className="pc-tabla__accion"><EditarFila nombre={p.nombre} onClick={() => setEdicion({ tipo: 'plan', p })} {...nav.foco(i)} /></td>
                          </tr>
                        ))}
                  </Tabla>
                )}
              </Consulta>
            ) : (
              <Consulta q={servicios} esqueleto="tabla" filas={4}>
                {(ss) => ss.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay servicios" texto="Crea el primero con «Nuevo servicio»." /> : (
                  <Tabla etiqueta="Servicios" columnas={[
                    { texto: 'Servicio' }, { texto: 'Categoría', amplia: true }, { texto: 'Duración', num: true, amplia: true },
                    { texto: 'Precio base', num: true }, { texto: 'Profesional', amplia: true }, { texto: 'Estado' }, { texto: 'Acciones', oculta: true },
                  ]}>

                        {ss.map((s, i) => (
                          <tr key={s.id_servicio} {...nav.fila(i)} aria-current={edicion?.tipo === 'servicio' && edicion.s?.id_servicio === s.id_servicio ? 'true' : undefined}>
                            <CeldaFila className="pc-catalogo__nombre">
                              {s.nombre}
                              <span className="pc-tabla__secundario pc-solo-estrecho">{s.categoria}, {s.duracion_min} min</span>
                            </CeldaFila>
                            <td className="pc-col-amplia">{s.categoria}</td>
                            <td className="pc-tabla__num pc-col-amplia">{s.duracion_min} min</td>
                            <td className="pc-tabla__num">{dinero(s.precio_base)}</td>
                            <td className="pc-col-amplia">{s.cargo_requerido === 'Médico veterinario' ? 'Veterinario' : (s.cargo_requerido ?? 'Cualquiera')}</td>
                            <td><ChipEstado estado={s.estado} /></td>
                            <td className="pc-tabla__accion"><EditarFila nombre={s.nombre} onClick={() => setEdicion({ tipo: 'servicio', s })} {...nav.foco(i)} /></td>
                          </tr>
                        ))}
                  </Tabla>
                )}
              </Consulta>
            )}
          </Pestanas>
        </div>
        {edicion && (
          <PanelEdicion titulo={tituloEdicion} onCerrar={cerrar}>
            {edicion.tipo === 'plan'
              ? <FormPlan key={edicion.p?.id_plan ?? 'nuevo'} p={edicion.p} planes={planes.data ?? []} servicios={servicios.data ?? []} onListo={cerrar} />
              : <FormServicio key={edicion.s?.id_servicio ?? 'nuevo'} s={edicion.s} onListo={cerrar} />}
          </PanelEdicion>
        )}
      </div>
    </div>
  )
}
