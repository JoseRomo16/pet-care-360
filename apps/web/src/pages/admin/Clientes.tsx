import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router'
import { CalendarDays, PawPrint, Search, SearchX, UsersRound, X } from 'lucide-react'
import { useClientes, type ClienteFila, type SituacionCuenta } from '../../lib/clientes'
import { fechaCorta, hora } from '../../lib/format'
import { useAtajosTabla } from '../../lib/useAtajosTabla'
import { AtajosTeclado } from '../../components/AtajosTeclado'
import { CeldaFila, Tabla } from '../../components/kit'
import { Boton, Chip, Consulta, Encabezado, Selector, Vacio, type TonoChip } from '../../components/ui'
import { Paginacion } from './finanzas/comun'
import { useParamsUrl } from './finanzas/estado-url'

const CUENTA: Record<SituacionCuenta, { texto: string; tono: TonoChip }> = {
  activa: { texto: 'Cuenta activa', tono: 'exito' },
  por_activar: { texto: 'Sin activar', tono: 'aviso' },
  inactiva: { texto: 'Cuenta inactiva', tono: 'neutro' },
}
export function ChipCuenta({ cuenta }: { cuenta: SituacionCuenta }) {
  return <Chip tono={CUENTA[cuenta].tono}>{CUENTA[cuenta].texto}</Chip>
}

// Tabla en escritorio y tarjetas en celular y tableta: son dos estructuras distintas, así que solo se pinta la que toca.
const ESCRITORIO = '(min-width: 1024px)'
const suscribir = (avisar: () => void) => {
  const m = window.matchMedia(ESCRITORIO)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}
const useEscritorio = () => useSyncExternalStore(suscribir, () => window.matchMedia(ESCRITORIO).matches)

/** A la ficha, recordando la búsqueda para «Volver a clientes». */
function useEnlaceFicha() {
  const { search } = useLocation()
  return (c: ClienteFila) => ({ to: `/admin/clientes/${c.id_cliente}`, state: { busqueda: search } })
}

const cuando = (c: NonNullable<ClienteFila['proxima_cita']>) => `${fechaCorta(c.fecha)}, ${hora(c.hora_inicio)}`

function TablaClientes({ clientes }: { clientes: ClienteFila[] }) {
  const nav = useAtajosTabla(clientes.length, clientes.map((c) => c.id_cliente).join(','))
  const enlace = useEnlaceFicha()
  return (
    <Tabla etiqueta="Clientes por orden alfabético" className="pc-clientes-tabla" columnas={[
      { texto: 'Cliente' }, { texto: 'Celular' }, { texto: 'Documento' }, { texto: 'Mascotas' }, { texto: 'Próxima cita' }, { texto: 'Estado' },
    ]}>
      {clientes.map((c, i) => (
        <tr key={c.id_cliente} {...nav.fila(i)}>
          <CeldaFila className="pc-clientes-tabla__quien">
            <Link className="pc-tabla__enlace" {...enlace(c)} {...nav.foco(i)}>{c.nombre}</Link>
            <span className="pc-tabla__secundario">{c.correo}</span>
          </CeldaFila>
          <td className="pc-numerico">{c.telefono}</td>
          <td className="pc-numerico"><Documento c={c} /></td>
          <td className="pc-clientes-tabla__mascotas">{c.mascotas.join(', ') || <span className="pc-muted">Sin mascotas</span>}</td>
          <td>{c.proxima_cita ? cuando(c.proxima_cita) : <span className="pc-muted">Ninguna</span>}</td>
          <td><span className="pc-clientes__chips"><ChipCuenta cuenta={c.cuenta} />{c.plan_vigente && <Chip tono="info">Plan vigente</Chip>}</span></td>
        </tr>
      ))}
    </Tabla>
  )
}

function Documento({ c }: { c: ClienteFila }) {
  return <>{c.tipo_documento} <span aria-hidden="true">{c.documento}</span><span className="pc-sr">terminado en {c.documento.replace(/•/g, '')}</span></>
}

function TarjetasClientes({ clientes }: { clientes: ClienteFila[] }) {
  const enlace = useEnlaceFicha()
  return (
    <ul className="pc-clientes-tarjetas" aria-label="Clientes por orden alfabético">
      {clientes.map((c) => (
        <li key={c.id_cliente}>
          <Link className="pc-cliente-tarjeta" {...enlace(c)}>
            <span className="pc-cliente-tarjeta__nombre">{c.nombre}</span>
            <span className="pc-cliente-tarjeta__dato">{c.correo}</span>
            <span className="pc-cliente-tarjeta__dato pc-numerico">{c.telefono} · <Documento c={c} /></span>
            <span className="pc-cliente-tarjeta__linea"><PawPrint size={16} aria-hidden="true" />{c.mascotas.join(', ') || 'Sin mascotas'}</span>
            {c.proxima_cita && <span className="pc-cliente-tarjeta__linea"><CalendarDays size={16} aria-hidden="true" />Próxima cita: {cuando(c.proxima_cita)}</span>}
            <span className="pc-clientes__chips"><ChipCuenta cuenta={c.cuenta} />{c.plan_vigente && <Chip tono="info">Plan vigente</Chip>}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Lista de clientes. La búsqueda, los filtros y la página viven en la URL: al volver de una ficha todo sigue igual. */
export default function Clientes() {
  const { get, poner } = useParamsUrl()
  const escritorio = useEscritorio()
  const q = get('q')
  const cuenta = get('cuenta')
  const plan = get('plan')
  const pagina = Math.max(1, Math.trunc(Number(get('pag'))) || 1)
  const [escrito, setEscrito] = useState(q)

  // Se busca al dejar de escribir, no en cada tecla.
  useEffect(() => {
    const limpio = escrito.trim()
    if (limpio === q) return
    const t = setTimeout(() => poner({ q: limpio }), 350)
    return () => clearTimeout(t)
  }, [escrito, q]) // eslint-disable-line react-hooks/exhaustive-deps -- `poner` cambia en cada render; lo que importa es el texto

  const lista = useClientes({ q, cuenta, plan, page: pagina })
  const filtrada = !!(q || cuenta || plan)
  const limpiar = () => { setEscrito(''); poner({ q: '', cuenta: '', plan: '' }) }

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Clientes" sub="Busca a una persona para ver sus datos de contacto, citas, planes, pagos y solicitudes." acciones={<AtajosTeclado />} />
      <div className="pc-clientes-filtros" role="search" aria-label="Clientes">
        <div className="pc-campo pc-clientes-filtros__buscar">
          <label className="pc-campo__label" htmlFor="buscar-cliente">Buscar</label>
          <div className="pc-buscador">
            <Search size={16} aria-hidden="true" className="pc-buscador__icono" />
            <input id="buscar-cliente" className="pc-campo__control pc-buscador__control" type="search" maxLength={80} autoComplete="off"
              aria-describedby="buscar-cliente-ayuda" value={escrito} onChange={(e) => setEscrito(e.target.value)} />
          </div>
          <p className="pc-campo__ayuda" id="buscar-cliente-ayuda">Nombre, correo, documento, celular o mascota.</p>
        </div>
        <Selector label="Cuenta" required={false} value={cuenta} onChange={(e) => poner({ cuenta: e.target.value })}>
          <option value="">Todas</option><option value="activa">Activa</option><option value="por_activar">Sin activar</option><option value="inactiva">Inactiva</option>
        </Selector>
        <Selector label="Plan" required={false} value={plan} onChange={(e) => poner({ plan: e.target.value })}>
          <option value="">Todos</option><option value="vigente">Con plan vigente</option>
        </Selector>
      </div>
      <div className={`pc-clientes-resultado${lista.isPlaceholderData ? ' pc-fin-bloque--obsoleto' : ''}`} aria-busy={lista.isPlaceholderData || undefined}>
        <Consulta q={lista} esqueleto={escritorio ? 'tabla' : 'tarjetas'} filas={5}>
          {(r) => (
            <>
              <p className="pc-texto pc-muted" role="status">{r.meta.total} {r.meta.total === 1 ? 'cliente' : 'clientes'}{filtrada ? ' con esta búsqueda' : ''}</p>
              {r.data.length > 0 ? (
                escritorio ? <TablaClientes clientes={r.data} /> : <TarjetasClientes clientes={r.data} />
              ) : r.meta.total > 0 ? (
                <Vacio icono={SearchX} titulo="Esta página ya no tiene clientes" accion={<Boton variante="secondary" onClick={() => poner({ pag: '' })}>Ir a la primera página</Boton>} />
              ) : filtrada ? (
                <Vacio icono={SearchX} titulo="Nadie coincide con la búsqueda" texto="Prueba con menos palabras, con el correo o con el nombre de la mascota."
                  accion={<Boton variante="secondary" icono={X} onClick={limpiar}>Limpiar búsqueda</Boton>} />
              ) : (
                <Vacio icono={UsersRound} titulo="Aún no hay clientes" texto="Cuando alguien cree su cuenta, aparecerá aquí." />
              )}
              {r.data.length > 0 && r.meta.total > r.meta.limit && <Paginacion meta={r.meta} onIr={(n) => poner({ pag: n === 1 ? '' : String(n) })} cargando={lista.isFetching} />}
            </>
          )}
        </Consulta>
      </div>
    </div>
  )
}
