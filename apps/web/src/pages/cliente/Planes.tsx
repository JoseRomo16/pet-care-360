import { useState } from 'react'
import { useParams } from 'react-router'
import { Banknote, Building2, Check, CheckCircle2, CreditCard, Receipt, Wallet, type LucideIcon } from 'lucide-react'
import { useContratarPlan, useMascotas, usePlan, usePlanes, useSuscripciones } from '../../lib/queries'
import { dinero, fechaCorta } from '../../lib/format'
import type { Contratacion, MedioPago, Plan } from '../../lib/types'
import { Alerta, AlertaError, Boton, BotonEnlace, ChipEstado, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { useAviso } from '../../components/aviso-context'
import { IconoEspecie } from '../../components/Filas'

function Incluye({ plan }: { plan: Plan }) {
  if (plan.servicios.length === 0) return null
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 'var(--pc-space-2)' }}>
      {plan.servicios.map((s) => (
        <li key={s.id_servicio} style={{ display: 'flex', gap: 'var(--pc-space-2)', alignItems: 'flex-start' }}>
          <Check size={18} aria-hidden="true" style={{ color: 'var(--pc-color-success)', flex: 'none', marginTop: 3 }} />
          <span>{s.cantidad_incluida} × {s.nombre}</span>
        </li>
      ))}
    </ul>
  )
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
      <Consulta q={planes}>
        {(ps) => ps.length === 0 ? <Vacio icono={Receipt} titulo="No hay planes disponibles por ahora" /> : (
          <div style={{ display: 'grid', gap: 'var(--pc-space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {ps.map((p) => (
              <article key={p.id_plan} className="pc-tarjeta">
                <h2 className="pc-tarjeta__titulo" style={{ font: 'var(--pc-text-h2)' }}>{p.nombre}</h2>
                <div><span className="pc-precio">{dinero(p.precio)}</span> <span className="pc-muted">por {p.vigencia_dias} días</span></div>
                <p className="pc-muted" style={{ margin: 0 }}>{p.descripcion}</p>
                <Incluye plan={p} />
                <BotonEnlace to={`/cliente/planes/${p.id_plan}`} variante="secondary">Elegir {p.nombre}</BotonEnlace>
              </article>
            ))}
          </div>
        )}
      </Consulta>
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
  return (
    <div className="pc-pantalla">
      <div className="pc-vacio" style={{ borderStyle: 'solid', borderColor: 'var(--pc-color-border)', background: 'var(--pc-color-bg-elevated)' }}>
        <div className="pc-vacio__icono" style={{ background: 'var(--pc-tint-success)', color: 'var(--pc-color-success)' }}>
          <CheckCircle2 size={28} aria-hidden="true" />
        </div>
        <h1 className="pc-vacio__titulo" style={{ font: 'var(--pc-text-h1)' }}>Plan activado</h1>
        <p className="pc-vacio__texto">{plan.nombre} ya cubre a {mascota}.</p>
      </div>
      <Seccion titulo="Comprobante de pago">
        <div className="pc-tarjeta">
          <dl className="pc-datos">
            <dt>Referencia</dt><dd style={{ fontVariantNumeric: 'tabular-nums' }}>PC-{String(c.pago.id_pago).padStart(6, '0')}</dd>
            <dt>Valor</dt><dd><strong>{dinero(c.pago.valor)}</strong></dd>
            <dt>Medio</dt><dd>{c.pago.medio_pago}</dd>
            <dt>Estado</dt><dd><ChipEstado estado={c.pago.estado} /></dd>
            <dt>Vigencia</dt><dd>{fechaCorta(c.suscripcion.fecha_inicio)} a {fechaCorta(c.suscripcion.fecha_fin)}</dd>
          </dl>
        </div>
      </Seccion>
      <BotonEnlace to="/cliente/agendar" bloque>Programar una cita</BotonEnlace>
      <BotonEnlace to="/cliente/planes" variante="secondary" bloque>Volver a planes</BotonEnlace>
    </div>
  )
}

/** Contratación (CU-01): mascota → medio de pago → pagar y activar → comprobante. */
export function DetallePlan() {
  const id = Number(useParams().id)
  const plan = usePlan(id)
  const mascotas = useMascotas()
  const contratar = useContratarPlan()
  const avisar = useAviso()
  const [idMascota, setIdMascota] = useState<number>()
  const [medio, setMedio] = useState<MedioPago>('Tarjeta')

  if (contratar.data && plan.data) {
    const nombre = mascotas.data?.find((m) => m.id_mascota === idMascota)?.nombre ?? 'tu mascota'
    return <Comprobante c={contratar.data} plan={plan.data} mascota={nombre} />
  }

  return (
    <div className="pc-pantalla">
      <Consulta q={plan}>
        {(p) => (
          <>
            <Encabezado titulo={p.nombre} volver={{ to: '/cliente/planes', texto: 'Planes' }} sub={p.descripcion} />
            <div className="pc-tarjeta">
              <div><span className="pc-precio">{dinero(p.precio)}</span> <span className="pc-muted">por {p.vigencia_dias} días</span></div>
              <Incluye plan={p} />
            </div>
            <Seccion titulo="¿Para qué mascota?">
              <Consulta q={mascotas} filas={2}>
                {(ms) => ms.length === 0 ? (
                  <Vacio icono={Receipt} titulo="Registra una mascota para contratar"
                    accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
                ) : (
                  <div className="pc-opciones pc-opciones--2">
                    {ms.map((m) => (
                      <button key={m.id_mascota} type="button" className="pc-opcion" aria-pressed={idMascota === m.id_mascota} onClick={() => setIdMascota(m.id_mascota)}>
                        <span className="pc-avatar"><IconoEspecie especie={m.especie} /></span>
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
                    <Icono size={22} aria-hidden="true" style={{ color: 'var(--pc-navy)', flex: 'none' }} />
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
          </>
        )}
      </Consulta>
    </div>
  )
}
