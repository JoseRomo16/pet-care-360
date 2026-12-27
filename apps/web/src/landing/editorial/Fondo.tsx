// Fondo vivo del escenario (Paper Shaders, Apache-2.0, WebGL2). Con movimiento reducido queda quieto.
import { MeshGradient } from '@paper-design/shaders-react'

export default function Fondo({ quieto }: { quieto: boolean }) {
  return (
    <div className="e-fondo" aria-hidden="true">
      <MeshGradient style={{ width: '100%', height: '100%' }} colors={['#0c271e', '#12372a', '#1f5c46', '#0c271e', '#6b3a24']}
        distortion={0.85} swirl={0.45} grainOverlay={0.12} speed={quieto ? 0 : 0.35} maxPixelCount={1280 * 720} />
    </div>
  )
}
