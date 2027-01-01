import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { MedicamentoFormula } from '../../lib/formulas'
import { desdeAnterior, etapaVacia, medicamentoVacio, type Etapa, type Medicamento, type TipoDuracion } from './medicamentos'
import { fechaCorta } from '../../lib/format'
import { AreaTexto, Boton, Campo, Selector } from '../../components/ui'

// Medicamentos de la fórmula (paso «Fórmula»).

export function PasoFormula({ lista, onCambiar, errores, hoy, anteriores, enfocar }: {
  lista: Medicamento[]
  onCambiar: (lista: Medicamento[]) => void
  errores: Record<string, string>
  hoy: string
  anteriores: { id_formula: number; consecutivo: string; emitida_en: string; medicamentos: MedicamentoFormula[] }[]
  /** Pide el foco para el campo que se acaba de agregar (con teclado no queda detrás del pie). */
  enfocar: (nombre: string) => void
}) {
  const cambiar = (i: number, cambios: Partial<Medicamento>) => onCambiar(lista.map((m, j) => (j === i ? { ...m, ...cambios } : m)))
  const cambiarEtapa = (i: number, k: number, cambios: Partial<Etapa>) =>
    cambiar(i, { etapas: lista[i].etapas.map((e, j) => (j === k ? { ...e, ...cambios } : e)) })
  function mover(i: number, paso: -1 | 1) {
    const copia = [...lista]
    ;[copia[i], copia[i + paso]] = [copia[i + paso], copia[i]]
    onCambiar(copia)
  }

  return (
    <>
      <p className="pc-texto">Es opcional. La app calcula las fechas de cada etapa; las dosis las escribes tú.</p>
      {anteriores.length > 0 && (
        <Selector label="Repetir de una fórmula anterior" value="" opcional
          onChange={(e) => {
            const f = anteriores.find((a) => a.id_formula === Number(e.target.value))
            if (f) onCambiar([...lista, ...f.medicamentos.map(desdeAnterior)].slice(0, 20))
          }}>
          <option value="">Elige una fórmula tuya de esta mascota</option>
          {anteriores.map((a) => (
            <option key={a.id_formula} value={a.id_formula}>
              {a.consecutivo} · {fechaCorta(a.emitida_en.slice(0, 10))} · {a.medicamentos.map((m) => m.nombre).join(', ')}
            </option>
          ))}
        </Selector>
      )}
      {lista.map((m, i) => {
        const p = `medicamentos.${i}`
        return (
          <fieldset key={m.id} className="pc-medicamento">
            <legend>Medicamento {i + 1}</legend>
            <div className="pc-medicamento__orden">
              {lista.length > 1 && (
                <>
                  <button type="button" className="pc-icon-btn" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir el medicamento ${i + 1}`}>
                    <ArrowUp size={18} aria-hidden="true" />
                  </button>
                  <button type="button" className="pc-icon-btn" disabled={i === lista.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar el medicamento ${i + 1}`}>
                    <ArrowDown size={18} aria-hidden="true" />
                  </button>
                </>
              )}
              <button type="button" className="pc-icon-btn" onClick={() => onCambiar(lista.filter((_, j) => j !== i))} aria-label={`Quitar el medicamento ${i + 1}`}>
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </div>
            <Campo label="Nombre genérico" name={`${p}.nombre`} value={m.nombre} maxLength={80} error={errores[`${p}.nombre`]}
              onChange={(e) => cambiar(i, { nombre: e.target.value })} />
            <Campo label="Nombre comercial" name={`${p}.nombre_comercial`} value={m.nombre_comercial} maxLength={120} opcional error={errores[`${p}.nombre_comercial`]}
              onChange={(e) => cambiar(i, { nombre_comercial: e.target.value })} />
            <div className="pc-form__fila">
              <Campo label="Concentración" name={`${p}.concentracion`} value={m.concentracion} maxLength={60} opcional error={errores[`${p}.concentracion`]}
                onChange={(e) => cambiar(i, { concentracion: e.target.value })} />
              <Campo label="Forma" name={`${p}.forma`} value={m.forma} maxLength={60} error={errores[`${p}.forma`]} placeholder="Tableta, jarabe…"
                onChange={(e) => cambiar(i, { forma: e.target.value })} />
            </div>
            <Campo label="Vía" name={`${p}.via`} value={m.via} maxLength={60} error={errores[`${p}.via`]} placeholder="Oral, tópica…"
              onChange={(e) => cambiar(i, { via: e.target.value })} />
            <div className="pc-form__fila">
              <Campo label="Cantidad" name={`${p}.cantidad`} value={m.cantidad} inputMode="decimal" maxLength={7} error={errores[`${p}.cantidad`] ?? errores[`${p}.cantidad.valor`]}
                onChange={(e) => cambiar(i, { cantidad: e.target.value })} />
              <Campo label="Unidad" name={`${p}.unidad`} value={m.unidad} maxLength={80} error={errores[`${p}.unidad`] ?? errores[`${p}.cantidad.unidad`]}
                placeholder="caja de 20 tabletas" onChange={(e) => cambiar(i, { unidad: e.target.value })} />
            </div>
            <Campo label="Empieza" name={`${p}.inicio`} type="date" value={m.inicio} min={hoy} opcional ayuda="Si lo dejas vacío, empieza hoy."
              error={errores[`${p}.inicio`]} onChange={(e) => cambiar(i, { inicio: e.target.value })} />
            {m.etapas.map((x, k) => {
              const q = `${p}.etapas.${k}`
              return (
                <div key={x.id} className="pc-medicamento__etapa" role="group" aria-label={`Etapa ${k + 1} del medicamento ${i + 1}`}>
                  {m.etapas.length > 1 && (
                    <div className="pc-medicamento__etapa-cabeza">
                      <strong>Etapa {k + 1}</strong>
                      <button type="button" className="pc-icon-btn" aria-label={`Quitar la etapa ${k + 1}`}
                        onClick={() => cambiar(i, { etapas: m.etapas.filter((_, j) => j !== k) })}>
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <div className="pc-form__fila">
                    <Campo label="Dosis" name={`${q}.dosis`} value={x.dosis} maxLength={120} error={errores[`${q}.dosis`]} placeholder="1 tableta"
                      onChange={(e) => cambiarEtapa(i, k, { dosis: e.target.value })} />
                    <Campo label="Frecuencia" name={`${q}.frecuencia`} value={x.frecuencia} maxLength={120} error={errores[`${q}.frecuencia`]} placeholder="Cada 12 horas"
                      onChange={(e) => cambiarEtapa(i, k, { frecuencia: e.target.value })} />
                  </div>
                  <div className="pc-form__fila">
                    <Selector label="Duración" name={`${q}.duracion`} value={x.tipo} onChange={(e) => cambiarEtapa(i, k, { tipo: e.target.value as TipoDuracion })}>
                      <option value="dias">Número de días</option>
                      <option value="hasta_control">Hasta el control</option>
                      <option value="indefinida">Tiempo indefinido</option>
                    </Selector>
                    {x.tipo === 'dias' && (
                      <Campo label="Días" name={`${q}.dias`} value={x.dias} inputMode="numeric" maxLength={3} error={errores[`${q}.dias`] ?? errores[`${q}.duracion.dias`]}
                        onChange={(e) => cambiarEtapa(i, k, { dias: e.target.value })} />
                    )}
                  </div>
                </div>
              )
            })}
            {m.etapas.length < 6 && (
              <Boton variante="secondary" icono={Plus} onClick={() => { enfocar(`${p}.etapas.${m.etapas.length}.dosis`); cambiar(i, { etapas: [...m.etapas, etapaVacia()] }) }}>Agregar otra etapa</Boton>
            )}
            <AreaTexto label="Indicaciones" name={`${p}.indicaciones`} value={m.indicaciones} maxLength={800} opcional error={errores[`${p}.indicaciones`]}
              onChange={(e) => cambiar(i, { indicaciones: e.target.value })} />
            <Campo label="Se puede reemplazar por" name={`${p}.reemplazo`} value={m.reemplazo} maxLength={300} opcional error={errores[`${p}.reemplazo`]}
              onChange={(e) => cambiar(i, { reemplazo: e.target.value })} />
          </fieldset>
        )
      })}
      {lista.length < 20 && (
        <Boton variante="secondary" bloque icono={Plus} onClick={() => { enfocar(`medicamentos.${lista.length}.nombre`); onCambiar([...lista, medicamentoVacio()]) }}>
          Agregar medicamento
        </Boton>
      )}
    </>
  )
}
