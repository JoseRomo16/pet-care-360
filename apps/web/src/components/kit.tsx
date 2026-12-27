import { type ReactNode } from 'react'
import { AlertaError, Boton, Dialogo } from './ui'

/*
 * Kit de interfaz interna (complementa ui.tsx): confirmación y tabla de datos.
 * Tooltip y BotonIcono (Base UI) viven aparte en tooltip.tsx para no arrastrar Base UI al arranque.
 * Ver docs/UI_SISTEMA.md.
 */

// ── Confirmación ─────────────────────────────────────────────────────────
/**
 * Diálogo de confirmación para acciones que no se pueden deshacer (cancelar, dar de baja…).
 * Una sola forma de pedirla en toda la app: pregunta clara, consecuencia, y dos botones con verbo.
 * `error` muestra el fallo de la acción dentro del diálogo; `cargando` bloquea el botón mientras se envía.
 */
export function Confirmar({
  abierto, onCerrar, titulo, texto, nota, etiquetaConfirmar, etiquetaCancelar = 'Volver', tono = 'destructive',
  cargando, error, onConfirmar, children,
}: {
  abierto: boolean; onCerrar: () => void; titulo: string
  texto?: ReactNode
  /** Dato que condiciona la decisión (p. ej. «Se te devolverá 1 uso»). Se lee como nota. */
  nota?: ReactNode
  etiquetaConfirmar: string; etiquetaCancelar?: string
  tono?: 'destructive' | 'primary'
  cargando?: boolean; error?: unknown
  onConfirmar: () => void
  /** Contenido extra (p. ej. un campo «Motivo»). */
  children?: ReactNode
}) {
  return (
    <Dialogo abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      {texto && <p className="pc-texto">{texto}</p>}
      {nota && <p className="pc-texto" role="note"><strong>{nota}</strong></p>}
      {children}
      <AlertaError error={error} />
      <div className="pc-dialogo__acciones">
        <Boton variante="secondary" onClick={onCerrar}>{etiquetaCancelar}</Boton>
        <Boton variante={tono} cargando={cargando} onClick={onConfirmar}>{etiquetaConfirmar}</Boton>
      </div>
    </Dialogo>
  )
}

// ── Tabla de datos ───────────────────────────────────────────────────────
export interface ColumnaTabla {
  texto: string
  /** Cabecera solo para lectores de pantalla (columna de acciones). */
  oculta?: boolean
  /** Alineada a la derecha, cifras tabulares. */
  num?: boolean
  /** Se oculta en pantallas angostas (el dato se resume bajo el nombre de la fila). */
  amplia?: boolean
}

/**
 * Tabla de datos con envoltura de desplazamiento, `<caption>` accesible y cabeceras de columna.
 * Las filas (`children`) las pinta quien la usa; la primera celda de cada fila debe ser `<CeldaFila>`
 * para que el lector de pantalla anuncie «Plan Básico, Precio, $ 90.000».
 */
export function Tabla({ etiqueta, columnas, compacta = true, alta, className = '', children }: {
  etiqueta: string; columnas: ColumnaTabla[]; compacta?: boolean; alta?: boolean; className?: string; children: ReactNode
}) {
  return (
    <div className={`pc-tabla-envoltura${alta ? ' pc-tabla-envoltura--alta' : ''}`}>
      <table className={`pc-tabla${compacta ? ' pc-tabla--compacta' : ''} ${className}`.trim()}>
        <caption className="pc-sr">{etiqueta}</caption>
        <thead>
          <tr>
            {columnas.map((c, i) => (
              <th key={i} scope="col" className={[c.num && 'pc-tabla__num', c.amplia && 'pc-col-amplia'].filter(Boolean).join(' ') || undefined}>
                {c.oculta ? <span className="pc-sr">{c.texto}</span> : c.texto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** Primera celda de la fila: es la cabecera de la fila (`th scope="row"`) con el aspecto de una celda. */
export function CeldaFila({ className = '', children }: { className?: string; children: ReactNode }) {
  return <th scope="row" className={`pc-tabla__cabfila ${className}`.trim()}>{children}</th>
}
