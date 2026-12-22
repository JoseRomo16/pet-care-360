import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Pencil, Plus, Tags, X } from 'lucide-react'
import { useGuardarPlan, useGuardarServicio, usePlanes, useServicios } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { dinero } from '../../lib/format'
import type { Plan, Servicio } from '../../lib/types'
import {
  AlertaError, AreaTexto, Boton, Campo, ChipEstado, Consulta, Encabezado, Pestanas, Selector, Vacio,
} from '../../components/ui'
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
        <button type="button" className="pc-icon-btn" onClick={onCerrar} aria-label="Cerrar edición">
          <X size={20} aria-hidden="true" />
        </button>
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
        <Selector label="¿Requiere veterinario?" name="requiere_veterinario" defaultValue={s?.requiere_veterinario ? 'si' : 'no'}>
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

function FormPlan({ p, servicios, onListo }: { p?: Plan; servicios: Servicio[]; onListo: () => void }) {
  const guardar = useGuardarPlan(p?.id_plan)
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  const [incluidos, setIncluidos] = useState<Record<number, number>>(
    () => Object.fromEntries((p?.servicios ?? []).map((s) => [s.id_servicio, s.cantidad_incluida])),
  )
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    guardar.mutate({
      nombre: d.nombre, descripcion: d.descripcion, precio: Number(d.precio), vigencia_dias: Number(d.vigencia_dias),
      servicios: Object.entries(incluidos).filter(([, n]) => n > 0).map(([id, n]) => ({ id_servicio: Number(id), cantidad_incluida: n })),
      ...(p ? { estado: d.estado as Plan['estado'] } : {}),
    }, { onSuccess: () => { avisar(p ? 'Plan actualizado' : 'Plan creado'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Campo label="Nombre" name="nombre" defaultValue={p?.nombre} maxLength={60} error={campos.nombre} />
      <AreaTexto label="Descripción" name="descripcion" defaultValue={p?.descripcion} maxLength={2000} error={campos.descripcion} />
      <div className="pc-form__fila">
        <Campo label="Precio (COP)" name="precio" type="number" min={0} step={1000} defaultValue={p ? Number(p.precio) : ''} error={campos.precio} />
        <Campo label="Vigencia (días)" name="vigencia_dias" type="number" min={1} max={3650} defaultValue={p?.vigencia_dias ?? 30} error={campos.vigencia_dias} />
      </div>
      {p && (
        <Selector label="Estado" name="estado" defaultValue={p.estado}><option>Activo</option><option>Inactivo</option></Selector>
      )}
      <fieldset className="pc-incluidos">
        <legend className="pc-campo__label">Servicios incluidos (cantidad por vigencia)</legend>
        {servicios.map((s) => (
          <label key={s.id_servicio} className="pc-incluidos__fila">
            <input className="pc-campo__control pc-incluidos__cantidad" type="number" min={0} max={1000} inputMode="numeric"
              value={incluidos[s.id_servicio] ?? 0}
              onChange={(e) => setIncluidos({ ...incluidos, [s.id_servicio]: Math.max(0, Number(e.target.value) || 0) })} />
            <span>{s.nombre}{s.estado === 'Inactivo' ? ' (inactivo)' : ''}</span>
          </label>
        ))}
      </fieldset>
      <div className="pc-edicion__acciones">
        <Boton type="submit" cargando={guardar.isPending}>{p ? 'Guardar cambios' : 'Crear plan'}</Boton>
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
              <Consulta q={planes}>
                {(ps) => ps.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay planes" texto="Crea el primero con «Nuevo plan»." /> : (
                  <div className="pc-tabla-envoltura">
                    <table className="pc-tabla pc-tabla--compacta">
                      <caption className="pc-sr">Planes</caption>
                      <thead>
                        <tr>
                          <th scope="col">Plan</th>
                          <th scope="col" className="pc-tabla__num">Precio</th>
                          <th scope="col" className="pc-tabla__num pc-col-amplia">Vigencia</th>
                          <th scope="col" className="pc-col-amplia">Incluye</th>
                          <th scope="col">Estado</th>
                          <th scope="col"><span className="pc-sr">Acciones</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {ps.map((p, i) => (
                          <tr key={p.id_plan} {...nav.fila(i)} aria-current={edicion?.tipo === 'plan' && edicion.p?.id_plan === p.id_plan ? 'true' : undefined}>
                            <td className="pc-catalogo__nombre">
                              {p.nombre}
                              <span className="pc-tabla__secundario pc-solo-estrecho">Por {p.vigencia_dias} días</span>
                            </td>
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
                      </tbody>
                    </table>
                  </div>
                )}
              </Consulta>
            ) : (
              <Consulta q={servicios}>
                {(ss) => ss.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay servicios" texto="Crea el primero con «Nuevo servicio»." /> : (
                  <div className="pc-tabla-envoltura">
                    <table className="pc-tabla pc-tabla--compacta">
                      <caption className="pc-sr">Servicios</caption>
                      <thead>
                        <tr>
                          <th scope="col">Servicio</th>
                          <th scope="col" className="pc-col-amplia">Categoría</th>
                          <th scope="col" className="pc-tabla__num pc-col-amplia">Duración</th>
                          <th scope="col" className="pc-tabla__num">Precio base</th>
                          <th scope="col" className="pc-col-amplia">Profesional</th>
                          <th scope="col">Estado</th>
                          <th scope="col"><span className="pc-sr">Acciones</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {ss.map((s, i) => (
                          <tr key={s.id_servicio} {...nav.fila(i)} aria-current={edicion?.tipo === 'servicio' && edicion.s?.id_servicio === s.id_servicio ? 'true' : undefined}>
                            <td className="pc-catalogo__nombre">
                              {s.nombre}
                              <span className="pc-tabla__secundario pc-solo-estrecho">{s.categoria}, {s.duracion_min} min</span>
                            </td>
                            <td className="pc-col-amplia">{s.categoria}</td>
                            <td className="pc-tabla__num pc-col-amplia">{s.duracion_min} min</td>
                            <td className="pc-tabla__num">{dinero(s.precio_base)}</td>
                            <td className="pc-col-amplia">{s.requiere_veterinario ? 'Veterinario' : 'Cualquiera'}</td>
                            <td><ChipEstado estado={s.estado} /></td>
                            <td className="pc-tabla__accion"><EditarFila nombre={s.nombre} onClick={() => setEdicion({ tipo: 'servicio', s })} {...nav.foco(i)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Consulta>
            )}
          </Pestanas>
        </div>
        {edicion && (
          <PanelEdicion titulo={tituloEdicion} onCerrar={cerrar}>
            {edicion.tipo === 'plan'
              ? <FormPlan key={edicion.p?.id_plan ?? 'nuevo'} p={edicion.p} servicios={servicios.data ?? []} onListo={cerrar} />
              : <FormServicio key={edicion.s?.id_servicio ?? 'nuevo'} s={edicion.s} onListo={cerrar} />}
          </PanelEdicion>
        )}
      </div>
    </div>
  )
}
