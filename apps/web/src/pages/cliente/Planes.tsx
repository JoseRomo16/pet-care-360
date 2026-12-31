import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Building2, CalendarPlus, Check, CreditCard, Receipt, RefreshCw, ShieldCheck, Star, Wallet, type LucideIcon } from 'lucide-react'
import { useMascotas, usePlan, usePlanes, useSuscripciones } from '../../lib/queries'
import { irACheckout, useIniciarPago, usePagos } from '../../lib/pagos'
import { usePerfil } from '../../lib/perfil'
import { dinero, elDia, fechaCorta } from '../../lib/format'
import type { MedioPago, Plan, Suscripcion, UsoServicio } from '../../lib/types'
import { Alerta, AlertaError, Avatar, Boton, BotonEnlace, Chip, ChipEstado, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { IconoEspecie } from '../../components/Filas'

function Incluye({ plan }: { plan: Plan }) {
  if (plan.servicios.length === 0) return null
  return (
    <ul className="pc-incluye" aria-label="Incluye">
      {plan.servicios.map((s) => (
        <li key={s.id_servicio} className="pc-incluye__item">
          <Check size={18} aria-hidden="true" className="pc-incluye__marca" />
          <span>
            {s.nombre}
            <span className="pc-incluye__equivale">
              Cada uso equivale a <span className="pc-numerico">{dinero(s.equivale_a)}</span>
              {s.equivale_a < s.valor_lista && <> (precio normal <span className="pc-numerico">{dinero(s.valor_lista)}</span>)</>}
            </span>
          </span>
          <span className="pc-incluye__cantidad pc-numerico">{s.cantidad_incluida} {s.cantidad_incluida === 1 ? 'vez' : 'veces'}</span>
        </li>
      ))}
    </ul>
  )
}

/** Plan utilizable de una mascota: Vigente (a tiempo y con usos). Es el estado que calcula la API. */
const esVigente = (s: Suscripcion) => s.estado_efectivo === 'Vigente'

const totalServicios = (p: Plan) => p.servicios.reduce((n, s) => n + s.cantidad_incluida, 0)

/** Cuánto se ahorra frente a pagar cada servicio por separado (la API lo calcula con los precios del catálogo). */
function Ahorro({ plan }: { plan: Plan }) {
  if (plan.ahorro <= 0) return null
  return (
    <p className="pc-texto pc-plan__ahorro">
      Ahorras <span className="pc-numerico">{dinero(plan.ahorro)}</span> ({plan.ahorro_pct} %) frente a pagar cada servicio por separado
      <span className="pc-incluye__equivale">Por separado serían <span className="pc-numerico">{dinero(plan.valor_por_separado)}</span>; el plan cuesta <span className="pc-numerico">{dinero(plan.precio)}</span>.</span>
    </p>
  )
}

function Precio({ plan }: { plan: Plan }) {
  return (
    <p className="pc-texto pc-plan__precio">
      <span className="pc-plan__valor">{dinero(plan.precio)}</span>
      <span className="pc-plan__vigencia">por <span className="pc-numerico">{plan.vigencia_dias}</span> días</span>
    </p>
  )
}

/** Recomendado: el plan con más servicios incluidos (empate: el de menor precio por servicio). Solo si hay varios. */
function idRecomendado(todos: Plan[]): number | undefined {
  const ps = todos.filter((p) => p.periodo !== 'Anual') // los anuales son la misma oferta por 12 o 4: no compiten
  if (ps.length < 2) return undefined
  const porServicio = (p: Plan) => Number(p.precio) / Math.max(1, totalServicios(p))
  return [...ps].sort((a, b) => totalServicios(b) - totalServicios(a) || porServicio(a) - porServicio(b))[0].id_plan
}

const TEXTO_USO = (u: UsoServicio) => `${u.nombre}: ${u.usados} de ${u.incluidos} usada${u.incluidos === 1 ? '' : 's'}`

/** Por qué un plan ya no se puede usar, en llano. */
function motivoDePlan(s: Suscripcion): string | null {
  if (s.estado_efectivo === 'Vencido') return `Tu plan venció ${elDia(s.fecha_fin)}.`
  if (s.estado_efectivo === 'Agotado') {
    const total = s.usos_por_servicio.reduce((n, u) => n + u.incluidos, 0)
    return total === 1 ? 'Ya usaste el servicio incluido.' : `Ya usaste los ${total} servicios incluidos.`
  }
  return null
}

/** Un plan contratado: estado, usos por servicio, vigencia y qué hacer a continuación. */
function PlanContratado({ s }: { s: Suscripcion }) {
  const vigente = s.estado_efectivo === 'Vigente'
  const motivo = motivoDePlan(s)
  return (
    <li className="pc-tarjeta pc-plan-suscrito">
      <div className="pc-plan-suscrito__cabeza">
        <h3 className="pc-tarjeta__titulo">{s.plan} para {s.mascota}</h3>
        <ChipEstado estado={s.estado_efectivo} />
      </div>
      <p className="pc-texto pc-muted">
        {vigente
          ? <>Vence {elDia(s.fecha_fin)} · {s.vigencia_restante_dias === 1 ? 'queda' : 'quedan'} <span className="pc-numerico">{s.vigencia_restante_dias}</span> {s.vigencia_restante_dias === 1 ? 'día' : 'días'}</>
          : motivo}
      </p>
      <ul className="pc-usos" aria-label={`Usos de ${s.plan} para ${s.mascota}`}>
        {s.usos_por_servicio.map((u) => (
          <li key={u.id_servicio} className={`pc-usos__item${u.restantes === 0 ? ' pc-usos__item--agotado' : ''}`}>
            <span>{TEXTO_USO(u)}</span>
            <span className="pc-numerico">{u.restantes === 0 ? 'Sin usos' : `${u.restantes === 1 ? 'Queda' : 'Quedan'} ${u.restantes}`}</span>
          </li>
        ))}
      </ul>
      <div className="pc-plan-suscrito__acciones">
        {vigente ? (
          <BotonEnlace to={`/cliente/agendar?mascota=${s.id_mascota}`} icono={CalendarPlus}>Programar con mi plan</BotonEnlace>
        ) : (
          <>
            <BotonEnlace to={`/cliente/planes/${s.id_plan}`} icono={RefreshCw}>Comprar {s.plan} otra vez</BotonEnlace>
            <a className="pc-btn pc-btn--secondary" href="#elige-un-plan">Elegir otro plan</a>
            <BotonEnlace to={`/cliente/agendar?mascota=${s.id_mascota}`} variante="secondary" icono={CalendarPlus}>Pagar una atención por separado</BotonEnlace>
          </>
        )}
      </div>
    </li>
  )
}

/** Por mascota: sus planes vigentes y, si no tiene ninguno, el último que terminó (vencido o agotado). */
function planesAMostrar(ss: Suscripcion[]): Suscripcion[] {
  const visibles = ss.filter((s) => s.estado_efectivo !== 'Cancelada' && s.estado_efectivo !== 'Pendiente')
  const porMascota = new Map<number, Suscripcion[]>()
  visibles.forEach((s) => porMascota.set(s.id_mascota, [...(porMascota.get(s.id_mascota) ?? []), s]))
  return [...porMascota.values()].flatMap((l) => {
    const vigentes = l.filter(esVigente)
    return vigentes.length > 0 ? vigentes : [[...l].sort((a, b) => b.fecha_fin.localeCompare(a.fecha_fin))[0]]
  })
}

export function ListaPlanes() {
  const planes = usePlanes()
  const subs = useSuscripciones()
  const mascotas = useMascotas()
  const vigentes = (subs.data ?? []).filter(esVigente)
  const terminados = (subs.data ?? []).filter((s) => s.estado_efectivo === 'Agotado' || s.estado_efectivo === 'Vencido')
  const nMascotas = mascotas.data?.length ?? 0
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Planes de bienestar" sub="Con un plan pagas menos por cada servicio. También puedes pagar cada atención por separado." />
      <Consulta q={subs} filas={1}>
        {(ss) => {
          const lista = planesAMostrar(ss)
          return lista.length > 0 && (
            <Seccion titulo="Tus planes">
              <ul className="pc-lista-tarjetas">
                {lista.map((s) => <PlanContratado key={s.id_suscripcion} s={s} />)}
              </ul>
            </Seccion>
          )
        }}
      </Consulta>
      <div id="elige-un-plan" tabIndex={-1} />
      <Seccion titulo="Elige un plan">
        <Consulta q={planes} esqueleto="tarjetas" filas={3}>
          {(ps) => {
            if (ps.length === 0) return <Vacio icono={Receipt} nivel="h3" titulo="No hay planes disponibles por ahora" />
            const recomendado = idRecomendado(ps)
            return (
              <div className="pc-planes">
                {ps.map((p) => {
                  const destacado = p.id_plan === recomendado
                  const conEste = new Set(vigentes.filter((s) => s.id_plan === p.id_plan).map((s) => s.id_mascota)).size
                  const actual = conEste > 0 && conEste >= nMascotas // todas las mascotas ya lo tienen
                  const cambia = !actual && vigentes.some((s) => s.id_plan !== p.id_plan)
                  const recompra = !actual && !cambia && terminados.some((s) => s.id_plan === p.id_plan)
                  return (
                    <article key={p.id_plan} className={`pc-tarjeta pc-plan${destacado ? ' pc-plan--recomendado' : ''}`}>
                      <div className="pc-plan__cabeza">
                        <h3 className="pc-plan__nombre">{p.nombre}</h3>
                        {destacado && !actual && <Chip tono="info" icono={Star}>Recomendado</Chip>}
                        {conEste > 0 && <Chip tono="exito" icono={Check}>Plan actual{nMascotas > 1 ? ` (${conEste} de ${nMascotas} mascotas)` : ''}</Chip>}
                      </div>
                      <Precio plan={p} />
                      <Ahorro plan={p} />
                      <p className="pc-texto pc-plan__descripcion">{p.descripcion}</p>
                      <hr className="pc-separador" />
                      <Incluye plan={p} />
                      {!actual && (
                        <BotonEnlace to={`/cliente/planes/${p.id_plan}`} variante={destacado ? 'primary' : 'secondary'} className="pc-tarjeta__pie">
                          {cambia ? 'Cambiar a este plan' : recompra ? `Comprar ${p.nombre} otra vez` : `Elegir ${p.nombre}`}
                        </BotonEnlace>
                      )}
                    </article>
                  )
                })}
              </div>
            )
          }}
        </Consulta>
      </Seccion>
      <HistorialPagos />
    </div>
  )
}

/** Recibos: historial de pagos del cliente con acceso al comprobante. */
function HistorialPagos() {
  const pagos = usePagos()
  return (
    <Consulta q={pagos} filas={1}>
      {(ps) => ps.length > 0 && (
        <Seccion titulo="Historial de pagos">
          <ul className="pc-lista">
            {ps.map((p) => (
              <li key={p.referencia}>
                <Link to={`/cliente/pagos/${p.referencia}`} className="pc-fila pc-pago-fila">
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{p.tipo === 'cita' ? `${p.servicio} · ${p.mascota}` : `${p.plan} · ${p.mascota}`}</span>
                    <span className="pc-fila__meta">
                      <span className="pc-numerico">{dinero(p.valor)}</span>
                      <span>{fechaCorta(p.fecha_actualizacion)}</span>
                      <span className="pc-numerico">{p.referencia}</span>
                    </span>
                  </span>
                  <ChipEstado estado={p.estado_devolucion ? 'Reembolsado' : p.estado} />
                </Link>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </Consulta>
  )
}

// El medio definitivo se elige en la página segura de la pasarela; aquí es solo una preferencia.
const MEDIOS: { valor: MedioPago; texto: string; icono: LucideIcon }[] = [
  { valor: 'Tarjeta', texto: 'Tarjeta débito o crédito', icono: CreditCard },
  { valor: 'PSE', texto: 'PSE (transferencia bancaria)', icono: Building2 },
  { valor: 'Otro', texto: 'Nequi u otro medio', icono: Wallet },
]

/** Contratación (CU-01): mascota, medio de pago y paso a la pasarela. El plan se activa al confirmarse el pago. */
export function DetallePlan() {
  const id = Number(useParams().id)
  const plan = usePlan(id)
  const mascotas = useMascotas()
  const subs = useSuscripciones()
  const contratar = useIniciarPago()
  const navegar = useNavigate()
  const [idElegida, setIdElegida] = useState<number>()
  const [medioElegido, setMedio] = useState<MedioPago>()
  const preferido = usePerfil().data?.preferencias.medio_pago_preferido
  const medio: MedioPago = medioElegido ?? (MEDIOS.some((m) => m.valor === preferido) ? preferido : undefined) ?? 'Tarjeta'
  // Con una sola mascota activa queda seleccionada.
  const vigentes = (subs.data ?? []).filter(esVigente)
  const vigenteDe = (idM: number) => vigentes.find((s) => s.id_mascota === idM)
  // Mascotas que ya tienen ESTE plan no pueden volver a comprarlo; con una sola mascota libre queda seleccionada.
  const libres = (mascotas.data ?? []).filter((m) => vigenteDe(m.id_mascota)?.id_plan !== id)
  const elegidaOk = idElegida !== undefined && libres.some((m) => m.id_mascota === idElegida)
  const idMascota = elegidaOk ? idElegida : libres.length === 1 ? libres[0].id_mascota : undefined
  const reemplaza = idMascota ? vigenteDe(idMascota) : undefined // plan actual que se cerraría
  const [confirmado, setConfirmado] = useState<number>() // id de la suscripción cuyo cierre se confirmó
  const falta = reemplaza !== undefined && confirmado !== reemplaza.id_suscripcion

  const pagar = (idPlan: number) => {
    if (!idMascota) return
    contratar.mutate({ id_mascota: idMascota, id_plan: idPlan, medio_pago: medio }, {
      onSuccess: ({ pago, checkout }) => {
        // Pasarela real: se sale a su página segura. Simulada (solo desarrollo): pantalla de resultado.
        if (!irACheckout(checkout)) navegar(`/cliente/pagos/${pago.referencia}`)
      },
    })
  }

  return (
    <div className="pc-pantalla">
      <Consulta q={plan} esqueleto="detalle" filas={5} tituloError="Plan de bienestar" volver={{ to: '/cliente/planes', texto: 'Volver a planes' }}>
        {(p) => (
          <>
            <Encabezado titulo={p.nombre} volver={{ to: '/cliente/planes', texto: 'Planes' }} sub={p.descripcion} />
            <div className="pc-detalle pc-plan-detalle">
              <div className="pc-detalle__principal">
                <Seccion titulo="¿Para qué mascota?">
                  <Consulta q={mascotas} filas={2}>
                    {(ms) => ms.length === 0 ? (
                      <Vacio icono={Receipt} nivel="h3" titulo="Registra una mascota para contratar"
                        accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
                    ) : (
                      <div className="pc-opciones pc-opciones--2">
                        {ms.map((m) => {
                          const ya = vigenteDe(m.id_mascota)?.id_plan === id
                          return (
                          <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota} disabled={ya} onClick={() => setIdElegida(m.id_mascota)}>
                            <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                            <span className="pc-opcion__texto">
                              <span className="pc-opcion__titulo">{m.nombre}</span>
                              {ya && <span className="pc-opcion__meta">Plan actual</span>}
                            </span>
                            {idMascota === m.id_mascota && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                          </button>
                          )
                        })}
                      </div>
                    )}
                  </Consulta>
                </Seccion>
                <Seccion titulo="Medio de pago">
                  <div className="pc-opciones pc-opciones--2">
                    {MEDIOS.map(({ valor, texto, icono: Icono }) => (
                      <button key={valor} type="button" className="pc-opcion" aria-pressed={medio === valor} onClick={() => setMedio(valor)}>
                        <Icono size={22} aria-hidden="true" className="pc-opcion__icono" />
                        <span className="pc-opcion__texto"><span className="pc-opcion__titulo">{texto}</span></span>
                        {medio === valor && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                  <p className="pc-texto pc-muted pc-pago-seguro">
                    <ShieldCheck size={18} aria-hidden="true" /> Pagas en la página segura de la pasarela de pagos; PetCare 360° no guarda datos de tu tarjeta.
                  </p>
                </Seccion>
                {reemplaza && (
                  <>
                    <Alerta tipo="aviso">
                      <strong>Vas a cambiar de plan</strong>
                      <p>
                        Al cambiar de plan se cierra tu plan actual ({reemplaza.plan}) y sus usos restantes (<span className="pc-numerico">{reemplaza.usos_restantes}</span>) dejan
                        de estar disponibles. No se devuelve dinero ni se descuenta lo ya pagado.
                      </p>
                    </Alerta>
                    <label className="pc-check">
                      <input type="checkbox" checked={!falta} onChange={(e) => setConfirmado(e.target.checked ? reemplaza.id_suscripcion : undefined)} />
                      <span className="pc-check__texto">Entiendo que mi plan actual se cierra y pierdo sus usos restantes.</span>
                    </label>
                  </>
                )}
                <AlertaError error={contratar.error} titulo="No se pudo iniciar el pago" />
                <div className="pc-barra-accion">
                  <Boton bloque disabled={!idMascota || falta || contratar.isSuccess} cargando={contratar.isPending} onClick={() => pagar(id)}>
                    {reemplaza ? 'Cambiar de plan y pagar' : 'Pagar'} {dinero(p.precio)}
                  </Boton>
                </div>
              </div>
              <aside className="pc-detalle__lateral" aria-label="Resumen del plan">
                <div className="pc-tarjeta">
                  <h2 className="pc-tarjeta__titulo">Resumen</h2>
                  <Precio plan={p} />
                  <Ahorro plan={p} />
                  <hr className="pc-separador" />
                  <Incluye plan={p} />
                </div>
              </aside>
            </div>
          </>
        )}
      </Consulta>
    </div>
  )
}
