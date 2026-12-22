import { useState } from 'react'
import { Link } from 'react-router'
import { Send } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { Alerta, AlertaError, Boton } from '../../components/ui'

/** Pide un enlace nuevo. La respuesta es la misma exista o no la cuenta. */
export function ReenviarActivacion({ correo }: { correo: string }) {
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState<{ mensaje: string; token_dev?: string } | null>(null)

  async function reenviar() {
    setEnviando(true)
    setError(null)
    try {
      setListo(await apiFetch('POST', '/auth/reenviar-activacion', { body: { correo }, anonimo: true }))
    } catch (err) {
      setError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pc-reenvio">
      <AlertaError error={error} />
      {listo ? (
        <>
          <Alerta tipo="exito">{listo.mensaje}</Alerta>
          <EnlaceDePrueba token={listo.token_dev} />
        </>
      ) : (
        <Boton variante="secondary" bloque icono={Send} cargando={enviando} onClick={reenviar}>Reenviar enlace de activación</Boton>
      )}
    </div>
  )
}

/** Solo en desarrollo la API devuelve el token, para probar sin buzón. */
export function EnlaceDePrueba({ token }: { token?: string }) {
  if (!token) return null
  return <Link className="pc-btn pc-btn--ghost pc-btn--bloque" to={`/activar?token=${token}`}>Abrir enlace de prueba</Link>
}
