import { Link } from 'react-router'
import perroNariz from './img/perro-nariz.webp'
import perroNariz480 from './img/perro-nariz-480.webp'

/**
 * Héroe anterior (foto en arco sobre mango). Se conserva para poder volver atrás:
 * en Landing.tsx cambia `HEROE` a 'portada'. Estilos: bloque «Portada» de landing.css.
 */
export function Portada() {
  return (
    <section className="lp-heroe" id="inicio" aria-labelledby="lp-h1">
      <div className="lp-ancho lp-heroe__fila">
        <div className="lp-heroe__texto">
          <h1 id="lp-h1">El veterinario toca a tu puerta.</h1>
          <p>Consultas, vacunas, desparasitación, baño y peluquería para tu mascota, en tu casa y a la hora que elijas. Cada visita queda registrada en su historial.</p>
          <div className="lp-acciones">
            <Link className="lp-btn lp-btn--accion lp-btn--grande" to="/registro">Crear cuenta</Link>
            <a className="lp-enlace" href="#servicios">Ver servicios y precios</a>
          </div>
          <ul className="lp-datos" aria-label="En breve">
            <li>A domicilio</li>
            <li>08:00 a 18:00</li>
            <li>Franjas de 30 min</li>
          </ul>
        </div>
        <div className="lp-puerta-foto">
          <img src={perroNariz} srcSet={`${perroNariz480} 480w, ${perroNariz} 900w`} sizes="(min-width: 900px) 460px, 90vw"
            width={900} height={962} alt="Perro que acerca la nariz a la cámara, como quien sale a recibir" fetchPriority="high" decoding="async" />
        </div>
      </div>
    </section>
  )
}
