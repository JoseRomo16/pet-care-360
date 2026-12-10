import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Tags } from 'lucide-react'
import { useGuardarPlan, useGuardarServicio, usePlanes, useServicios } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import { dinero } from '../../lib/format'
import type { Plan, Servicio } from '../../lib/types'
import {
  AlertaError, AreaTexto, Boton, Campo, ChipEstado, Consulta, Dialogo, Encabezado, Selector, Vacio,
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
      <Campo label="Categoría" name="categoria" defaultValue={s?.categoria} maxLength={30} placeholder="Salud, Estética, Bienestar…" error={campos.categoria} />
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
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 'var(--pc-space-2)' }}>
        <legend className="pc-campo__label" style={{ marginBottom: 'var(--pc-space-2)' }}>Servicios incluidos (cantidad por vigencia)</legend>
        {servicios.map((s) => (
          <label key={s.id_servicio} style={{ display: 'flex', alignItems: 'center', gap: 'var(--pc-space-3)' }}>
            <input className="pc-campo__control" type="number" min={0} max={1000} style={{ width: '5.5rem' }}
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
      <div className="pc-tabs" role="tablist" aria-label="Catálogo">
        <button type="button" role="tab" className="pc-tabs__tab" aria-selected={tab === 'planes'} onClick={() => setTab('planes')}>Planes</button>
        <button type="button" role="tab" className="pc-tabs__tab" aria-selected={tab === 'servicios'} onClick={() => setTab('servicios')}>Servicios</button>
      </div>
      {tab === 'planes' ? (
        <Consulta q={planes}>
          {(ps) => ps.length === 0 ? <Vacio icono={Tags} titulo="Aún no hay planes" /> : (
            <ul className="pc-lista">
              {ps.map((p) => (
                <li key={p.id_plan} className="pc-fila">
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{p.nombre}</span>
                    <span className="pc-fila__meta"><span>{dinero(p.precio)}</span><span>{p.vigencia_dias} días</span><span>{p.servicios.length} servicios</span></span>
                  </span>
                  <span className="pc-fila__fin">
                    <ChipEstado estado={p.estado} />
                    <button type="button" className="pc-icon-btn" aria-label={`Editar ${p.nombre}`} onClick={() => setEdicion({ tipo: 'plan', p })}>
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Consulta>
      ) : (
        <Consulta q={servicios}>
          {(ss) => ss.length === 0 ? <Vacio icono={Tags} titulo="Aún no hay servicios" /> : (
            <ul className="pc-lista">
              {ss.map((s) => (
                <li key={s.id_servicio} className="pc-fila">
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{s.nombre}</span>
                    <span className="pc-fila__meta"><span>{s.categoria}</span><span>{s.duracion_min} min</span><span>{dinero(s.precio_base)}</span>
                      {s.requiere_veterinario && <span>Con veterinario</span>}</span>
                  </span>
                  <span className="pc-fila__fin">
                    <ChipEstado estado={s.estado} />
                    <button type="button" className="pc-icon-btn" aria-label={`Editar ${s.nombre}`} onClick={() => setEdicion({ tipo: 'servicio', s })}>
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Consulta>
      )}
      <Dialogo abierto={edicion?.tipo === 'plan'} onCerrar={cerrar} titulo={edicion?.tipo === 'plan' && edicion.p ? `Editar ${edicion.p.nombre}` : 'Nuevo plan'}>
        {edicion?.tipo === 'plan' && <FormPlan p={edicion.p} servicios={servicios.data ?? []} onListo={cerrar} />}
      </Dialogo>
      <Dialogo abierto={edicion?.tipo === 'servicio'} onCerrar={cerrar} titulo={edicion?.tipo === 'servicio' && edicion.s ? `Editar ${edicion.s.nombre}` : 'Nuevo servicio'}>
        {edicion?.tipo === 'servicio' && <FormServicio s={edicion.s} onListo={cerrar} />}
      </Dialogo>
    </div>
  )
}
