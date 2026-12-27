import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Building2, Check, CreditCard, Receipt, ShieldCheck, Star, Wallet, type LucideIcon } from 'lucide-react'
import { useMascotas, usePlan, usePlanes, useSuscripciones } from '../../lib/queries'
import { irACheckout, useIniciarPago, usePagos } from '../../lib/pagos'
import { usePerfil } from '../../lib/perfil'
import { dinero, fechaCorta } from '../../lib/format'
import type { MedioPago, Plan, Suscripcion } from '../../lib/types'
import { Alerta, AlertaError, Avatar, Boton, BotonEnlace, Chip, ChipEstado, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { IconoEspecie } from '../../components/Filas'

function Incluye({ plan }: { plan: Plan }) {
  if (plan.servicios.length === 0) return null
  return (
    <ul className="pc-incluye" aria-label="Incluye">
      {plan.servicios.map((s) => (
        <li key={s.id_servicio} className="pc-incluye__item">
          <Check size={18} aria-hidden="true" className="pc-incluye__marca" />
          <span>{s.nombre}</span>
          <span className="pc-incluye__cantidad pc-numerico">{s.cantidad_incluida} {s.cantidad_incluida === 1 ? 'vez' : 'veces'}</span>
        </li>
      ))}
    </ul>
  )
}

const hoyISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Plan vigente de una mascota (misma regla que la API: Activa y sin pasar de fecha_fin). */
const esVigente = (s: Suscripcion) => s.estado === 'Activa' && s.fecha_fin.slice(0, 10) >= hoyISO()

const totalServicios = (p: Plan) => p.servicios.reduce((n, s) => n + s.cantidad_incluida, 0)

/** Equivalencias derivadas del precio: por servicio incluido y, si dura más de un mes, por mes. */
function Equivalencia({ plan }: { plan: Plan }) {
  const total = totalServicios(plan)
  const precio = Number(plan.precio)
  const partes = [
    total > 0 && `${dinero(precio / total)} por servicio`,
    plan.vigencia_dias > 31 && `${dinero((precio * 30) / plan.vigencia_dias)} al mes`,
  ].filter(Boolean)
  if (partes.length === 0) return null
  return <p className="pc-texto pc-plan__equivale pc-numerico">Equivale a {partes.join(', ')}</p>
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
function idRecomendado(ps: Plan[]): number | undefined {
  if (ps.length < 2) return undefined
  const porServicio = (p: Plan) => Number(p.precio) / Math.max(1, totalServicios(p))
  return [...ps].sort((a, b) => totalServicios(b) - totalServicios(a) || porServicio(a) - porServicio(b))[0].id_plan
}

export function ListaPlanes() {
  const planes = usePlanes()
  const subs = useSuscripciones()
  const mascotas = useMascotas()
  const vigentes = (subs.data ?? []).filter(esVigente)
  const nMascotas = mascotas.data?.length ?? 0
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Planes de bienestar" sub="Paga una vez y usa los servicios incluidos durante la vigencia." />
      <Consulta q={subs} filas={1}>
        {(ss) => ss.filter((s) => s.estado !== 'Cancelada').length > 0 && (
          <Seccion titulo="Tus planes">
            <ul className="pc-lista">
              {ss.filter((s) => s.estado !== 'Cancelada').map((s) => (
                <li key={s.id_suscripcion} className="pc-fila">
                  <span className="pc-fila__cuerpo">
                    <span className="pc-fila__titulo">{s.plan} para {s.mascota}</span>
                    <span className="pc-fila__meta"><span>Vigente hasta {fechaCorta(s.fecha_fin)}</span></span>
                  </span>
                  <ChipEstado estado={s.estado} />
                </li>
              ))}
            </ul>
          </Seccion>
        )}
      </Consulta>
      <Seccion titulo="Elige un plan">
        <Consulta q={planes}>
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
                  return (
                    <article key={p.id_plan} className={`pc-tarjeta pc-plan${destacado ? ' pc-plan--recomendado' : ''}`}>
                      <div className="pc-plan__cabeza">
                        <h3 className="pc-plan__nombre">{p.nombre}</h3>
                        {destacado && !actual && <Chip tono="info" icono={Star}>Recomendado</Chip>}
                        {conEste > 0 && <Chip tono="exito" icono={Check}>Plan actual{nMascotas > 1 ? ` (${conEste} de ${nMascotas} mascotas)` : ''}</Chip>}
                      </div>
                      <Precio plan={p} />
                      <Equivalencia plan={p} />
                      <p className="pc-texto pc-plan__descripcion">{p.descripcion}</p>
                      <hr className="pc-separador" />
                      <Incluye plan={p} />
                      {!actual && (
                        <BotonEnlace to={`/cliente/planes/${p.id_plan}`} variante={destacado ? 'primary' : 'secondary'} className="pc-tarjeta__pie">
                          {cambia ? 'Cambiar a este plan' : `Elegir ${p.nombre}`}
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
                    <span className="pc-fila__titulo">{p.plan} · {p.mascota}</span>
                    <span className="pc-fila__meta">
                      <span className="pc-numerico">{dinero(p.valor)}</span>
                      <span>{fechaCorta(p.fecha_actualizacion)}</span>
                      <span className="pc-numerico">{p.referencia}</span>
                    </span>
                  </span>
                  <ChipEstado estado={p.estado} />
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
      <Consulta q={plan} tituloError="Plan de bienestar" volver={{ to: '/cliente/planes', texto: 'Volver a planes' }}>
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
                  <Equivalencia plan={p} />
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
