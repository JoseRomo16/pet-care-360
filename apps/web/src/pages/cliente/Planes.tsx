import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { ArrowLeft, Banknote, Building2, CalendarPlus, Check, CheckCircle2, CreditCard, Receipt, Star, Wallet, type LucideIcon } from 'lucide-react'
import { useContratarPlan, useMascotas, usePlan, usePlanes, useSuscripciones } from '../../lib/queries'
import { usePerfil } from '../../lib/perfil'
import { dinero, fechaCorta } from '../../lib/format'
import type { Contratacion, MedioPago, Plan } from '../../lib/types'
import { Alerta, AlertaError, Avatar, Boton, BotonEnlace, Chip, ChipEstado, Datos, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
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
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Planes de bienestar" sub="Paga una vez y usa los servicios incluidos durante la vigencia." />
      <Consulta q={subs} filas={1}>
        {(ss) => ss.length > 0 && (
          <Seccion titulo="Tus planes">
            <ul className="pc-lista">
              {ss.map((s) => (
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
                  return (
                    <article key={p.id_plan} className={`pc-tarjeta pc-plan${destacado ? ' pc-plan--recomendado' : ''}`}>
                      <div className="pc-plan__cabeza">
                        <h3 className="pc-plan__nombre">{p.nombre}</h3>
                        {destacado && <Chip tono="info" icono={Star}>Recomendado</Chip>}
                      </div>
                      <Precio plan={p} />
                      <Equivalencia plan={p} />
                      <p className="pc-texto pc-plan__descripcion">{p.descripcion}</p>
                      <hr className="pc-separador" />
                      <Incluye plan={p} />
                      <BotonEnlace to={`/cliente/planes/${p.id_plan}`} variante={destacado ? 'primary' : 'secondary'} className="pc-tarjeta__pie">
                        Elegir {p.nombre}
                      </BotonEnlace>
                    </article>
                  )
                })}
              </div>
            )
          }}
        </Consulta>
      </Seccion>
    </div>
  )
}

const MEDIOS: { valor: MedioPago; texto: string; icono: LucideIcon }[] = [
  { valor: 'Tarjeta', texto: 'Tarjeta débito o crédito', icono: CreditCard },
  { valor: 'PSE', texto: 'PSE (transferencia bancaria)', icono: Building2 },
  { valor: 'Efectivo', texto: 'Efectivo', icono: Banknote },
  { valor: 'Otro', texto: 'Otro medio', icono: Wallet },
]

function Comprobante({ c, plan, mascota }: { c: Contratacion; plan: Plan; mascota: string }) {
  useEffect(() => { document.title = 'Plan activado · PetCare 360°' }, [])
  return (
    <div className="pc-pantalla">
      <div className="pc-comprobante">
        <div className="pc-comprobante__icono">
          <CheckCircle2 size={28} aria-hidden="true" />
        </div>
        <h1 className="pc-comprobante__titulo">Plan activado</h1>
        <p className="pc-texto pc-muted">{plan.nombre} ya cubre a {mascota}.</p>
      </div>
      <Seccion titulo="Comprobante de pago">
        <div className="pc-tarjeta pc-datos-en-linea pc-comprobante__datos">
          <Datos items={[
            { etiqueta: 'Referencia', valor: `PC-${String(c.pago.id_pago).padStart(6, '0')}` },
            { etiqueta: 'Valor', valor: <strong>{dinero(c.pago.valor)}</strong> },
            { etiqueta: 'Medio', valor: c.pago.medio_pago },
            { etiqueta: 'Estado', valor: <ChipEstado estado={c.pago.estado} /> },
            { etiqueta: 'Vigencia', valor: `${fechaCorta(c.suscripcion.fecha_inicio)} a ${fechaCorta(c.suscripcion.fecha_fin)}` },
          ]} />
        </div>
      </Seccion>
      <div className="pc-acciones">
        <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar una cita</BotonEnlace>
        <BotonEnlace to="/cliente/planes" variante="secondary" icono={ArrowLeft}>Volver a planes</BotonEnlace>
      </div>
    </div>
  )
}

/** Contratación (CU-01): mascota, medio de pago, pagar y activar, comprobante. */
export function DetallePlan() {
  const id = Number(useParams().id)
  const plan = usePlan(id)
  const mascotas = useMascotas()
  const contratar = useContratarPlan()
  const avisar = useAviso()
  const [idElegida, setIdElegida] = useState<number>()
  const [medioElegido, setMedio] = useState<MedioPago>()
  const preferido = usePerfil().data?.preferencias.medio_pago_preferido
  const medio: MedioPago = medioElegido ?? preferido ?? 'Tarjeta'
  // Con una sola mascota activa queda seleccionada.
  const idMascota = idElegida ?? (mascotas.data?.length === 1 ? mascotas.data[0].id_mascota : undefined)

  if (contratar.data && plan.data) {
    const nombre = mascotas.data?.find((m) => m.id_mascota === idMascota)?.nombre ?? 'tu mascota'
    return <Comprobante c={contratar.data} plan={plan.data} mascota={nombre} />
  }

  return (
    <div className="pc-pantalla">
      <Consulta q={plan} volver={{ to: '/cliente/planes', texto: 'Volver a planes' }}>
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
                        {ms.map((m) => (
                          <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota} onClick={() => setIdElegida(m.id_mascota)}>
                            <Avatar><IconoEspecie especie={m.especie} /></Avatar>
                            <span className="pc-opcion__texto"><span className="pc-opcion__titulo">{m.nombre}</span></span>
                            {idMascota === m.id_mascota && <Check className="pc-opcion__marca" size={22} aria-hidden="true" />}
                          </button>
                        ))}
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
                  <Alerta>Pago de demostración: no se realiza ningún cobro real.</Alerta>
                </Seccion>
                <AlertaError error={contratar.error} titulo="No se pudo contratar" />
                <div className="pc-barra-accion">
                  <Boton bloque disabled={!idMascota} cargando={contratar.isPending}
                    onClick={() => idMascota && contratar.mutate({ id_mascota: idMascota, id_plan: id, medio_pago: medio }, {
                      onSuccess: () => avisar('Plan activado'),
                    })}>
                    Pagar {dinero(p.precio)} y activar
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
