import { useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { ApiError, erroresPorCampo } from '../lib/api'
import { fechaCorta } from '../lib/format'
import { useAnularFormula, useDescargarFormula, useFormulasMascota, type FormulaResumen } from '../lib/formulas'
import { AlertaError, AreaTexto, Boton, Chip, Dialogo, ErrorCarga, Seccion } from './ui'
import { useAviso } from './aviso-context'
import '../styles/formulas.css'

// Fórmulas veterinarias: de una visita (con `idCita`) o todas las de la mascota. La API decide quién descarga y quién anula.

function FormAnular({ id, onVolver, onAnulada }: { id: number; onVolver: () => void; onAnulada: () => void }) {
  const anular = useAnularFormula()
  const [motivo, setMotivo] = useState('')
  const [falta, setFalta] = useState<string>()

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const texto = motivo.trim()
    if (texto.length < 3) {
      setFalta('Escribe por qué la anulas (mínimo 3 caracteres).')
      e.currentTarget.querySelector('textarea')?.focus()
      return
    }
    setFalta(undefined)
    anular.mutate({ id, motivo: texto }, { onSuccess: onAnulada })
  }

  return (
    <form className="pc-form" onSubmit={enviar} noValidate>
      <p className="pc-texto">La fórmula no se borra: queda en el historial y su descarga dirá «ANULADA». Sus medicamentos salen de lo que la mascota toma ahora.</p>
      <AreaTexto label="Motivo" name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
        maxLength={300} contador rows={3} error={falta ?? erroresPorCampo(anular.error).motivo} />
      <AlertaError error={anular.error} titulo="No se pudo anular" />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onVolver}>Volver</Boton>
        <Boton type="submit" variante="destructive" cargando={anular.isPending}>Anular fórmula</Boton>
      </div>
    </form>
  )
}

function FilaFormula({ f }: { f: FormulaResumen }) {
  const descargar = useDescargarFormula()
  const avisar = useAviso()
  const [anulando, setAnulando] = useState(false)
  const fila = useRef<HTMLLIElement>(null)
  const anulada = f.estado === 'Anulada'
  const cerrar = () => setAnulando(false)

  function alAnular() {
    cerrar()
    avisar('Fórmula anulada')
    // El botón «Anular» desaparece al refrescar: el foco se queda en la fórmula.
    requestAnimationFrame(() => fila.current?.focus())
  }

  return (
    <li ref={fila} className="pc-registro pc-formula" tabIndex={-1}>
      <div className="pc-formula__cabeza">
        <span className="pc-registro__titulo pc-numerico">{f.consecutivo}</span>
        <Chip tono={anulada ? 'neutro' : 'exito'}>{f.estado}</Chip>
      </div>
      <span className="pc-registro__detalle pc-numerico">Emitida el {fechaCorta(f.emitida_en)}</span>
      <span className="pc-origen">{f.profesional}</span>
      {anulada && (f.anulada_en || f.motivo_anulacion) && (
        <span className="pc-registro__detalle">
          Anulada{f.anulada_en ? ` el ${fechaCorta(f.anulada_en)}` : ''}{f.motivo_anulacion ? `. Motivo: ${f.motivo_anulacion}` : ''}
        </span>
      )}
      {(f.puede_descargar || f.puede_anular) && (
        <div className="pc-formula__acciones">
          {f.puede_descargar && (
            <Boton variante="secondary" icono={Download} cargando={descargar.isPending} onClick={() => descargar.mutate(f)}>
              Descargar PDF<span className="pc-sr"> {f.consecutivo}</span>
            </Boton>
          )}
          {f.puede_anular && (
            <Boton variante="peligro" onClick={() => setAnulando(true)}>
              Anular<span className="pc-sr"> la fórmula {f.consecutivo}</span>
            </Boton>
          )}
        </div>
      )}
      <AlertaError error={descargar.error} titulo="No se pudo descargar" />
      <Dialogo abierto={anulando} onCerrar={cerrar} titulo="Anular la fórmula">
        <FormAnular id={f.id_formula} onVolver={cerrar} onAnulada={alAnular} />
      </Dialogo>
    </li>
  )
}

/** No pinta nada si no hay fórmulas o si quien mira no tiene acceso a ellas (403 o 404). */
export function SeccionFormulas({ idMascota, idCita, titulo }: { idMascota: number; idCita?: number; titulo: string }) {
  const q = useFormulasMascota(idMascota)
  const formulas = q.data?.filter((f) => idCita === undefined || f.id_cita === idCita)
  if (formulas) {
    if (formulas.length === 0) return null
    return (
      <Seccion titulo={titulo}>
        <div className="pc-tarjeta">
          <ul className="pc-registros">{formulas.map((f) => <FilaFormula key={f.id_formula} f={f} />)}</ul>
        </div>
      </Seccion>
    )
  }
  const sinAcceso = q.error instanceof ApiError && (q.error.status === 403 || q.error.status === 404)
  if (!q.error || sinAcceso) return null
  return (
    <Seccion titulo={titulo}>
      <ErrorCarga error={q.error} reintentar={() => void q.refetch()} />
    </Seccion>
  )
}
