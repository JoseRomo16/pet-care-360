import { CalendarDays, CalendarPlus, ChevronRight, PawPrint, Plus, Syringe, Tag } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '../../lib/auth-context'
import { useCita, useCitas, useMascotas, useServicios, useVacunasPendientes } from '../../lib/queries'
import { edad, fechaCorta, fechaFila, hora, NOMBRE_ESPECIE, nombreCorto } from '../../lib/format'
import { estadoVisible, lugarDeVisita, proximas } from '../../lib/citas'
import type { Cita, Mascota } from '../../lib/types'
import { Accesos, Alerta, Avatar, BotonEnlace, Cargando, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { Visita } from '../../components/Visita'
import { IconoEspecie } from '../../components/Filas'
import { FilaCitaCliente } from './Citas'
import { SugerenciaInstalar } from '../../components/InstalarApp'

/** Próxima visita: los datos de la lista se muestran de inmediato; el oficio del profesional llega con el detalle. */
function ProximaVisita({ cita }: { cita: Cita }) {
  // Con la visita confirmada y de hoy, el detalle se refresca cada minuto para traer el aviso «en camino».
  const detalle = useCita(cita.id_cita, { vivo: true })
  const c = detalle.data ?? cita
  const enCamino = c.estado === 'Confirmada' && c.en_camino_desde && c.llegada_estimada
    ? { profesional: cita.personal, desde: c.en_camino_desde, llegada: c.llegada_estimada }
    : undefined
  return (
    <Visita to={`/cliente/citas/${cita.id_cita}`} fecha={cita.fecha} horaInicio={cita.hora_inicio}
      titulo={`${cita.servicio} para ${cita.mascota}`} detalle={`Te atiende ${cita.personal}`}
      direccion={lugarDeVisita(cita)} estado={estadoVisible(c)} accion="Ver detalles" enCamino={enCamino}
      profesional={{ nombre: cita.personal, oficio: detalle.data?.personal.cargo }} />
  )
}

/**
 * Fila de mascota: quién es y cuándo la visitan. Si su próxima visita ya es la tarjeta de arriba,
 * se muestra la siguiente (`yaArriba` indica que la anterior está en la tarjeta).
 */
function FilaMascota({ m, siguiente, yaArriba }: { m: Mascota; siguiente?: Cita; yaArriba?: boolean }) {
  const sobre = [m.raza ?? NOMBRE_ESPECIE[m.especie], edad(m.fecha_nacimiento)].filter(Boolean).join(', ')
  return (
    <li>
      <Link to={`/cliente/mascotas/${m.id_mascota}`} className="pc-fila">
        <Avatar><IconoEspecie especie={m.especie} /></Avatar>
        <span className="pc-fila__cuerpo">
          <span className="pc-fila__titulo">{m.nombre}</span>
          <span className="pc-fila__meta"><span>{sobre}</span></span>
          {siguiente ? (
            <span className="pc-mascota-proxima">
              <CalendarDays size={14} aria-hidden="true" />
              <span><strong>{siguiente.servicio}</strong>, {fechaFila(siguiente.fecha)}, <span className="pc-numerico">{hora(siguiente.hora_inicio)}</span></span>
            </span>
          ) : (
            <span className="pc-mascota-proxima pc-mascota-proxima--sin">{yaArriba ? 'Sin más visitas programadas' : 'Sin visitas programadas'}</span>
          )}
        </span>
        <span className="pc-fila__fin"><ChevronRight size={18} aria-hidden="true" /></span>
      </Link>
    </li>
  )
}

/**
 * Una tarjeta por mascota con vacunas vencidas (QA P2-8). El botón abre «Programar cita» con la mascota y el servicio de vacunación
 * ya elegidos; si el catálogo no tiene un servicio de vacunación atendible, solo con la mascota.
 */
function VacunasVencidas() {
  const pendientes = useVacunasPendientes()
  const servicios = useServicios()
  const vacunacion = servicios.data?.find((s) => /vacun/i.test(s.nombre) && s.atendible !== false)
  if (!pendientes.data?.length) return null
  const porMascota = new Map<number, { nombre: string; vacunas: { vacuna: string; proxima: string | null }[] }>()
  for (const v of pendientes.data) {
    const m = porMascota.get(v.id_mascota) ?? { nombre: v.mascota, vacunas: [] }
    m.vacunas.push({ vacuna: v.vacuna, proxima: v.proxima })
    porMascota.set(v.id_mascota, m)
  }
  return (
    <div className="pc-inicio__vacunas">
      {[...porMascota].map(([id, m]) => (
        <Alerta key={id} tipo="aviso">
          <div className="pc-alerta__cuerpo">
            <strong>{m.nombre} tiene {m.vacunas.length === 1 ? 'una vacuna vencida' : `${m.vacunas.length} vacunas vencidas`}</strong>
            <p>{m.vacunas.map((v) => (v.proxima ? `${v.vacuna} (venció el ${fechaCorta(v.proxima)})` : v.vacuna)).join(' · ')}</p>
            <BotonEnlace to={`/cliente/agendar?mascota=${id}${vacunacion ? `&servicio=${vacunacion.id_servicio}` : ''}`} icono={Syringe} variante="secondary">
              Programar vacunación<span className="pc-sr"> de {m.nombre}</span>
            </BotonEnlace>
          </div>
        </Alerta>
      ))}
    </div>
  )
}

const ACCESOS = [
  { to: '/cliente/agendar', texto: 'Programar cita', icono: CalendarPlus },
  { to: '/cliente/mascotas', texto: 'Mis mascotas', icono: PawPrint },
  { to: '/cliente/planes', texto: 'Planes', icono: Tag },
]

export default function Inicio() {
  const { usuario } = useAuth()
  const citas = useCitas()
  const mascotas = useMascotas()
  const lista = proximas(citas.data ?? [])
  const [primera, ...resto] = lista
  const sinMascotas = mascotas.data?.length === 0

  return (
    <div className="pc-pantalla">
      <Encabezado titulo={`Hola, ${nombreCorto(usuario?.nombres ?? '')}`} />
      <VacunasVencidas />

      {/* Móvil: visita, accesos, mascotas, después (orden del DOM). Escritorio: visita y «Después» a la
          izquierda; accesos y mascotas en la columna lateral. */}
      <div className="pc-inicio">
        <div className="pc-inicio__visita">
          <Seccion titulo="Próxima visita">
            {citas.isPending ? <Cargando filas={2} etiqueta="Cargando tu próxima visita" /> : primera ? (
              <ProximaVisita cita={primera} />
            ) : (
              // Sin mascotas aún no se puede agendar: la acción es registrar la primera (QA P3-3), que es lo que sigue.
              <Vacio icono={CalendarDays} nivel="h3" titulo="No tienes visitas programadas"
                texto={sinMascotas ? 'Primero registra a tu mascota; después podrás agendar una consulta, vacuna o baño y el profesional irá hasta tu casa.'
                  : 'Agenda una consulta, vacuna o baño y el profesional irá hasta tu casa.'}
                accion={sinMascotas
                  ? <BotonEnlace to="/cliente/mascotas/nueva" icono={PawPrint}>Registra tu primera mascota</BotonEnlace>
                  : <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar cita</BotonEnlace>} />
            )}
          </Seccion>
        </div>

        <div className="pc-inicio__lateral">
          <Accesos items={ACCESOS} />

          <Seccion titulo="Tus mascotas"
            accion={!sinMascotas && <Link to="/cliente/mascotas" className="pc-enlace-seccion">Ver todas<span className="pc-sr"> las mascotas</span></Link>}>
            <Consulta q={mascotas} filas={1}>
              {(ms) => ms.length === 0 ? (
                <Vacio icono={PawPrint} nivel="h3" titulo="Registra tu primera mascota"
                  texto="Necesitamos sus datos para agendar citas y guardar su historial."
                  accion={<BotonEnlace to="/cliente/mascotas/nueva" variante="secondary">Registrar mascota</BotonEnlace>} />
              ) : (
                <ul className="pc-lista">
                  {ms.map((m) => (
                    <FilaMascota key={m.id_mascota} m={m} yaArriba={primera?.id_mascota === m.id_mascota}
                      siguiente={resto.find((c) => c.id_mascota === m.id_mascota)} />
                  ))}
                  <li>
                    <Link to="/cliente/mascotas/nueva" className="pc-fila pc-fila-agregar">
                      <span className="pc-fila-agregar__icono"><Plus size={20} aria-hidden="true" /></span>
                      <span className="pc-fila__cuerpo"><span className="pc-fila-agregar__texto">Registrar otra mascota</span></span>
                    </Link>
                  </li>
                </ul>
              )}
            </Consulta>
          </Seccion>
        </div>

        {resto.length > 0 && (
          <div className="pc-inicio__despues">
            <Seccion titulo="Después" accion={<Link to="/cliente/citas" className="pc-enlace-seccion">Ver todas<span className="pc-sr"> las citas</span></Link>}>
              <ul className="pc-lista">{resto.slice(0, 3).map((c) => <FilaCitaCliente key={c.id_cita} cita={c} />)}</ul>
            </Seccion>
          </div>
        )}
      </div>
      <SugerenciaInstalar />
    </div>
  )
}
