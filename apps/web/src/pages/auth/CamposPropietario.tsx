import { AlertCircle } from 'lucide-react'
import { Campo, Selector } from '../../components/ui'
import { celular, longitud, requerido, type Regla } from './validacion'

/** Datos del propietario que piden el registro normal y el de Google. */
export const REGLAS_PROPIETARIO: Record<string, Regla> = {
  nombres: requerido('Escribe tus nombres.'),
  apellidos: requerido('Escribe tus apellidos.'),
  numero_documento: longitud('Escribe tu número de documento.', 5, 20, 'documento'),
  telefono: celular,
  direccion: requerido('Escribe la dirección donde atenderemos a tu mascota.'),
  ciudad: requerido('Escribe tu ciudad.'),
}

export const SIN_CONSENTIMIENTO = 'Necesitamos tu autorización para crear la cuenta.'

export function CamposIdentidad({ errores, nombres, apellidos }: {
  errores: Record<string, string>; nombres?: string; apellidos?: string
}) {
  return (
    <>
      <div className="pc-form__fila">
        <Campo label="Nombres" name="nombres" autoComplete="given-name" defaultValue={nombres} error={errores.nombres} />
        <Campo label="Apellidos" name="apellidos" autoComplete="family-name" defaultValue={apellidos} error={errores.apellidos} />
      </div>
      <div className="pc-form__fila">
        <Selector label="Tipo de documento" name="tipo_documento" defaultValue="CC">
          <option value="CC">Cédula de ciudadanía</option>
          <option value="CE">Cédula de extranjería</option>
          <option value="TI">Tarjeta de identidad</option>
          <option value="PAS">Pasaporte</option>
        </Selector>
        <Campo label="Número de documento" name="numero_documento" inputMode="numeric" minLength={5} maxLength={20} error={errores.numero_documento} />
      </div>
    </>
  )
}

export function CamposContacto({ errores }: { errores: Record<string, string> }) {
  return (
    <>
      <Campo label="Celular" name="telefono" type="tel" autoComplete="tel" minLength={7} maxLength={15} error={errores.telefono} />
      <Campo label="Dirección" name="direccion" autoComplete="street-address" ayuda="Aquí llegará el profesional a atender a tu mascota." error={errores.direccion} />
      <Campo label="Ciudad" name="ciudad" autoComplete="address-level2" error={errores.ciudad} />
    </>
  )
}

export function Consentimiento({ marcado, onCambio, error }: {
  marcado: boolean; onCambio: (v: boolean) => void; error?: string
}) {
  return (
    <div className="pc-campo">
      <label className="pc-check">
        <input type="checkbox" name="autoriza_datos" checked={marcado} onChange={(e) => onCambio(e.target.checked)}
          aria-invalid={!!error || undefined} aria-describedby={error ? 'consentimiento-e' : undefined} />
        <span className="pc-check__texto">
          Autorizo el tratamiento de mis datos personales según la Ley 1581 de 2012, para gestionar mis
          mascotas, citas y pagos en PetCare 360°.
        </span>
      </label>
      {error && (
        <p className="pc-campo__error" id="consentimiento-e"><AlertCircle size={16} aria-hidden="true" />{error}</p>
      )}
    </div>
  )
}
