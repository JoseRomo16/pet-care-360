import { Campo, Selector } from '../../components/ui'
import { CasillaDatos, CasillaMayorEdad, CasillaTerminos, SIN_AUTORIZACION, SIN_MAYOR_EDAD, SIN_TERMINOS } from '../../components/Consentimientos'
import { SelectorCiudad } from '../../components/SelectorCiudad'
import { celular, documento, requerido, type Regla } from './validacion'

/** Datos del propietario que piden el registro normal y el de Google. */
export const REGLAS_PROPIETARIO: Record<string, Regla> = {
  nombres: requerido('Escribe tus nombres.'),
  apellidos: requerido('Escribe tus apellidos.'),
  numero_documento: documento,
  telefono: celular,
  direccion: requerido('Escribe la dirección donde atenderemos a tu mascota.'),
  ciudad: requerido('Elige tu ciudad.'),
}

/** Errores locales de las casillas obligatorias (misma forma que los de la API). */
export const sinConsentimiento = (terminos: boolean, datos: boolean, mayor: boolean) => ({
  declara_mayor_edad: mayor ? undefined : SIN_MAYOR_EDAD,
  acepta_terminos: terminos ? undefined : SIN_TERMINOS,
  autoriza_datos: datos ? undefined : SIN_AUTORIZACION,
})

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
          <option value="CC">Cédula (CC)</option>
          <option value="CE">Extranjería (CE)</option>
          <option value="PAS">Pasaporte</option>
        </Selector>
        <Campo label="Número de documento" name="numero_documento" autoComplete="off" maxLength={30} error={errores.numero_documento}
          ayuda="Cédula: solo números, de 6 a 10 dígitos. Extranjería y pasaporte: letras y números." />
      </div>
    </>
  )
}

export function CamposContacto({ errores }: { errores: Record<string, string> }) {
  return (
    <>
      <Campo label="Celular" name="telefono" type="tel" autoComplete="tel-national" inputMode="tel" maxLength={30} error={errores.telefono}
        ayuda="10 dígitos que empiezan por 3, con o sin +57." />
      <Campo label="Dirección" name="direccion" autoComplete="street-address" ayuda="Aquí llegará el profesional a atender a tu mascota." error={errores.direccion} />
      <SelectorCiudad error={errores.ciudad} />
    </>
  )
}

/** Casillas de consentimiento del registro: separadas, sin marcar y con enlaces a los textos. */
export function Consentimientos({ terminos, datos, mayor, onTerminos, onDatos, onMayor, errores }: {
  terminos: boolean; datos: boolean; mayor: boolean; onTerminos: (v: boolean) => void; onDatos: (v: boolean) => void; onMayor: (v: boolean) => void; errores: Record<string, string>
}) {
  return (
    <div className="pc-consentimientos">
      <CasillaMayorEdad marcado={mayor} onCambio={onMayor} error={errores.declara_mayor_edad} />
      <CasillaTerminos marcado={terminos} onCambio={onTerminos} error={errores.acepta_terminos} />
      <CasillaDatos marcado={datos} onCambio={onDatos} error={errores.autoriza_datos} />
      <p className="pc-campo__ayuda">
        La autorización para los datos de salud de tu mascota te la pediremos cuando registres tu primera mascota.
      </p>
    </div>
  )
}
