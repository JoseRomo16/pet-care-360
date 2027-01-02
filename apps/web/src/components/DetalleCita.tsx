import type { ReactNode } from 'react'
import { Clock, MapPin, Navigation, Phone, Pill, Scissors, ShieldCheck, Stethoscope, TriangleAlert, UserRound } from 'lucide-react'
import { esEstetica, textosAtencion } from '../lib/atencion'
import { useAuth } from '../lib/auth-context'
import { usePerfil } from '../lib/perfil'
import type { CitaDetalle, Tratamiento } from '../lib/types'
import { edad, fechaCorta, fechaLarga, hora, NOMBRE_ESPECIE } from '../lib/format'
import { ChipEstado, ProgresoCita, Seccion } from './ui'
import { IconoEspecie } from './Filas'
import { EstadoEnCamino } from './Visita'
import { SeccionFormulas } from './Formulas'
import { estadoVisible, lugarDeVisita, urlMapa } from '../lib/citas'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const gradosC = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 })

/** Lo que se encontró en la consulta: solo lo que venga registrado. */
function valoracion(t: Tratamiento): [string, string][] {
  const temperatura = t.temperatura_c == null || t.temperatura_c === '' ? null : `${gradosC.format(Number(t.temperatura_c))}\u00a0°C`
  return ([['Motivo de la consulta', t.motivo], ['Temperatura', temperatura], ['Hallazgos', t.hallazgos], ['Diagnóstico', t.diagnostico]] as const)
    .flatMap(([etiqueta, valor]) => (valor ? [[etiqueta, valor]] : []))
}

/**
 * Información de seguridad de la mascota para quien entra a la casa (profesional y administrador): alergias y condiciones
 * médicas, siempre presentes. Sin nada registrado lo dice («Sin condiciones registradas»): así se distingue «no hay» de
 * «no lo vi». La API la envía aunque el cliente haya retirado la autorización de datos de la mascota.
 */
export function AlertaSalud({ mascota, variante = 'ficha' }: { mascota: CitaDetalle['mascota']; variante?: 'ficha' | 'lateral' }) {
  const libre = mascota.condiciones_medicas?.trim()
  // `null`: la API no las entrega para esta visita (cancelada o antigua). No se afirma «sin condiciones».
  if (mascota.condiciones === null && !libre) return null
  const lista = (tipo: 'alergia' | 'enfermedad') => (mascota.condiciones ?? []).filter((c) => c.tipo === tipo).map((c) => c.descripcion).join(', ')
  const alergias = lista('alergia')
  const enfermedades = lista('enfermedad')
  const condiciones = !!(libre || alergias || enfermedades)
  const perfil = [
    mascota.sexo === 'H' ? 'Hembra' : mascota.sexo === 'M' ? 'Macho' : null,
    edad(mascota.fecha_nacimiento ?? null),
    mascota.esterilizado === undefined ? null : mascota.esterilizado ? (mascota.sexo === 'H' ? 'Esterilizada' : 'Esterilizado') : 'Sin esterilizar',
  ].filter(Boolean).join(' · ')
  return (
    <div className={`pc-alerta-salud pc-alerta-salud--${variante}${condiciones ? ' pc-alerta-salud--hay' : ''}`} role="note"
      aria-label={`Salud de ${mascota.nombre}`}>
      {condiciones ? <TriangleAlert size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}
      <div className="pc-alerta-salud__texto">
        <strong>{condiciones ? 'Condiciones médicas' : 'Sin condiciones registradas'}</strong>
        {alergias && <span className="pc-alerta-salud__detalle">Alergias: {alergias}</span>}
        {enfermedades && <span className="pc-alerta-salud__detalle">Enfermedades: {enfermedades}</span>}
        {libre && <span className="pc-alerta-salud__detalle">{libre}</span>}
        {perfil && <span className="pc-alerta-salud__perfil">{perfil}</span>}
      </div>
    </div>
  )
}

/** Ficha de la cita compartida por los tres roles; cada rol añade sus acciones. */
export function FichaCita({ cita, children }: { cita: CitaDetalle; children?: ReactNode }) {
  const datosValoracion = cita.tratamiento ? valoracion(cita.tratamiento) : []
  // Del equipo, solo el veterinario lee fórmulas: al estilista la API le responde 404, así que ni se piden.
  const esPersonal = useAuth().usuario?.rol === 'Personal'
  const cargo = usePerfil(esPersonal).data?.ficha?.cargo
  const verFormulas = !esPersonal || cargo === 'Médico veterinario'
  const progreso = <ProgresoCita estado={cita.estado} enCamino={!!cita.en_camino_desde} sinProgramar={cita.cancelada_por_pago} />
  // El aviso «en camino» es para quien espera en casa; el profesional lo gestiona en su barra.
  const enCamino = cita.estado === 'Confirmada' && cita.en_camino_desde && cita.llegada_estimada && (
    <EstadoEnCamino profesional={cita.personal.nombre} desde={cita.en_camino_desde} llegada={cita.llegada_estimada}
      fecha={cita.fecha} horaInicio={cita.hora_inicio} />
  )
  const datos = (
    <dl className="pc-datos">
      <dt><Clock size={16} role="img" aria-label="Cuándo" /></dt>
      <dd>{mayus(fechaLarga(cita.fecha))}, {hora(cita.hora_inicio)} a {hora(cita.hora_fin)}</dd>
      <dt><MapPin size={16} role="img" aria-label="Dirección" /></dt>
      <dd data-testid="lugar-visita">{lugarDeVisita(cita)}</dd>
      {cita.cliente && (
        <>
          <dt><UserRound size={16} role="img" aria-label="Propietario" /></dt>
          <dd>{cita.cliente.nombres} {cita.cliente.apellidos}, <span className="pc-numerico">{cita.cliente.telefono}</span></dd>
        </>
      )}
    </dl>
  )
  // Acciones de contacto: solo para quien va a la casa (el Cliente ya está en ella).
  const contacto = cita.cliente && (
    <div className="pc-acciones-contacto">
      {cita.direccion_atencion && (
        <a className="pc-btn pc-btn--secondary" href={urlMapa(cita)} target="_blank" rel="noopener noreferrer">
          <Navigation size={18} aria-hidden="true" />Cómo llegar<span className="pc-sr"> (abre Google Maps en otra pestaña)</span>
        </a>
      )}
      {cita.cliente.telefono && (
        <a className="pc-btn pc-btn--secondary" href={`tel:${cita.cliente.telefono.replace(/[^\d+]/g, '')}`}>
          <Phone size={18} aria-hidden="true" />Llamar<span className="pc-sr"> a {cita.cliente.nombres}</span>
        </a>
      )}
    </div>
  )
  return (
    <>
      <div className="pc-tarjeta">
        <div className="pc-tarjeta__cabeza">
          <span className="pc-avatar"><IconoEspecie especie={cita.mascota.especie} /></span>
          <div className="pc-tarjeta__cabeza-texto">
            <div className="pc-tarjeta__titulo">{cita.mascota.nombre}</div>
            <div className="pc-tarjeta__meta">{cita.mascota.raza ?? NOMBRE_ESPECIE[cita.mascota.especie]}</div>
          </div>
          <ChipEstado estado={estadoVisible(cita)} />
        </div>
        {/* Quien entra a la casa ve primero lo que puede poner en riesgo a la mascota. */}
        {cita.cliente && <AlertaSalud mascota={cita.mascota} />}
        {/* Quien va a la casa necesita cuándo, dónde y cómo llamar sin desplazarse (B1): van antes de la línea de avance. */}
        {cita.cliente ? <>{datos}{contacto}{progreso}</> : <>{progreso}{enCamino}<hr className="pc-separador" />{datos}</>}
        {cita.observaciones && (
          <p className="pc-nota">
            <strong>Indicaciones: </strong>{cita.observaciones}
          </p>
        )}
      </div>

      {cita.tratamiento && (
        <Seccion titulo={textosAtencion(cita.categoria).registrado}>
          <div className="pc-tarjeta">
            <div className="pc-tarjeta__cabeza">
              {esEstetica(cita.categoria)
                ? <Scissors size={20} aria-hidden="true" className="pc-tarjeta__icono" />
                : <Stethoscope size={20} aria-hidden="true" className="pc-tarjeta__icono" />}
              <span className="pc-tarjeta__titulo">{cita.tratamiento.tipo_tratamiento}</span>
            </div>
            <p className="pc-texto">{cita.tratamiento.descripcion}</p>
            {datosValoracion.length > 0 && (
              <dl className="pc-tratamiento__datos">
                {datosValoracion.map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd>{valor}</dd></div>)}
              </dl>
            )}
            <dl className="pc-datos">
              {cita.tratamiento.medicamentos && (<><dt><Pill size={16} role="img" aria-label={esEstetica(cita.categoria) ? 'Productos usados' : 'Medicamentos'} /></dt>
                <dd>{cita.tratamiento.medicamentos}{cita.tratamiento.dosis ? `, ${cita.tratamiento.dosis}` : ''}</dd></>)}
              {cita.tratamiento.recomendaciones && (<><dt>{esEstetica(cita.categoria) ? 'Observaciones' : 'Recomendaciones'}</dt><dd>{cita.tratamiento.recomendaciones}</dd></>)}
              {cita.tratamiento.proximo_control && (<><dt>{textosAtencion(cita.categoria).proximo}</dt><dd>{fechaCorta(cita.tratamiento.proximo_control)}</dd></>)}
            </dl>
          </div>
        </Seccion>
      )}

      {verFormulas && <SeccionFormulas idMascota={cita.id_mascota} idCita={cita.id_cita} titulo="Fórmula" />}

      {children}

    </>
  )
}
