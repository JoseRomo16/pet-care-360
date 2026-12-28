import { useEffect, useState } from 'react'
import { Inbox } from 'lucide-react'
import {
  CATEGORIAS_AYUDA, useResumenAyuda, useSolicitudes,
  type CategoriaAyuda, type ResumenAdmin, type VistaAyuda,
} from '../../lib/ayuda'
import { Alerta, Campo, Consulta, Encabezado, Pestanas, Selector, Vacio } from '../../components/ui'
import { FilaSolicitud, PaginadorAyuda } from '../../components/ayuda'

const POR_PAGINA = 30

const VACIOS: Record<VistaAyuda, { titulo: string; texto: string }> = {
  por_atender: { titulo: 'No hay nada por atender', texto: 'Cuando alguien escriba desde «Necesito ayuda», aparecerá aquí.' },
  respondidas: { titulo: 'No hay solicitudes respondidas', texto: 'Aquí van las que ya respondiste y esperan la contestación de la persona.' },
  cerradas: { titulo: 'No hay solicitudes cerradas', texto: 'Las que se cierren (por la persona, por el equipo o solas) quedan aquí.' },
  todas: { titulo: 'Aún no hay solicitudes', texto: 'Cuando alguien escriba desde «Necesito ayuda», aparecerá aquí.' },
}

/** Frase del encabezado: lo que espera al equipo y, aparte, lo de datos personales con plazo legal. */
function resumenEnFrase(r: ResumenAdmin): string {
  if (r.por_atender === 0 && r.datos_abiertas === 0) return 'No hay solicitudes por atender.'
  const partes = [`${r.por_atender} por atender`]
  if (r.datos_sin_responder > 0) partes.push(`${r.datos_sin_responder} de datos personales sin responder`)
  if (r.datos_respondidas > 0) partes.push(`${r.datos_respondidas} de datos respondidas por cerrar`)
  return `${partes.join(' · ')}.`
}

/** Bandeja de solicitudes de ayuda del administrador. «Mis datos personales» va primero (tiene plazo legal) y las demás, de la más antigua a la más reciente. */
export default function BandejaAyuda() {
  const [vista, setVista] = useState<VistaAyuda>('por_atender')
  const [categoria, setCategoria] = useState<CategoriaAyuda | ''>('')
  const [busqueda, setBusqueda] = useState('')
  const [q, setQ] = useState('')
  const [pagina, setPagina] = useState(1)

  // La búsqueda se envía cuando se deja de escribir (y desde 2 letras): no se consulta en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => { setQ(busqueda.trim().length >= 2 ? busqueda.trim() : ''); setPagina(1) }, 350)
    return () => clearTimeout(t)
  }, [busqueda])

  const resumen = useResumenAyuda<ResumenAdmin>()
  const r = resumen.data
  const lista = useSolicitudes({ vista, categoria, q, pagina, limite: POR_PAGINA })
  const nuevo = <T,>(poner: (v: T) => void) => (v: T) => { poner(v); setPagina(1) }

  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Solicitudes de ayuda" sub={r ? resumenEnFrase(r) : 'Lo que clientes y profesionales nos escriben desde la app.'} />

      {r && (r.datos_vencidas > 0 || r.datos_por_vencer > 0) && (
        <Alerta tipo="aviso">
          <p>
            <strong>Datos personales sin responder, con plazo legal:</strong>{' '}
            {r.datos_vencidas > 0 && <>{r.datos_vencidas === 1 ? '1 vencida' : `${r.datos_vencidas} vencidas`}</>}
            {r.datos_vencidas > 0 && r.datos_por_vencer > 0 && ' y '}
            {r.datos_por_vencer > 0 && <>{r.datos_por_vencer === 1 ? '1 por vencer' : `${r.datos_por_vencer} por vencer`} (3 días hábiles o menos)</>}.
            {' '}Van primero en la lista.
          </p>
        </Alerta>
      )}
      {r && r.datos_respondidas > 0 && (
        <Alerta tipo="info">
          <p>
            <strong>Datos personales ya respondidas:</strong>{' '}
            {r.datos_respondidas === 1 ? '1 solicitud espera' : `${r.datos_respondidas} solicitudes esperan`} que la cierres si quedó resuelta. No se cierran solas.
          </p>
        </Alerta>
      )}

      <div className="pc-ayuda-filtros">
        <Selector label="Categoría" required={false} value={categoria} onChange={(e) => nuevo(setCategoria)(e.target.value as CategoriaAyuda | '')}>
          <option value="">Todas</option>
          {CATEGORIAS_AYUDA.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
        </Selector>
        <Campo label="Buscar" type="search" required={false} value={busqueda} maxLength={80} autoComplete="off"
          ayuda="Por asunto, nombre o correo." onChange={(e) => setBusqueda(e.target.value)} />
      </div>

      <Pestanas<VistaAyuda> etiqueta="Estado de las solicitudes" valor={vista} onCambiar={nuevo(setVista)}
        opciones={[
          { valor: 'por_atender', texto: r ? `Por atender (${r.por_atender})` : 'Por atender' },
          { valor: 'respondidas', texto: r ? `Respondidas (${r.respondidas})` : 'Respondidas' },
          { valor: 'cerradas', texto: 'Cerradas' },
          { valor: 'todas', texto: 'Todas' },
        ]}>
        <Consulta q={lista} esqueleto="lista">
          {(p) => p.items.length === 0 ? (
            <Vacio icono={Inbox} nivel="h3" titulo={q || categoria ? 'Nada coincide con tu búsqueda' : VACIOS[vista].titulo}
              texto={q || categoria ? 'Prueba con otra categoría o con otras palabras.' : VACIOS[vista].texto} />
          ) : (
            <>
              <ul className="pc-ayuda-lista" aria-label="Solicitudes de ayuda">
                {p.items.map((s) => <FilaSolicitud key={s.id_solicitud} s={s} to={`/admin/ayuda/${s.id_solicitud}`} admin />)}
              </ul>
              <PaginadorAyuda pagina={p.pagina} total={p.total} limite={p.limite} onCambiar={setPagina} />
            </>
          )}
        </Consulta>
      </Pestanas>
    </div>
  )
}
