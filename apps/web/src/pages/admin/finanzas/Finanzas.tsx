import { Encabezado, Pestanas } from '../../../components/ui'
import { Movimientos } from './Movimientos'
import { PlanesVendidos } from './PlanesVendidos'
import { Profesionales } from './Profesionales'
import { Resumen } from './Resumen'
import { SelectorPeriodo } from './comun'
import { useParamsUrl, usePeriodo } from './estado-url'

type Vista = 'resumen' | 'movimientos' | 'planes' | 'profesionales'
const VISTAS: Vista[] = ['resumen', 'movimientos', 'planes', 'profesionales']

/**
 * Finanzas del administrador (RF-13): cuánto entró y cuánto se devolvió (Resumen), qué pagos lo componen (Movimientos) y quién compró
 * cada plan (Planes vendidos) y cuánto produjo y se le debe a cada profesional (Profesionales). Pestaña, periodo y filtros viven en la URL. Control interno: no es contabilidad.
 */
export default function Finanzas() {
  const { get, solo } = useParamsUrl()
  const vista = VISTAS.find((v) => v === get('vista')) ?? 'resumen'
  const periodo = usePeriodo()
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Finanzas" sub="Dinero cobrado y devuelto, por fecha de pago." />
      <Pestanas<Vista> etiqueta="Secciones de finanzas" valor={vista}
        opciones={[{ valor: 'resumen', texto: 'Resumen' }, { valor: 'movimientos', texto: 'Movimientos' }, { valor: 'planes', texto: 'Planes vendidos' }, { valor: 'profesionales', texto: 'Profesionales' }]}
        onCambiar={(v) => solo(['periodo', 'desde', 'hasta'], v === 'resumen' ? {} : { vista: v })}>
        <div className="pc-fin">
          {vista !== 'planes' && <SelectorPeriodo p={periodo} />}
          {vista === 'resumen' && !periodo.error && <Resumen rango={periodo.rango} />}
          {vista === 'movimientos' && !periodo.error && <Movimientos rango={periodo.rango} />}
          {vista === 'planes' && <PlanesVendidos />}
          {vista === 'profesionales' && !periodo.error && <Profesionales rango={periodo.rango} />}
        </div>
      </Pestanas>
    </div>
  )
}
