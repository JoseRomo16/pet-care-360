import { useState, type FormEvent } from 'react'
import { Mail, Search, Star, UserPlus, Users } from 'lucide-react'
import { useAccesoPersonal, useGuardarPersonal, usePersonal, type PersonalEntrada } from '../../lib/queries'
import { erroresPorCampo } from '../../lib/api'
import type { Cargo, Personal } from '../../lib/types'
import { CeldaFila, Tabla } from '../../components/kit'
import { Alerta, AlertaError, Avatar, Boton, BotonEnlace, Campo, Chip, ChipEstado, Consulta, Encabezado, Selector, Vacio } from '../../components/ui'
import { EditarFila, PanelEdicion } from './Catalogo'
import { datosDeFormulario } from '../../lib/forms'
import { useAviso } from '../../components/aviso-context'
import { AtajosTeclado } from '../../components/AtajosTeclado'
import { SelectorCiudad } from '../../components/SelectorCiudad'
import { useAtajosTabla } from '../../lib/useAtajosTabla'

const CARGOS: Cargo[] = ['Médico veterinario', 'Auxiliar', 'Estilista', 'Entrenador', 'Cuidador']

function FormPersonal({ p, onListo }: { p?: Personal; onListo: () => void }) {
  const guardar = useGuardarPersonal(p?.id_personal)
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  const [cargo, setCargo] = useState<Cargo>(p?.cargo ?? 'Médico veterinario')
  const [conCuenta, setConCuenta] = useState(true)
  const [consiente, setConsiente] = useState(false)
  const [errorPct, setErrorPct] = useState<string>()

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    // Porcentaje de pago (solo al editar): vacío = sin definir (se envía null solo si antes tenía uno).
    let porcentaje: number | null | undefined
    if (p) {
      if (d.porcentaje_pago === undefined) porcentaje = p.porcentaje_pago == null ? undefined : null
      else {
        const n = Number(d.porcentaje_pago.replace(',', '.'))
        if (!Number.isFinite(n) || n < 0 || n > 100 || Math.round(n * 100) / 100 !== n) { setErrorPct('Escribe un número entre 0 y 100, con hasta 2 decimales.'); return }
        porcentaje = n
      }
      setErrorPct(undefined)
    }
    const body: PersonalEntrada = p
      ? { telefono: d.telefono, zona_cobertura: d.zona_cobertura, cargo, tarjeta_profesional: d.tarjeta_profesional, estado: d.estado as Personal['estado'], porcentaje_pago: porcentaje }
      : {
          tipo_documento: d.tipo_documento as PersonalEntrada['tipo_documento'], numero_documento: d.numero_documento, nombres: d.nombres, apellidos: d.apellidos, cargo, correo: d.correo,
          telefono: d.telefono, zona_cobertura: d.zona_cobertura, tarjeta_profesional: d.tarjeta_profesional,
          cuenta: conCuenta ? { direccion: d.direccion, ciudad: d.ciudad, autoriza_datos: consiente } : undefined,
        }
    Object.keys(body).forEach((k) => body[k as keyof PersonalEntrada] === undefined && delete body[k as keyof PersonalEntrada])
    guardar.mutate(body, {
      onSuccess: (r) => {
        avisar(p ? 'Cambios guardados'
          : !conCuenta ? 'Profesional creado'
            : r.correo_enviado ? `Profesional creado. Enviamos la activación a ${r.correo}`
              : 'Profesional creado, pero no pudimos enviar el correo. Reenvíalo desde su ficha.')
        onListo()
      },
    })
  }

  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      {!p && (
        <>
          <div className="pc-form__fila">
            <Campo label="Nombres" name="nombres" maxLength={60} error={campos.nombres} />
            <Campo label="Apellidos" name="apellidos" maxLength={60} error={campos.apellidos} />
          </div>
          <div className="pc-form__fila">
            <Selector label="Tipo de documento" name="tipo_documento" defaultValue="CC">
              <option value="CC">Cédula (CC)</option>
              <option value="CE">Extranjería (CE)</option>
              <option value="PAS">Pasaporte</option>
            </Selector>
            <Campo label="Número de documento" name="numero_documento" autoComplete="off" maxLength={30} error={campos.numero_documento}
              ayuda="Cédula: solo números, de 6 a 10 dígitos." />
          </div>
          <Campo label="Correo" name="correo" type="email" maxLength={100} error={campos.correo} />
        </>
      )}
      <Selector label="Cargo" value={cargo} onChange={(e) => setCargo(e.target.value as Cargo)}>
        {CARGOS.map((c) => <option key={c}>{c}</option>)}
      </Selector>
      <Campo label="Tarjeta profesional" name="tarjeta_profesional" opcional={cargo !== 'Médico veterinario'}
        defaultValue={p?.tarjeta_profesional ?? ''} maxLength={20} error={campos.tarjeta_profesional}
        ayuda={cargo === 'Médico veterinario' ? 'Obligatoria para médicos veterinarios.' : undefined} />
      <div className="pc-form__fila">
        <Campo label="Celular" name="telefono" type="tel" inputMode="tel" defaultValue={p?.telefono} maxLength={30} error={campos.telefono}
          ayuda="10 dígitos que empiezan por 3, con o sin +57." />
        <Campo label="Zona de cobertura" name="zona_cobertura" opcional defaultValue={p?.zona_cobertura ?? ''} maxLength={60} />
      </div>
      {p ? (
        <>
          <Selector label="Estado" name="estado" defaultValue={p.estado}
            ayuda="Inactivo: deja de recibir citas y su cuenta no puede iniciar sesión.">
            <option>Disponible</option><option>Inactivo</option>
          </Selector>
          <Campo label="Porcentaje de pago (%)" name="porcentaje_pago" opcional inputMode="decimal" maxLength={6}
            defaultValue={p.porcentaje_pago === null ? '' : String(p.porcentaje_pago).replace('.', ',')} error={errorPct ?? campos.porcentaje_pago}
            ayuda="Se aplica al valor de la visita ya con el descuento del plan. Los cambios rigen para las próximas visitas. Vacío: sin definir (no se calcula su pago)." />
        </>
      ) : (
        <>
          <label className="pc-check">
            <input type="checkbox" checked={conCuenta} onChange={(e) => setConCuenta(e.target.checked)} />
            <span className="pc-check__texto">Crear su cuenta de acceso para que vea su agenda en la app.</span>
          </label>
          {conCuenta && (
            <>
              <Alerta>
                Enviaremos un correo de activación a la dirección del profesional. Él elige su propia contraseña con ese enlace
                (vence en 24 horas); tú no la ves ni la escribes.
              </Alerta>
              <div className="pc-form__fila">
                <Campo label="Dirección" name="direccion" maxLength={150} />
                <SelectorCiudad error={campos['cuenta.ciudad'] ?? campos.ciudad} />
              </div>
              <label className="pc-check">
                <input type="checkbox" checked={consiente} onChange={(e) => setConsiente(e.target.checked)} required />
                <span className="pc-check__texto">El profesional autorizó el tratamiento de sus datos personales (Ley 1581 de 2012).</span>
              </label>
            </>
          )}
        </>
      )}
      {p?.tiene_cuenta && <AccesoPersonal p={p} />}
      <div className="pc-edicion__acciones">
        <Boton type="submit" cargando={guardar.isPending}>{p ? 'Guardar cambios' : 'Crear profesional'}</Boton>
        <Boton variante="secondary" onClick={onListo}>Cancelar</Boton>
      </div>
    </form>
  )
}

/** Estado del acceso a la app y acciones para recuperarlo. */
function AccesoPersonal({ p }: { p: Personal }) {
  const pendiente = p.activacion_pendiente
  const accion = useAccesoPersonal(p.id_personal, pendiente ? 'reenviar-activacion' : 'restablecer-contrasena')
  const avisar = useAviso()
  return (
    <div className="pc-campo">
      <p className="pc-campo__label">Acceso a la app: {pendiente ? 'Pendiente de activación' : 'Con acceso'}</p>
      <p className="pc-campo__ayuda">
        {pendiente
          ? `${p.correo} aún no activó la cuenta ni eligió su contraseña. El enlace vence en 24 horas. Mientras no la active no se le asignan visitas.`
          : `Si ${p.nombres} olvidó su contraseña, envíale un enlace a ${p.correo} para crear una nueva.`}
      </p>
      <AlertaError error={accion.error} titulo="No se pudo enviar el correo" />
      <Boton variante="secondary" icono={Mail} cargando={accion.isPending}
        onClick={() => accion.mutate(undefined, { onSuccess: (r) => avisar(r.correo_enviado === false ? 'No pudimos enviar el correo. Inténtalo de nuevo.' : `Correo enviado a ${p.correo}`) })}>
        {pendiente ? 'Reenviar activación' : 'Enviar enlace para restablecer contraseña'}
      </Boton>
    </div>
  )
}

export default function PersonalAdmin() {
  const q = usePersonal()
  const [busqueda, setBusqueda] = useState('')
  const [edicion, setEdicion] = useState<{ p?: Personal } | null>(null)
  const filtro = busqueda.trim().toLowerCase()
  const cerrar = () => setEdicion(null)
  const coincide = (p: Personal) => `${p.nombres} ${p.apellidos} ${p.cargo}`.toLowerCase().includes(filtro)
  const nav = useAtajosTabla(q.data?.filter(coincide).length ?? 0, filtro)

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Personal" sub="Quién atiende las visitas. Inactivo deja de recibir citas y no puede iniciar sesión."
        acciones={<><AtajosTeclado /><BotonEnlace variante="secondary" icono={Star} to="/admin/personal/calificaciones">Calificaciones</BotonEnlace><Boton icono={UserPlus} onClick={() => setEdicion({})}>Nuevo profesional</Boton></>} />
      <div className={`pc-gestion${edicion ? ' pc-gestion--editando' : ''}`}>
        <div className="pc-gestion__principal">
          <div className="pc-buscador">
            <label className="pc-sr" htmlFor="buscar-personal">Buscar por nombre o cargo</label>
            <Search size={16} aria-hidden="true" className="pc-buscador__icono" />
            <input id="buscar-personal" className="pc-campo__control pc-buscador__control" type="search" placeholder="Buscar por nombre o cargo"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <Consulta q={q} esqueleto="tabla" filas={4}>
            {(ps) => {
              const lista = ps.filter(coincide)
              if (lista.length === 0) return <Vacio icono={Users} titulo={ps.length ? 'Nadie coincide con la búsqueda' : 'Aún no hay profesionales'} />
              return (
                <Tabla etiqueta="Equipo de profesionales" columnas={[
                  { texto: 'Profesional' }, { texto: 'Cargo', amplia: true }, { texto: 'Zona', amplia: true }, { texto: 'Celular', amplia: true },
                  { texto: 'Acceso a la app', amplia: true }, { texto: 'Estado' }, { texto: 'Acciones', oculta: true },
                ]}>

                      {lista.map((p, i) => (
                        <tr key={p.id_personal} {...nav.fila(i)} aria-current={edicion?.p?.id_personal === p.id_personal ? 'true' : undefined}>
                          <CeldaFila>
                            <span className="pc-persona">
                              <Avatar nombre={`${p.nombres} ${p.apellidos}`} tamano="sm" />
                              <span className="pc-persona__texto">
                                <span className="pc-persona__nombre">{p.nombres} {p.apellidos}</span>
                                <span className="pc-tabla__secundario pc-col-amplia">{p.correo}</span>
                                <span className="pc-tabla__secundario pc-solo-estrecho">{p.cargo}</span>
                              </span>
                            </span>
                          </CeldaFila>
                          <td className="pc-col-amplia">{p.cargo}</td>
                          <td className="pc-col-amplia">{p.zona_cobertura ?? <span className="pc-muted">Sin zona</span>}</td>
                          <td className="pc-col-amplia pc-numerico">{p.telefono}</td>
                          <td className="pc-col-amplia">
                            {!p.tiene_cuenta ? <span className="pc-muted">Sin cuenta</span>
                              : p.activacion_pendiente ? <Chip tono="aviso">Pendiente de activación</Chip> : 'Con acceso'}
                          </td>
                          <td><ChipEstado estado={p.estado} /></td>
                          <td className="pc-tabla__accion"><EditarFila nombre={`a ${p.nombres} ${p.apellidos}`} onClick={() => setEdicion({ p })} {...nav.foco(i)} /></td>
                        </tr>
                      ))}
                    </Tabla>
              )
            }}
          </Consulta>
        </div>
        {edicion && (
          <PanelEdicion titulo={edicion.p ? `${edicion.p.nombres} ${edicion.p.apellidos}` : 'Nuevo profesional'} onCerrar={cerrar}>
            <FormPersonal key={edicion.p?.id_personal ?? 'nuevo'} p={edicion.p} onListo={cerrar} />
          </PanelEdicion>
        )}
      </div>
    </div>
  )
}
