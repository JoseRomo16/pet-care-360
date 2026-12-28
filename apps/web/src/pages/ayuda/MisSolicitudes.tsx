import { useState } from 'react'
import { LifeBuoy, Plus } from 'lucide-react'
import { useBaseAyuda, useSolicitudes } from '../../lib/ayuda'
import { Consulta, Encabezado, BotonEnlace, Vacio } from '../../components/ui'
import { FilaSolicitud, PaginadorAyuda } from '../../components/ayuda'

const POR_PAGINA = 20

/** Las solicitudes de ayuda de quien inició sesión (cliente o profesional): lo que escribió y lo que se le respondió. */
export default function MisSolicitudes() {
  const base = useBaseAyuda()
  const [pagina, setPagina] = useState(1)
  const q = useSolicitudes({ vista: 'todas', pagina, limite: POR_PAGINA })
  return (
    <div className="pc-pantalla">
      <Encabezado titulo="Mis solicitudes de ayuda" sub="Lo que nos escribiste y lo que te respondimos."
        acciones={<BotonEnlace to={`${base}/nueva`} icono={Plus}>Nueva solicitud</BotonEnlace>} />
      <Consulta q={q} esqueleto="lista">
        {(p) => p.items.length === 0 ? (
          <Vacio icono={LifeBuoy} titulo="Aún no nos has escrito"
            texto="Si tienes un problema con una cita, un pago o tu cuenta, cuéntanoslo y te respondemos aquí y por correo."
            accion={<BotonEnlace to={`${base}/nueva`} icono={Plus}>Necesito ayuda</BotonEnlace>} />
        ) : (
          <>
            <ul className="pc-ayuda-lista" aria-label="Mis solicitudes">
              {p.items.map((s) => <FilaSolicitud key={s.id_solicitud} s={s} to={`${base}/${s.id_solicitud}`} />)}
            </ul>
            <PaginadorAyuda pagina={p.pagina} total={p.total} limite={p.limite} onCambiar={setPagina} />
          </>
        )}
      </Consulta>
    </div>
  )
}
