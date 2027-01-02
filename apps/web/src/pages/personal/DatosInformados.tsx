import { useState } from 'react'
import { BadgeCheck } from 'lucide-react'
import { fechaCorta } from '../../lib/format'
import { fechaConPrecision, puedeVerHistoria, textoAlergias, textoOrigen, useSalud, useVerificarVacuna } from '../../lib/salud'
import type { CitaDetalle, CondicionMascota, VacunaRegistro } from '../../lib/types'
import { Confirmar } from '../../components/kit'
import { useAviso } from '../../components/aviso-context'
import { Boton, Datos, Seccion } from '../../components/ui'
import '../../styles/salud.css'

const registradas = (cs: CondicionMascota[], tipo: CondicionMascota['tipo']) => cs.filter((c) => c.tipo === tipo).map((c) => c.descripcion).join(', ')

/**
 * Lo que el veterinario necesita antes de atender: alergias, qué toma la mascota y las vacunas que informó el propietario, con el
 * botón «Verificar». Bloque propio para no tocar la pantalla de atención, que se rediseña aparte. Un estilista no lo ve: las
 * alergias ya las tiene arriba, en la ficha.
 */
export function DatosInformados({ cita }: { cita: CitaDetalle }) {
  const nombre = cita.mascota.nombre
  const abierta = puedeVerHistoria(cita)
  const q = useSalud(cita.id_mascota, abierta)
  const verificar = useVerificarVacuna(cita.id_mascota)
  const avisar = useAviso()
  const [porVerificar, setPorVerificar] = useState<VacunaRegistro | null>(null)

  if (cita.estado === 'Programada') return <p className="pc-nota">Al confirmar la visita verás aquí la historia de salud de {nombre}.</p>
  // Un fallo de carga se dice: en silencio parecería que la mascota no tiene alergias ni medicamentos.
  if (q.error && !q.data) {
    return (
      <Seccion titulo="Antes de atender">
        <div className="pc-tarjeta" role="alert">
          <p className="pc-texto">No pudimos cargar los medicamentos y las vacunas de {nombre}. Pregúntale al propietario antes de atender o vuelve a intentar.</p>
          <Boton variante="secondary" className="pc-alinear-inicio" cargando={q.isFetching} onClick={() => void q.refetch()}>Reintentar</Boton>
        </div>
      </Seccion>
    )
  }
  if (!q.data || q.data.alcance !== 'completo') return null
  const { condiciones, medicamentos, vacunas } = q.data
  const actuales = medicamentos.filter((m) => m.actual)
  const pendientes = vacunas.filter((v) => v.puede_verificar)
  const cerrar = () => { setPorVerificar(null); verificar.reset() }

  return (
    <Seccion titulo="Antes de atender">
      <div className="pc-tarjeta pc-informados">
        <dl className="pc-informados__datos">
          <div><dt>Alergias</dt><dd>{textoAlergias(registradas(condiciones, 'alergia'), cita.mascota.condiciones_medicas)}</dd></div>
          {registradas(condiciones, 'enfermedad') && <div><dt>Enfermedades</dt><dd>{registradas(condiciones, 'enfermedad')}</dd></div>}
          <div>
            <dt>Medicamentos actuales</dt>
            <dd>
              {actuales.length === 0 ? 'Ninguno registrado' : (
                <ul className="pc-informados__lista">
                  {actuales.map((m) => (
                    <li key={m.id_medicamento}>
                      <strong>{m.nombre}</strong>{[m.dosis, m.frecuencia].filter(Boolean).map((t) => `, ${t}`).join('')}
                      {m.para_que && <span className="pc-origen">Para: {m.para_que}</span>}
                      <span className="pc-origen">{textoOrigen({ ...m, profesional: m.registrada_por }, false)}{m.indicado_por ? `. Lo indicó ${m.indicado_por}` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        </dl>
        {pendientes.length > 0 && (
          <div className="pc-informados__verificar">
            <h3 className="pc-informados__titulo">Vacunas por verificar</h3>
            <ul className="pc-informados__lista">
              {pendientes.map((v) => (
                <li key={v.id_vacuna} className="pc-informados__vacuna">
                  <span>
                    <strong>{v.nombre}</strong>
                    <span className="pc-origen">{fechaConPrecision(v.fecha, v.fecha_precision)}. {textoOrigen({ ...v, profesional: v.registrada_por }, false)}</span>
                  </span>
                  <Boton variante="secondary" pequeno icono={BadgeCheck} onClick={() => setPorVerificar(v)}>Verificar<span className="pc-sr"> {v.nombre}</span></Boton>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Confirmar abierto={!!porVerificar} onCerrar={cerrar} titulo="¿Los datos coinciden con el carné?" tono="primary"
        texto={`Quedará tu nombre y la fecha de hoy. Después, el propietario de ${nombre} ya no podrá cambiar esta vacuna.`}
        etiquetaConfirmar="Sí, verificar" cargando={verificar.isPending} error={verificar.error}
        onConfirmar={() => porVerificar && verificar.mutate(porVerificar, { onSuccess: () => { avisar('Vacuna verificada'); cerrar() } })}>
        {porVerificar && (
          <Datos items={[
            { etiqueta: 'Vacuna', valor: porVerificar.nombre },
            { etiqueta: 'Aplicada', valor: fechaConPrecision(porVerificar.fecha, porVerificar.fecha_precision) },
            { etiqueta: 'Próximo refuerzo', valor: porVerificar.proximo_refuerzo ? fechaCorta(porVerificar.proximo_refuerzo) : 'Sin registrar' },
            { etiqueta: 'Veterinaria', valor: porVerificar.veterinaria ?? 'Sin registrar' },
          ]} />
        )}
      </Confirmar>
    </Seccion>
  )
}
