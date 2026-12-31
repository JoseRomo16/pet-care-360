import type { ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { CalendarPlus, ChevronRight, Mail, Phone } from 'lucide-react'
import { textoEdad, useCliente, type CitaDeCliente, type DevolucionDeCliente, type FichaCliente, type MascotaDeCliente, type PagoDeCliente } from '../../lib/clientes'
import { enBogota } from '../../lib/finanzas'
import { dinero, fechaCorta, hora } from '../../lib/format'
import type { MascotaEncontrada, Suscripcion } from '../../lib/types'
import { FilaSolicitud } from '../../components/ayuda'
import { IconoEspecie } from '../../components/Filas'
import { Alerta, Avatar, Chip, ChipEstado, Consulta, Datos, Encabezado, Seccion } from '../../components/ui'
import { AvisoPrueba } from './finanzas/comun'
import { ChipCuenta } from './Clientes'

const diaDe = (iso: string) => fechaCorta(enBogota(iso).dia)

/** Bloque con su lista o, si no hay nada, una frase. Avisa cuando solo se muestran los más recientes. */
function Bloque<T>({ titulo, b, vacio, children }: { titulo: string; b: { total: number; items: T[] }; vacio: string; children: (item: T) => ReactNode }) {
  return (
    <Seccion titulo={titulo}>
      {b.items.length === 0 ? <p className="pc-tarjeta pc-texto pc-muted">{vacio}</p> : <ul className="pc-lista" aria-label={titulo}>{b.items.map(children)}</ul>}
      {b.total > b.items.length && <p className="pc-texto pc-muted">Se muestran {b.items.length} de {b.total}.</p>}
    </Seccion>
  )
}

/** Renglón de la ficha; con `to`, todo el renglón es el enlace. */
function Renglon({ to, titulo, meta, valor, chip }: { to?: string; titulo: string; meta: string; valor?: string; chip: ReactNode }) {
  const contenido = (
    <>
      <span className="pc-fila__cuerpo">
        <span className="pc-fila__titulo">{titulo}</span>
        <span className="pc-cliente-renglon__meta">{meta}</span>
      </span>
      <span className="pc-cliente-renglon__fin">{valor && <span className="pc-cliente-renglon__valor pc-numerico">{valor}</span>}{chip}</span>
      {to ? <ChevronRight className="pc-cliente-renglon__ir" size={18} aria-hidden="true" /> : <span className="pc-cliente-renglon__ir" />}
    </>
  )
  return <li>{to ? <Link className="pc-fila pc-cliente-renglon" to={to}>{contenido}</Link> : <div className="pc-fila pc-cliente-renglon">{contenido}</div>}</li>
}

const filaCita = (c: CitaDeCliente) => (
  <Renglon key={c.id_cita} to={`/admin/citas/${c.id_cita}`} titulo={`${c.servicio} · ${c.mascota}`}
    meta={`${fechaCorta(c.fecha)}, ${hora(c.hora_inicio)} · con ${c.profesional}`} chip={<ChipEstado estado={c.estado} />} />
)

const filaPago = (p: PagoDeCliente) => (
  <Renglon key={p.id_pago} to={p.id_cita ? `/admin/citas/${p.id_cita}` : undefined} titulo={`${p.concepto} · ${p.mascota}`} valor={dinero(p.valor)}
    meta={[diaDe(p.fecha), p.medio_pago, p.referencia].filter(Boolean).join(' · ')} chip={p.vencido ? <Chip tono="neutro">Sin terminar</Chip> : <ChipEstado estado={p.estado} />} />
)

const filaDevolucion = (d: DevolucionDeCliente) => (
  <Renglon key={d.id_devolucion} to={`/admin/devoluciones?id=${d.id_devolucion}`} titulo={`${d.concepto} · ${d.mascota}`} valor={dinero(d.monto)}
    meta={`Solicitada ${diaDe(d.fecha_solicitud)}${d.fecha_proceso ? ` · devuelta ${diaDe(d.fecha_proceso)}` : ''}`} chip={<ChipEstado estado={d.estado} />} />
)

function filaPlan(s: Suscripcion) {
  const usos = s.usos_por_servicio.map((u) => `${u.nombre}: ${u.restantes} de ${u.incluidos}`).join(' · ')
  return (
    <li key={s.id_suscripcion} className="pc-cliente-plan">
      <div className="pc-cliente-plan__cabeza">
        <span className="pc-fila__titulo">{s.plan} · {s.mascota}</span>
        <ChipEstado estado={s.estado_efectivo} />
      </div>
      <p className="pc-cliente-renglon__meta">
        {s.estado_efectivo === 'Vencido' ? 'Venció' : 'Vence'} el {fechaCorta(s.fecha_fin)} · compra del {fechaCorta(s.fecha_inicio)}
      </p>
      {usos && <p className="pc-cliente-plan__usos">Usos disponibles: {usos}</p>}
    </li>
  )
}

function Mascota({ m, f }: { m: MascotaDeCliente; f: FichaCliente }) {
  const c = f.cliente
  // Mismas condiciones que la búsqueda de «Nueva cita»: mascota activa de una cuenta activa.
  const agendable = m.estado === 'Activa' && c.cuenta !== 'inactiva'
  const mascota: MascotaEncontrada = {
    id_mascota: m.id_mascota, nombre: m.nombre, especie: m.especie, raza: m.raza, propietario: `${c.nombres} ${c.apellidos}`, ciudad: c.ciudad,
  }
  return (
    <li className="pc-cliente-mascota">
      <Avatar><IconoEspecie especie={m.especie} /></Avatar>
      <span className="pc-cliente-mascota__texto">
        <span className="pc-fila__titulo">{m.nombre}</span>
        <span className="pc-cliente-renglon__meta">
          {[m.especie === 'Canino' ? 'Perro' : m.especie === 'Felino' ? 'Gato' : 'Otra', m.raza, textoEdad(m.edad_meses)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {agendable ? (
        <Link className="pc-btn pc-btn--secondary" to="/admin/citas/nueva" state={{ mascota }}>
          <CalendarPlus size={18} aria-hidden="true" />Agendar<span className="pc-sr"> una cita para {m.nombre}</span>
        </Link>
      ) : m.estado !== 'Activa' && <ChipEstado estado={m.estado} />}
    </li>
  )
}

/** Lo que está sin resolver con esta persona: va antes que todo lo demás. */
function PorResolver({ f }: { f: FichaCliente }) {
  const ayuda = f.ayuda.items.filter((s) => s.estado === 'Abierta')
  const devoluciones = f.devoluciones.items.filter((d) => d.estado !== 'Procesada')
  if (ayuda.length === 0 && devoluciones.length === 0) return null
  return (
    <Alerta tipo="aviso">
      <p><strong>Por resolver con esta persona</strong></p>
      <ul className="pc-cliente-pendientes">
        {ayuda.map((s) => <li key={`a${s.id_solicitud}`}><Link to={`/admin/ayuda/${s.id_solicitud}`}>Solicitud de ayuda sin responder: {s.asunto}</Link></li>)}
        {devoluciones.map((d) => <li key={`d${d.id_devolucion}`}><Link to={`/admin/devoluciones?id=${d.id_devolucion}`}>Devolución de {dinero(d.monto)}: {d.concepto}</Link></li>)}
      </ul>
    </Alerta>
  )
}

function Ficha({ f }: { f: FichaCliente }) {
  const c = f.cliente
  return (
    <>
      <PorResolver f={f} />
      <div className="pc-cliente-ficha">
        <div className="pc-cliente-ficha__persona">
          <Seccion titulo="Contacto">
            <div className="pc-tarjeta">
              <div className="pc-acciones-contacto">
                <a className="pc-btn pc-btn--secondary" href={`tel:${c.telefono.replace(/[^\d+]/g, '')}`}><Phone size={18} aria-hidden="true" />Llamar</a>
                <a className="pc-btn pc-btn--secondary" href={`mailto:${c.correo}`}><Mail size={18} aria-hidden="true" />Escribir</a>
              </div>
              <Datos items={[
                { etiqueta: 'Celular', valor: c.telefono },
                { etiqueta: 'Correo', valor: c.correo },
                { etiqueta: 'Dirección', valor: `${c.direccion}, ${c.ciudad}` },
                { etiqueta: 'Documento', valor: `${c.tipo_documento} ${c.numero_documento}` },
                { etiqueta: 'Cuenta', valor: <ChipCuenta cuenta={c.cuenta} /> },
                { etiqueta: 'Correo verificado', valor: c.correo_verificado ? 'Sí' : 'No' },
                { etiqueta: 'Cliente desde', valor: diaDe(c.fecha_registro) },
              ]} />
            </div>
          </Seccion>
          <Seccion titulo="Mascotas">
            {f.mascotas.length === 0 ? <p className="pc-tarjeta pc-texto pc-muted">Aún no registra mascotas.</p>
              : <ul className="pc-lista" aria-label="Mascotas">{f.mascotas.map((m) => <Mascota key={m.id_mascota} m={m} f={f} />)}</ul>}
          </Seccion>
        </div>
        <div className="pc-cliente-ficha__historia">
          <Bloque titulo="Próximas citas" b={f.citas.proximas} vacio="No tiene citas por venir.">{filaCita}</Bloque>
          <Bloque titulo="Últimas citas" b={f.citas.ultimas} vacio="Aún no tiene citas pasadas ni canceladas.">{filaCita}</Bloque>
          <AvisoPrueba activo={f.modo_prueba} />
          <Bloque titulo="Pagos" b={f.pagos} vacio="No tiene pagos registrados.">{filaPago}</Bloque>
          {f.devoluciones.total > 0 && <Bloque titulo="Devoluciones" b={f.devoluciones} vacio="">{filaDevolucion}</Bloque>}
          <Bloque titulo="Planes" b={{ total: f.planes.length, items: f.planes }} vacio="No ha comprado planes.">{filaPlan}</Bloque>
          <Seccion titulo="Solicitudes de ayuda">
            {f.ayuda.items.length === 0 ? <p className="pc-tarjeta pc-texto pc-muted">No ha escrito por «Necesito ayuda».</p> : (
              <ul className="pc-ayuda-lista" aria-label="Solicitudes de ayuda">
                {f.ayuda.items.map((s) => <FilaSolicitud key={s.id_solicitud} s={s} to={`/admin/ayuda/${s.id_solicitud}`} admin />)}
              </ul>
            )}
            {f.ayuda.total > f.ayuda.items.length && <p className="pc-texto pc-muted">Se muestran {f.ayuda.items.length} de {f.ayuda.total}.</p>}
          </Seccion>
        </div>
      </div>
    </>
  )
}

/** Ficha de un cliente: lo que necesita quien atiende un reclamo. Solo lectura y sin datos clínicos. */
export default function ClienteDetalle() {
  const id = Number(useParams().id)
  const { state } = useLocation() as { state: { busqueda?: string } | null }
  const q = useCliente(id)
  const c = q.data?.cliente
  const volver = { to: `/admin/clientes${state?.busqueda ?? ''}`, texto: 'Volver a clientes' }
  return (
    <div className="pc-pantalla">
      <Encabezado titulo={c ? `${c.nombres} ${c.apellidos}` : 'Cliente'} volver={volver} />
      <Consulta q={q} volver={volver} esqueleto="detalle" filas={6}>{(f) => <Ficha f={f} />}</Consulta>
    </div>
  )
}
