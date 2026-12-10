import type { ReactNode } from 'react'
import { Clock, MapPin, Phone, Pill, Stethoscope, UserRound } from 'lucide-react'
import type { CitaDetalle } from '../lib/types'
import { fechaCorta, fechaLarga, hora } from '../lib/format'
import { ChipEstado, Seccion } from './ui'
import { IconoEspecie } from './Filas'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Ficha de la cita compartida por los tres roles; cada rol añade sus acciones. */
export function FichaCita({ cita, children }: { cita: CitaDetalle; children?: ReactNode }) {
  return (
    <>
      <div className="pc-tarjeta">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--pc-space-3)' }}>
          <span className="pc-avatar"><IconoEspecie especie={cita.mascota.especie} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pc-tarjeta__titulo">{cita.mascota.nombre}</div>
            <div className="pc-muted" style={{ font: 'var(--pc-text-body-sm)' }}>{cita.mascota.raza ?? cita.mascota.especie}</div>
          </div>
          <ChipEstado estado={cita.estado} />
        </div>
        <hr className="pc-separador" />
        <dl className="pc-datos">
          <dt><Clock size={16} role="img" aria-label="Cuándo" /></dt>
          <dd>{mayus(fechaLarga(cita.fecha))}, {hora(cita.hora_inicio)} a {hora(cita.hora_fin)}</dd>
          <dt><MapPin size={16} role="img" aria-label="Dirección" /></dt><dd>{cita.direccion_atencion}</dd>
          <dt><UserRound size={16} role="img" aria-label="Profesional" /></dt><dd>{cita.personal.nombre}, {cita.personal.cargo.toLowerCase()}</dd>
          {cita.cliente && (
            <>
              <dt><Phone size={16} role="img" aria-label="Propietario" /></dt>
              <dd>
                {cita.cliente.nombres} {cita.cliente.apellidos},{' '}
                <a href={`tel:${cita.cliente.telefono}`} style={{ fontWeight: 700 }}>{cita.cliente.telefono}</a>
              </dd>
            </>
          )}
        </dl>
        {cita.observaciones && (
          <p style={{ margin: 0, padding: 'var(--pc-space-3)', background: 'var(--pc-color-bg-subtle)', borderRadius: 'var(--pc-radius-sm)' }}>
            <strong>Indicaciones: </strong>{cita.observaciones}
          </p>
        )}
      </div>

      {cita.tratamiento && (
        <Seccion titulo="Tratamiento registrado">
          <div className="pc-tarjeta">
            <div style={{ display: 'flex', gap: 'var(--pc-space-2)', alignItems: 'center' }}>
              <Stethoscope size={20} aria-hidden="true" style={{ color: 'var(--pc-accent)' }} />
              <span className="pc-tarjeta__titulo">{cita.tratamiento.tipo_tratamiento}</span>
            </div>
            <p style={{ margin: 0 }}>{cita.tratamiento.descripcion}</p>
            <dl className="pc-datos">
              {cita.tratamiento.medicamentos && (<><dt><Pill size={16} role="img" aria-label="Medicamentos" /></dt>
                <dd>{cita.tratamiento.medicamentos}{cita.tratamiento.dosis ? `, ${cita.tratamiento.dosis}` : ''}</dd></>)}
              {cita.tratamiento.recomendaciones && (<><dt>Recomendaciones</dt><dd>{cita.tratamiento.recomendaciones}</dd></>)}
              {cita.tratamiento.proximo_control && (<><dt>Próximo control</dt><dd>{fechaCorta(cita.tratamiento.proximo_control)}</dd></>)}
            </dl>
          </div>
        </Seccion>
      )}

      {children}

    </>
  )
}
