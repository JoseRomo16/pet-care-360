import { Iman, Palabras } from '../ui/Movimiento'
import perroNariz from '../img/perro-nariz.webp'
import perroNariz480 from '../img/perro-nariz-480.webp'

export function Hero({ onReservar }: { onReservar: () => void }) {
  return (
    <section className="e-hero e-ancho" id="inicio" aria-labelledby="lp-h1">
      <div className="e-hero__texto">
        <p className="e-rotulo">Veterinario y peluquería a domicilio</p>
        <h1 id="lp-h1"><Palabras texto="El veterinario toca a tu puerta." retraso={0.1} ya /></h1>
        <p className="e-hero__entrada">Consultas, vacunas, desparasitación, baño y peluquería para tu mascota, en tu casa. Cada visita queda registrada en su historial.</p>
        <div className="e-fila">
          <Iman><button type="button" className="e-btn e-btn--terra" onClick={onReservar}>Reservar visita</button></Iman>
          <Iman><a className="e-btn e-btn--linea" href="#servicios">Ver servicios y precios</a></Iman>
        </div>
      </div>
      <div className="e-hero__visual">
        <img src={perroNariz} srcSet={`${perroNariz480} 480w, ${perroNariz} 900w`} sizes="(min-width: 900px) 480px, 90vw"
          width={900} height={962} alt="Perro que acerca la nariz a la cámara, como quien sale a recibir" decoding="async" fetchPriority="high" />
        <div className="e-flota e-flota--a" aria-hidden="true">
          <div><small>Ejemplo de reserva</small><strong>Consulta general</strong><span>En tu casa · 40 min</span></div>
        </div>
        <div className="e-flota e-flota--b" aria-hidden="true">
          <div><small>Historial de Firulais</small><strong>Peso 12,5 kg</strong><span>Piel y oídos sanos</span></div>
        </div>
      </div>
    </section>
  )
}
