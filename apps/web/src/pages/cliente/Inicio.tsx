import { CalendarDays, CalendarPlus, PawPrint, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '../../lib/auth-context'
import { useCitas, useMascotas } from '../../lib/queries'
import { edad, fechaLarga, nombreCorto } from '../../lib/format'
import { proximas } from '../../lib/citas'
import type { Cita, Mascota } from '../../lib/types'
import { BotonEnlace, Cargando, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { Visita } from '../../components/Visita'
import { FilaCita, IconoEspecie } from '../../components/Filas'

/** Tarjeta compacta de mascota: quién es y cuándo la visitan. */
function MascotaMini({ m, siguiente }: { m: Mascota; siguiente?: Cita }) {
  const sobre = [edad(m.fecha_nacimiento), m.raza ?? m.especie].filter(Boolean).join(', ')
  return (
    <li>
      <Link to={`/cliente/mascotas/${m.id_mascota}`} className="pc-mascota-mini">
        <span className="pc-avatar"><IconoEspecie especie={m.especie} /></span>
        <span className="pc-mascota-mini__nombre">{m.nombre}</span>
        <span className="pc-mascota-mini__meta">{sobre}</span>
        <span className="pc-mascota-mini__visita">
          {siguiente ? `Próxima visita ${fechaLarga(siguiente.fecha)}` : 'Sin visitas programadas'}
        </span>
      </Link>
    </li>
  )
}

export default function Inicio() {
  const { usuario } = useAuth()
  const citas = useCitas()
  const mascotas = useMascotas()
  const lista = proximas(citas.data ?? [])
  const [primera, ...resto] = lista
  const sinMascotas = mascotas.data?.length === 0

  return (
    <div className="pc-pantalla">
      <Encabezado titulo={`Hola, ${nombreCorto(usuario?.nombres ?? '')}`} sub="Esto es lo que viene para tus mascotas." />

      {citas.isPending ? <Cargando filas={1} /> : primera ? (
        <div className="pc-inicio__visita">
          <Visita to={`/cliente/citas/${primera.id_cita}`} fecha={primera.fecha} horaInicio={primera.hora_inicio}
            titulo={`${primera.servicio} para ${primera.mascota}`} detalle={`Te atiende ${primera.personal}`}
            direccion={primera.direccion_atencion} />
          <BotonEnlace to="/cliente/agendar" icono={CalendarPlus} className="pc-inicio__programar">Programar otra cita</BotonEnlace>
        </div>
      ) : (
        // Sin mascotas, la acción útil es registrarla (más abajo); aquí no se duplica.
        <Vacio icono={CalendarDays} titulo="No tienes visitas programadas"
          texto="Agenda una consulta, vacuna o baño y el profesional irá hasta tu casa."
          accion={sinMascotas ? undefined : <BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar cita</BotonEnlace>} />
      )}

      <Seccion titulo="Tus mascotas"
        accion={!sinMascotas && <Link to="/cliente/mascotas" className="pc-enlace-seccion">Ver todas<span className="pc-sr"> las mascotas</span></Link>}>
        <Consulta q={mascotas} filas={1}>
          {(ms) => ms.length === 0 ? (
            <Vacio icono={PawPrint} nivel="h3" titulo="Registra tu primera mascota"
              texto="Necesitamos sus datos para agendar citas y guardar su historial."
              accion={<BotonEnlace to="/cliente/mascotas/nueva" variante={primera ? 'secondary' : 'primary'}>Registrar mascota</BotonEnlace>} />
          ) : (
            <ul className="pc-mascotas-tira">
              {ms.map((m) => <MascotaMini key={m.id_mascota} m={m} siguiente={lista.find((c) => c.id_mascota === m.id_mascota)} />)}
              <li>
                <Link to="/cliente/mascotas/nueva" className="pc-mascota-mini pc-mascota-mini--nueva">
                  <span className="pc-mascota-mini__mas"><Plus size={22} aria-hidden="true" /></span>
                  <span className="pc-mascota-mini__nombre">Registrar mascota</span>
                </Link>
              </li>
            </ul>
          )}
        </Consulta>
      </Seccion>

      {resto.length > 0 && (
        <Seccion titulo="Después" accion={<Link to="/cliente/citas" className="pc-enlace-seccion">Ver todas<span className="pc-sr"> las citas</span></Link>}>
          <ul className="pc-lista">{resto.slice(0, 3).map((c) => <FilaCita key={c.id_cita} cita={c} to={`/cliente/citas/${c.id_cita}`} />)}</ul>
        </Seccion>
      )}
    </div>
  )
}
