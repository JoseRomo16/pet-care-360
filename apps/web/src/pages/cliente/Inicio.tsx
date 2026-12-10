import { CalendarPlus, PawPrint, Tags, CalendarDays, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '../../lib/auth-context'
import { useCitas, useMascotas } from '../../lib/queries'
import { nombreCorto } from '../../lib/format'
import { proximas } from '../../lib/citas'
import { BotonEnlace, Cargando, Consulta, Encabezado, Seccion, Vacio } from '../../components/ui'
import { Visita } from '../../components/Visita'
import { FilaCita, IconoEspecie } from '../../components/Filas'

function Acceso({ to, icono: Icono, texto, principal }: { to: string; icono: LucideIcon; texto: string; principal?: boolean }) {
  return (
    <Link to={to} className={`pc-acceso${principal ? ' pc-acceso--principal' : ''}`}>
      <span className="pc-acceso__icono"><Icono size={22} aria-hidden="true" /></span>{texto}
    </Link>
  )
}

export default function Inicio() {
  const { usuario } = useAuth()
  const citas = useCitas()
  const mascotas = useMascotas()
  const lista = proximas(citas.data ?? [])
  const [primera, ...resto] = lista

  return (
    <div className="pc-pantalla">
      <Encabezado titulo={`Hola, ${nombreCorto(usuario?.nombres ?? '')}`} sub="Esto es lo que viene para tus mascotas." />

      {citas.isPending ? <Cargando filas={1} /> : primera ? (
        <Visita to={`/cliente/citas/${primera.id_cita}`} fecha={primera.fecha} horaInicio={primera.hora_inicio}
          titulo={`${primera.servicio} para ${primera.mascota}`} detalle={`Te atiende ${primera.personal}`}
          direccion={primera.direccion_atencion} />
      ) : (
        <Vacio icono={CalendarDays} titulo="No tienes visitas programadas"
          texto="Agenda una consulta, vacuna o baño y el profesional irá hasta tu casa."
          accion={<BotonEnlace to="/cliente/agendar" icono={CalendarPlus}>Programar cita</BotonEnlace>} />
      )}

      <div className="pc-accesos">
        <Acceso to="/cliente/agendar" icono={CalendarPlus} texto="Programar cita" principal />
        <Acceso to="/cliente/mascotas/nueva" icono={PawPrint} texto="Registrar mascota" />
        <Acceso to="/cliente/planes" icono={Tags} texto="Ver planes" />
        <Acceso to="/cliente/citas" icono={CalendarDays} texto="Mis citas" />
      </div>

      {resto.length > 0 && (
        <Seccion titulo="Después" accion={<Link to="/cliente/citas">Ver todas</Link>}>
          <ul className="pc-lista">{resto.slice(0, 3).map((c) => <FilaCita key={c.id_cita} cita={c} to={`/cliente/citas/${c.id_cita}`} />)}</ul>
        </Seccion>
      )}

      <Seccion titulo="Tus mascotas" accion={<Link to="/cliente/mascotas">Ver todas</Link>}>
        <Consulta q={mascotas} filas={2}>
          {(ms) => ms.length === 0 ? (
            <Vacio icono={PawPrint} titulo="Registra tu primera mascota" texto="Necesitamos sus datos para agendar citas y guardar su historial."
              accion={<BotonEnlace to="/cliente/mascotas/nueva">Registrar mascota</BotonEnlace>} />
          ) : (
            <ul className="pc-lista">
              {ms.map((m) => (
                <li key={m.id_mascota}>
                  <Link to={`/cliente/mascotas/${m.id_mascota}`} className="pc-fila">
                    <span className="pc-avatar"><IconoEspecie especie={m.especie} /></span>
                    <span className="pc-fila__cuerpo">
                      <span className="pc-fila__titulo">{m.nombre}</span>
                      <span className="pc-fila__meta"><span>{m.raza ?? m.especie}</span></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Consulta>
      </Seccion>
    </div>
  )
}
