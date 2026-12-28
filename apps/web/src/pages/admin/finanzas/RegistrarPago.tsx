import { useState } from 'react'
import { dinero, fechaCorta } from '../../../lib/format'
import { useRegistrarPago, type DetalleProfesional } from '../../../lib/finanzas'
import { AreaTexto, Selector } from '../../../components/ui'
import { Confirmar } from '../../../components/kit'
import { Datos } from '../../../components/ui'
import { useAviso } from '../../../components/aviso-context'

const MEDIOS = ['Transferencia', 'Efectivo', 'Otro']

/**
 * «Registrar pago» a un profesional por las visitas de este periodo que aún no se han pagado. Muestra persona, periodo, número de
 * visitas y total, y deja claro que la app solo lo anota. El total que se envía es el que se ve: si cambió, el servidor lo rechaza.
 */
export function RegistrarPago({ abierto, onCerrar, r }: { abierto: boolean; onCerrar: () => void; r: DetalleProfesional }) {
  const registrar = useRegistrarPago()
  const avisar = useAviso()
  const [medio, setMedio] = useState(MEDIOS[0])
  const [nota, setNota] = useState('')
  const p = r.profesional
  const total = p.por_pagar_periodo.monto
  const cerrar = () => { registrar.reset(); onCerrar() }

  function confirmar() {
    if (total === null || registrar.isPending) return
    registrar.mutate(
      { id_personal: p.id_personal, desde: r.desde, hasta: r.hasta, medio_pago: medio, nota: nota.trim() || undefined, total_esperado: total },
      { onSuccess: (x) => { avisar(`Pago registrado: ${dinero(x.total)} a ${p.nombre}`); setNota(''); cerrar() } },
    )
  }
  return (
    <Confirmar abierto={abierto} onCerrar={cerrar} titulo="Registrar pago" tono="primary" etiquetaConfirmar="Registrar pago" etiquetaCancelar="Volver"
      cargando={registrar.isPending} error={registrar.error} onConfirmar={confirmar}>
      <Datos items={[
        { etiqueta: 'Persona', valor: p.nombre },
        { etiqueta: 'Periodo', valor: r.desde === r.hasta ? fechaCorta(r.desde) : `del ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}` },
        { etiqueta: 'Visitas', valor: p.por_pagar_periodo.visitas },
        { etiqueta: 'Total', valor: <strong className="pc-numerico">{total === null ? 'Sin definir' : dinero(total)}</strong> },
      ]} />
      <Selector label="Medio de pago" required={false} value={medio} onChange={(e) => setMedio(e.target.value)}>
        {MEDIOS.map((m) => <option key={m}>{m}</option>)}
      </Selector>
      <AreaTexto label="Nota" opcional rows={2} maxLength={500} contador value={nota} onChange={(e) => setNota(e.target.value)} ayuda="Por ejemplo, el número de la transferencia." />
      <p className="pc-texto" role="note"><strong>Solo queda registrado; la app no transfiere dinero.</strong></p>
    </Confirmar>
  )
}
