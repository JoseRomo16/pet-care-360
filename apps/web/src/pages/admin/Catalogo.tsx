import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Tags } from 'lucide-react'
import { useGuardarPlan, useGuardarServicio, usePlanes, useServicios } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { dinero } from '../../lib/format'
import type { Plan, Servicio } from '../../lib/types'
import {
  AlertaError, AreaTexto, Boton, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Pestanas, Selector, Vacio,
} from '../../components/ui'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'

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
      <Boton type="submit" cargando={guardar.isPending}>{s ? 'Guardar cambios' : 'Crear servicio'}</Boton>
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
      <Boton type="submit" cargando={guardar.isPending}>{p ? 'Guardar cambios' : 'Crear plan'}</Boton>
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

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Catálogo" sub="Lo que ven los clientes al contratar y agendar. Lo inactivo deja de ofrecerse."
        acciones={<Boton icono={Plus} onClick={() => setEdicion(tab === 'planes' ? { tipo: 'plan' } : { tipo: 'servicio' })}>
          {tab === 'planes' ? 'Nuevo plan' : 'Nuevo servicio'}</Boton>} />
      <Pestanas etiqueta="Catálogo" valor={tab} onCambiar={setTab}
        opciones={[{ valor: 'planes', texto: 'Planes' }, { valor: 'servicios', texto: 'Servicios' }]}>
        {tab === 'planes' ? (
          <Consulta q={planes}>
            {(ps) => ps.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay planes" texto="Crea el primero con «Nuevo plan»." /> : (
              <ul className="pc-rejilla pc-catalogo">
                {ps.map((p) => (
                  <li key={p.id_plan} className="pc-tarjeta">
                    <div className="pc-tarjeta__cabeza">
                      <h2 className="pc-tarjeta__titulo pc-tarjeta__cabeza-texto">{p.nombre}</h2>
                      <ChipEstado estado={p.estado} />
                    </div>
                    <p className="pc-precio">{dinero(p.precio)}<span className="pc-catalogo__unidad"> por {p.vigencia_dias} días</span></p>
                    {p.servicios.length > 0 ? (
                      <ul className="pc-catalogo__incluye">
                        {p.servicios.map((s) => <li key={s.id_servicio}><span className="pc-numerico">{s.cantidad_incluida}</span> × {s.nombre}</li>)}
                      </ul>
                    ) : <p className="pc-texto pc-muted">Sin servicios incluidos.</p>}
                    <div className="pc-tarjeta__pie">
                      <Boton variante="secondary" bloque icono={Pencil} onClick={() => setEdicion({ tipo: 'plan', p })}>
                        Editar plan<span className="pc-sr"> {p.nombre}</span>
                      </Boton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Consulta>
        ) : (
          <Consulta q={servicios}>
            {(ss) => ss.length === 0 ? <Vacio nivel="h2" icono={Tags} titulo="Aún no hay servicios" texto="Crea el primero con «Nuevo servicio»." /> : (
              <ul className="pc-rejilla pc-catalogo">
                {ss.map((s) => (
                  <li key={s.id_servicio} className="pc-tarjeta">
                    <div className="pc-tarjeta__cabeza">
                      <div className="pc-tarjeta__cabeza-texto">
                        <h2 className="pc-tarjeta__titulo">{s.nombre}</h2>
                        <div className="pc-tarjeta__meta">{s.categoria}</div>
                      </div>
                      <ChipEstado estado={s.estado} />
                    </div>
                    <dl className="pc-catalogo__datos">
                      <div><dt>Precio base</dt><dd className="pc-numerico">{dinero(s.precio_base)}</dd></div>
                      <div><dt>Duración</dt><dd className="pc-numerico">{s.duracion_min} min</dd></div>
                      <div><dt>Profesional</dt><dd>{s.requiere_veterinario ? 'Veterinario' : 'Cualquiera'}</dd></div>
                    </dl>
                    <div className="pc-tarjeta__pie">
                      <Boton variante="secondary" bloque icono={Pencil} onClick={() => setEdicion({ tipo: 'servicio', s })}>
                        Editar servicio<span className="pc-sr"> {s.nombre}</span>
                      </Boton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Consulta>
        )}
      </Pestanas>
      <Dialogo abierto={edicion?.tipo === 'plan'} onCerrar={cerrar} titulo={edicion?.tipo === 'plan' && edicion.p ? `Editar ${edicion.p.nombre}` : 'Nuevo plan'}>
        {edicion?.tipo === 'plan' && <FormPlan p={edicion.p} servicios={servicios.data ?? []} onListo={cerrar} />}
      </Dialogo>
      <Dialogo abierto={edicion?.tipo === 'servicio'} onCerrar={cerrar} titulo={edicion?.tipo === 'servicio' && edicion.s ? `Editar ${edicion.s.nombre}` : 'Nuevo servicio'}>
        {edicion?.tipo === 'servicio' && <FormServicio s={edicion.s} onListo={cerrar} />}
      </Dialogo>
    </div>
  )
}
