import { useState, type FormEvent } from 'react'
import { erroresPorCampo } from '../../lib/api'
import { datosDeFormulario } from '../../lib/forms'
import { fechaDeCalendario, hoyISO } from '../../lib/format'
import { useGuardarRegistro } from '../../lib/salud'
import type { CondicionMascota, Especie, MedicamentoMascota, PrecisionFecha, VacunaRegistro } from '../../lib/types'
import { MAX_OTRA_VACUNA, OTRA_VACUNA, nombreDeVacuna, opcionesDeVacuna } from '../../lib/vacunas'
import { useAviso } from '../../components/aviso-context'
import { AlertaError, Boton, Campo, Dialogo, Selector } from '../../components/ui'

// Formularios de lo que la mascota ya tenía antes de PetCare. Ordenan lo que la persona sabe: no sugieren dosis ni fechas.

export type EdicionSalud =
  | { tipo: 'vacunas'; registro?: VacunaRegistro }
  | { tipo: 'medicamentos'; registro?: MedicamentoMascota }
  | { tipo: 'condiciones'; registro?: CondicionMascota }

interface PropsForm<T> { idMascota: number; nombre: string; registro?: T; onListo: () => void; onCancelar: () => void }

const MESES = Array.from({ length: 12 }, (_, i) => {
  const valor = String(i + 1).padStart(2, '0')
  const texto = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', month: 'long' }).format(fechaDeCalendario(`2024-${valor}-01`))
  return { valor, texto: texto.charAt(0).toUpperCase() + texto.slice(1) }
})
/** Hasta 25 años atrás: cubre la vida de un perro o un gato. */
const anios = () => Array.from({ length: 26 }, (_, i) => String(Number(hoyISO().slice(0, 4)) - i))

function Pie({ cargando, onCancelar, texto }: { cargando: boolean; onCancelar: () => void; texto: string }) {
  return (
    <div className="pc-dialogo__acciones">
      <Boton variante="secondary" onClick={onCancelar}>Cancelar</Boton>
      <Boton type="submit" cargando={cargando}>{texto}</Boton>
    </div>
  )
}

function FormVacuna({ idMascota, nombre, especie, registro, onListo, onCancelar }: PropsForm<VacunaRegistro> & { especie: Especie }) {
  const guardar = useGuardarRegistro(idMascota, 'vacunas', registro && { id: registro.id_vacuna, version: registro.version })
  const avisar = useAviso()
  const { otras: comunes } = opcionesDeVacuna(especie, [])
  const [vacuna, setVacuna] = useState(() => (!registro ? '' : comunes.includes(registro.nombre) ? registro.nombre : OTRA_VACUNA))
  const [precision, setPrecision] = useState<PrecisionFecha>(registro?.fecha_precision ?? 'exacta')
  const campos = erroresPorCampo(guardar.error)
  const mesPrevio = registro?.fecha_precision === 'mes' ? registro.fecha : null
  const previa = registro?.fecha ?? null

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    guardar.mutate({
      nombre: nombreDeVacuna(vacuna, d.otra ?? '') ?? '',
      fecha_precision: precision,
      fecha: precision === 'exacta' ? d.fecha ?? null : precision === 'mes' ? `${d.anio}-${d.mes}` : null,
      proximo_refuerzo: d.proximo_refuerzo ?? null,
      veterinaria: d.veterinaria ?? null,
    }, { onSuccess: () => { avisar(registro ? 'Cambios guardados' : 'Vacuna agregada'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Selector label="Vacuna" name="nombre" value={vacuna} onChange={(e) => setVacuna(e.target.value)} error={campos.nombre}>
        <option value="" disabled>Elige la vacuna</option>
        {comunes.map((n) => <option key={n} value={n}>{n}</option>)}
        <option value={OTRA_VACUNA}>Otra (escribir el nombre)</option>
      </Selector>
      {vacuna === OTRA_VACUNA && (
        <Campo label="Nombre de la vacuna" name="otra" minLength={2} maxLength={MAX_OTRA_VACUNA} autoComplete="off" ayuda="Escríbelo como aparece en el carné."
          defaultValue={registro && !comunes.includes(registro.nombre) ? registro.nombre.replace(/^Vacuna /, '') : ''} />
      )}
      <Selector label={`¿Cuándo se la pusieron a ${nombre}?`} name="fecha_precision" value={precision} onChange={(e) => setPrecision(e.target.value as PrecisionFecha)}>
        <option value="exacta">Sé la fecha exacta</option>
        <option value="mes">Solo sé el mes y el año</option>
        <option value="desconocida">No recuerdo</option>
      </Selector>
      {precision === 'exacta' && (
        <Campo label="Fecha de aplicación" name="fecha" type="date" max={hoyISO()} error={campos.fecha}
          defaultValue={registro?.fecha_precision === 'exacta' ? previa ?? '' : ''} />
      )}
      {precision === 'mes' && (
        <div className="pc-form__fila">
          <Selector label="Mes" name="mes" defaultValue={mesPrevio?.slice(5, 7) ?? ''} error={campos.fecha}>
            <option value="" disabled>Elige</option>
            {MESES.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
          </Selector>
          <Selector label="Año" name="anio" defaultValue={mesPrevio?.slice(0, 4) ?? ''}>
            <option value="" disabled>Elige</option>
            {anios().map((a) => <option key={a} value={a}>{a}</option>)}
          </Selector>
        </div>
      )}
      {precision === 'desconocida' && (
        <p className="pc-nota">Sin la fecha, la app no la mostrará «Al día». Si tienes el carné, muéstraselo al veterinario en la visita.</p>
      )}
      <Campo label="Próximo refuerzo" name="proximo_refuerzo" type="date" opcional ayuda="Suele estar escrito en el carné." error={campos.proximo_refuerzo}
        defaultValue={registro?.proximo_refuerzo ?? ''} />
      <Campo label="Veterinaria donde se la pusieron" name="veterinaria" opcional maxLength={80} error={campos.veterinaria} defaultValue={registro?.veterinaria ?? ''} />
      <Pie cargando={guardar.isPending} onCancelar={onCancelar} texto={registro ? 'Guardar cambios' : 'Agregar vacuna'} />
    </form>
  )
}

function FormMedicamento({ idMascota, registro, onListo, onCancelar }: PropsForm<MedicamentoMascota>) {
  const guardar = useGuardarRegistro(idMascota, 'medicamentos', registro && { id: registro.id_medicamento, version: registro.version })
  const avisar = useAviso()
  const [conFin, setConFin] = useState(!!registro?.hasta)
  const campos = erroresPorCampo(guardar.error)
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = datosDeFormulario(e.currentTarget)
    guardar.mutate({
      nombre: d.nombre, para_que: d.para_que ?? null, dosis: d.dosis ?? null, frecuencia: d.frecuencia ?? null, desde: d.desde ?? null,
      hasta: conFin ? d.hasta ?? null : null, indicado_por: d.indicado_por ?? null,
    }, { onSuccess: () => { avisar(registro ? 'Cambios guardados' : 'Medicamento agregado'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Campo label="Medicamento" name="nombre" minLength={2} maxLength={80} autoComplete="off" ayuda="Como aparece en la caja o en la fórmula." error={campos.nombre} defaultValue={registro?.nombre} />
      <Campo label="¿Para qué lo toma?" name="para_que" opcional maxLength={120} error={campos.para_que} defaultValue={registro?.para_que ?? ''} />
      <div className="pc-form__fila">
        <Campo label="Cantidad" name="dosis" opcional maxLength={120} ayuda="Ej.: media tableta" error={campos.dosis} defaultValue={registro?.dosis ?? ''} />
        <Campo label="Cada cuánto" name="frecuencia" opcional maxLength={120} ayuda="Ej.: en la mañana" error={campos.frecuencia} defaultValue={registro?.frecuencia ?? ''} />
      </div>
      <Campo label="¿Desde cuándo?" name="desde" type="date" opcional max={hoyISO()} error={campos.desde} defaultValue={registro?.desde ?? ''} />
      <Selector label="¿Aún lo toma?" name="aun" value={conFin ? 'fin' : 'si'} onChange={(e) => setConFin(e.target.value === 'fin')}>
        <option value="si">Sí, aún lo toma</option>
        <option value="fin">Tiene fecha de fin o ya terminó</option>
      </Selector>
      {conFin && <Campo label="Último día" name="hasta" type="date" error={campos.hasta} defaultValue={registro?.hasta ?? ''} />}
      <Campo label="¿Quién lo indicó?" name="indicado_por" opcional maxLength={80} ayuda="Nombre del veterinario o de la clínica." error={campos.indicado_por} defaultValue={registro?.indicado_por ?? ''} />
      <Pie cargando={guardar.isPending} onCancelar={onCancelar} texto={registro ? 'Guardar cambios' : 'Agregar medicamento'} />
    </form>
  )
}

function FormCondicion({ idMascota, registro, onListo, onCancelar }: PropsForm<CondicionMascota>) {
  const guardar = useGuardarRegistro(idMascota, 'condiciones', registro && { id: registro.id_condicion, version: registro.version })
  const avisar = useAviso()
  const campos = erroresPorCampo(guardar.error)
  const [tipo, setTipo] = useState(registro?.tipo ?? 'alergia')
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    guardar.mutate({ tipo, descripcion: datosDeFormulario(e.currentTarget).descripcion },
      { onSuccess: () => { avisar(registro ? 'Cambios guardados' : tipo === 'alergia' ? 'Alergia agregada' : 'Enfermedad agregada'); onListo() } })
  }
  return (
    <form className="pc-form" onSubmit={enviar}>
      <AlertaError error={guardar.error} titulo="No se pudo guardar" />
      <Selector label="¿Qué quieres agregar?" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as CondicionMascota['tipo'])}>
        <option value="alergia">Una alergia</option>
        <option value="enfermedad">Una enfermedad</option>
      </Selector>
      <Campo label={tipo === 'alergia' ? '¿A qué tiene alergia?' : '¿Cuál?'} name="descripcion" minLength={2} maxLength={160} autoComplete="off"
        ayuda={tipo === 'alergia' ? 'Un medicamento, un alimento, un producto de aseo…' : 'Como te la nombró el veterinario.'}
        error={campos.descripcion} defaultValue={registro?.descripcion} />
      <Pie cargando={guardar.isPending} onCancelar={onCancelar} texto={registro ? 'Guardar cambios' : 'Agregar'} />
    </form>
  )
}

const TITULOS: Record<EdicionSalud['tipo'], [string, string]> = {
  vacunas: ['Agregar vacuna anterior', 'Corregir vacuna'],
  medicamentos: ['Agregar medicamento que ya toma', 'Corregir medicamento'],
  condiciones: ['Agregar alergia o enfermedad', 'Corregir alergia o enfermedad'],
}

/** Un solo diálogo para los tres formularios. Se monta al abrir: cada apertura empieza con los datos guardados. */
export function DialogoSalud({ edicion, idMascota, nombre, especie, onCerrar }: {
  edicion: EdicionSalud | null; idMascota: number; nombre: string; especie: Especie; onCerrar: () => void
}) {
  const comun = { idMascota, nombre, onListo: onCerrar, onCancelar: onCerrar }
  return (
    <Dialogo abierto={!!edicion} onCerrar={onCerrar} titulo={edicion ? TITULOS[edicion.tipo][edicion.registro ? 1 : 0] : ''}>
      {edicion?.tipo === 'vacunas' && <FormVacuna {...comun} especie={especie} registro={edicion.registro} />}
      {edicion?.tipo === 'medicamentos' && <FormMedicamento {...comun} registro={edicion.registro} />}
      {edicion?.tipo === 'condiciones' && <FormCondicion {...comun} registro={edicion.registro} />}
    </Dialogo>
  )
}
