import type { ReactNode } from 'react'
import { Clock, MapPin, Navigation, Phone, Pill, Scissors, Stethoscope, UserRound } from 'lucide-react'
import { esEstetica, textosAtencion } from '../lib/atencion'
import type { CitaDetalle } from '../lib/types'
import { fechaCorta, fechaLarga, hora } from '../lib/format'
import { ChipEstado, ProgresoCita, Seccion } from './ui'
import { IconoEspecie } from './Filas'
import { EstadoEnCamino } from './Visita'
import { estadoVisible } from '../lib/citas'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Búsqueda en Google Maps (la cita no trae ciudad: se acota a Colombia). */
const urlMapa = (direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${direccion}, Colombia`)}`

/** Ficha de la cita compartida por los tres roles; cada rol añade sus acciones. */
export function FichaCita({ cita, children }: { cita: CitaDetalle; children?: ReactNode }) {
  return (
    <>
      <div className="pc-tarjeta">
        <div className="pc-tarjeta__cabeza">
          <span className="pc-avatar"><IconoEspecie especie={cita.mascota.especie} /></span>
          <div className="pc-tarjeta__cabeza-texto">
            <div className="pc-tarjeta__titulo">{cita.mascota.nombre}</div>
            <div className="pc-tarjeta__meta">{cita.mascota.raza ?? cita.mascota.especie}</div>
          </div>
          <ChipEstado estado={estadoVisible(cita)} />
        </div>
        <ProgresoCita estado={cita.estado} enCamino={!!cita.en_camino_desde} />
        {/* El aviso «en camino» es para quien espera en casa; el profesional lo gestiona en su panel. */}
        {!cita.cliente && cita.estado === 'Confirmada' && cita.en_camino_desde && cita.llegada_estimada && (
          <EstadoEnCamino profesional={cita.personal.nombre} desde={cita.en_camino_desde} llegada={cita.llegada_estimada}
            fecha={cita.fecha} horaInicio={cita.hora_inicio} />
        )}
        <hr className="pc-separador" />
        <dl className="pc-datos">
          <dt><Clock size={16} role="img" aria-label="Cuándo" /></dt>
          <dd>{mayus(fechaLarga(cita.fecha))}, {hora(cita.hora_inicio)} a {hora(cita.hora_fin)}</dd>
          <dt><MapPin size={16} role="img" aria-label="Dirección" /></dt>
          <dd>{cita.direccion_atencion}</dd>
          {cita.cliente && (
            <>
              <dt><UserRound size={16} role="img" aria-label="Propietario" /></dt>
              <dd>{cita.cliente.nombres} {cita.cliente.apellidos}, <span className="pc-numerico">{cita.cliente.telefono}</span></dd>
            </>
          )}
        </dl>
        {/* Acciones de contacto: solo para quien va a la casa (el Cliente ya está en ella). */}
        {cita.cliente && (
          <div className="pc-acciones-contacto">
            {cita.direccion_atencion && (
              <a className="pc-btn pc-btn--secondary" href={urlMapa(cita.direccion_atencion)} target="_blank" rel="noopener noreferrer">
                <Navigation size={18} aria-hidden="true" />Cómo llegar<span className="pc-sr"> (abre Google Maps en otra pestaña)</span>
              </a>
            )}
            {cita.cliente.telefono && (
              <a className="pc-btn pc-btn--secondary" href={`tel:${cita.cliente.telefono.replace(/[^\d+]/g, '')}`}>
                <Phone size={18} aria-hidden="true" />Llamar<span className="pc-sr"> a {cita.cliente.nombres}</span>
              </a>
            )}
          </div>
        )}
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
            <dl className="pc-datos">
              {cita.tratamiento.medicamentos && (<><dt><Pill size={16} role="img" aria-label={esEstetica(cita.categoria) ? 'Productos usados' : 'Medicamentos'} /></dt>
                <dd>{cita.tratamiento.medicamentos}{cita.tratamiento.dosis ? `, ${cita.tratamiento.dosis}` : ''}</dd></>)}
              {cita.tratamiento.recomendaciones && (<><dt>{esEstetica(cita.categoria) ? 'Observaciones' : 'Recomendaciones'}</dt><dd>{cita.tratamiento.recomendaciones}</dd></>)}
              {cita.tratamiento.proximo_control && (<><dt>{textosAtencion(cita.categoria).proximo}</dt><dd>{fechaCorta(cita.tratamiento.proximo_control)}</dd></>)}
            </dl>
          </div>
        </Seccion>
      )}

      {children}

    </>
  )
}
