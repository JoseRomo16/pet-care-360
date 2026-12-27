// Fondo vivo del escenario (Paper Shaders, Apache-2.0, WebGL2). Con movimiento reducido queda quieto.
import { MeshGradient } from '@paper-design/shaders-react'

// Paper Shaders inyecta un <style> en línea si `document.querySelector('style[data-paper-shader]')` no encuentra uno:
// la CSP (style-src 'self') lo bloquea y deja un error en consola, y Chrome también marca un <style> vacío. Para que
// no lo intente, esta consulta exacta responde con un nodo suelto; las reglas que necesita viven en editorial.css.
// Solo se intercepta ese selector; cualquier otro pasa al método original.
if (typeof document !== 'undefined') {
  const original = document.querySelector.bind(document) as Document['querySelector']
  const marca = document.createElement('i')
  document.querySelector = ((selector: string) =>
    selector === 'style[data-paper-shader]' ? marca : original(selector)) as Document['querySelector']
}

export default function Fondo({ quieto }: { quieto: boolean }) {
  return (
    <div className="e-fondo" aria-hidden="true">
      <MeshGradient style={{ width: '100%', height: '100%' }} colors={['#0c271e', '#12372a', '#1f5c46', '#0c271e', '#6b3a24']}
        distortion={0.85} swirl={0.45} grainOverlay={0.12} speed={quieto ? 0 : 0.35} maxPixelCount={1280 * 720} />
    </div>
  )
}
