/**
 * Gato naranja asomado sobre el borde superior de las preguntas frecuentes. Dibujo propio (SVG, < 10 KB).
 * Parpadea, mueve orejas y cola; cuando se abre una pregunta, su pata empuja la tarjeta (clase lp-gato--empuja,
 * puesta desde Landing). Decorativo: aria-hidden, sin foco. Con «reducir movimiento» no hay animación (landing.css).
 */
export function Gato({ empuja }: { empuja: boolean }) {
  return (
    <div className={`lp-gato${empuja ? ' lp-gato--empuja' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 300 200" width="300" height="200" focusable="false">
        <defs>
          <radialGradient id="g-piel" cx=".5" cy=".38" r=".7">
            <stop offset="0" stopColor="#F9BF6E" /><stop offset=".6" stopColor="#E88F3A" /><stop offset="1" stopColor="#B85F22" />
          </radialGradient>
          <linearGradient id="g-ojo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E3E36A" /><stop offset=".55" stopColor="#8DBB45" /><stop offset="1" stopColor="#3F7D3A" />
          </linearGradient>
          <filter id="g-pelo" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".85 .35" numOctaves="2" seed="4" />
            <feColorMatrix values="0 0 0 0 .35  0 0 0 0 .15  0 0 0 0 .02  0 0 0 1.6 -.55" />
          </filter>
          <filter id="g-sombra" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
          <clipPath id="g-cabeza"><ellipse cx="120" cy="124" rx="64" ry="54" /></clipPath>
        </defs>
        <ellipse cx="120" cy="196" rx="86" ry="8" fill="#150a14" opacity=".35" filter="url(#g-sombra)" />
        {/* cola: asoma por la izquierda y se balancea */}
        <g className="lp-gato__cola">
          <path d="M60 196C20 190 8 150 24 118" fill="none" stroke="url(#g-piel)" strokeWidth="16" strokeLinecap="round" />
          <path d="M60 196C20 190 8 150 24 118" fill="none" stroke="#9c4f1b" strokeOpacity=".45" strokeWidth="16" strokeLinecap="round" strokeDasharray="6 12" />
        </g>
        {/* orejas */}
        <g className="lp-gato__oreja lp-gato__oreja--i"><path d="M62 96L56 36L104 70Z" fill="url(#g-piel)" /><path d="M67 86L64 50L92 71Z" fill="#E98E95" /></g>
        <g className="lp-gato__oreja lp-gato__oreja--d"><path d="M178 96L184 36L136 70Z" fill="url(#g-piel)" /><path d="M173 86L176 50L148 71Z" fill="#E98E95" /></g>
        {/* cabeza */}
        <ellipse cx="120" cy="124" rx="64" ry="54" fill="url(#g-piel)" />
        <rect x="56" y="70" width="128" height="108" filter="url(#g-pelo)" clipPath="url(#g-cabeza)" opacity=".5" />
        <g stroke="#8F4515" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M120 74v16M105 76l3 13M135 76l-3 13" />
          <path d="M60 118h14M62 130h12M180 118h-14M178 130h-12" />
        </g>
        {/* hocico */}
        <ellipse cx="108" cy="146" rx="18" ry="13" fill="#FFF2DE" /><ellipse cx="132" cy="146" rx="18" ry="13" fill="#FFF2DE" />
        <path d="M113 132h14l-7 9Z" fill="#E7808B" />
        <path d="M120 141v6M120 147c-4 5-10 5-14 2M120 147c4 5 10 5 14 2" fill="none" stroke="#6B3A26" strokeWidth="1.8" strokeLinecap="round" />
        {/* ojos */}
        <g>
          <ellipse cx="94" cy="118" rx="14" ry="11.5" fill="url(#g-ojo)" /><ellipse cx="146" cy="118" rx="14" ry="11.5" fill="url(#g-ojo)" />
          <ellipse cx="94" cy="118" rx="4.2" ry="10" fill="#10140c" /><ellipse cx="146" cy="118" rx="4.2" ry="10" fill="#10140c" />
          <circle cx="89.5" cy="113" r="3.4" fill="#fff" /><circle cx="141.5" cy="113" r="3.4" fill="#fff" />
          <circle cx="98" cy="123" r="1.6" fill="#fff" opacity=".8" /><circle cx="150" cy="123" r="1.6" fill="#fff" opacity=".8" />
          <g className="lp-gato__parpado">
            <ellipse cx="94" cy="118" rx="15" ry="12.5" fill="#E58A36" /><ellipse cx="146" cy="118" rx="15" ry="12.5" fill="#E58A36" />
            <path d="M80 118q14 6 28 0M132 118q14 6 28 0" fill="none" stroke="#7a3a12" strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
        {/* bigotes */}
        <g stroke="#FFF7E8" strokeOpacity=".9" strokeWidth="1.3" strokeLinecap="round" fill="none">
          <path d="M92 146C70 140 50 138 30 140M92 150C72 152 52 156 34 162M94 142C74 132 56 126 40 122" />
          <path d="M148 146c22-6 42-8 62-6M148 150c20 2 40 6 58 12M146 142c20-10 38-16 54-20" />
        </g>
        {/* patas apoyadas en el borde */}
        <g>
          <ellipse cx="86" cy="190" rx="24" ry="14" fill="url(#g-piel)" /><ellipse cx="154" cy="190" rx="24" ry="14" fill="url(#g-piel)" />
          <path d="M78 184v8M86 183v9M94 184v8M146 184v8M154 183v9M162 184v8" stroke="#7a3a12" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        {/* pata que empuja la tarjeta */}
        <g className="lp-gato__pata">
          <path d="M204 200C206 176 214 160 232 150" fill="none" stroke="url(#g-piel)" strokeWidth="26" strokeLinecap="round" />
          <ellipse cx="236" cy="146" rx="19" ry="15" fill="url(#g-piel)" />
          <path d="M228 140v-7M236 138v-8M244 140v-7" stroke="#7a3a12" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="236" cy="150" rx="7" ry="5" fill="#E7808B" opacity=".85" />
        </g>
      </svg>
    </div>
  )
}
