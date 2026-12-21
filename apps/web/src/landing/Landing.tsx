import { useEffect } from 'react'
import { Link } from 'react-router'
import { Isotipo } from '../components/ui'
import perroNariz from './img/perro-nariz.webp'
import gatoSofa from './img/gato-sofa.webp'
import perroBano from './img/perro-bano.webp'
import perroEspera from './img/perro-espera.webp'
import './landing.css'

// Datos del catálogo de ejemplo (apps/api/db/seed.sql). La API del catálogo exige sesión,
// así que la portada los lleva escritos: actualizar aquí si cambia el catálogo.
const SERVICIOS = [
  { nombre: 'Consulta general', texto: 'Valoración médica en tu casa.', min: 40, precio: '$ 60.000' },
  { nombre: 'Vacunación', texto: 'Aplicación de vacuna con carné.', min: 20, precio: '$ 45.000' },
  { nombre: 'Baño y peluquería', texto: 'Baño, secado y corte.', min: 60, precio: '$ 50.000' },
  { nombre: 'Desparasitación', texto: 'Desparasitación interna y externa.', min: 20, precio: '$ 35.000' },
]

const PLANES = [
  { nombre: 'Plan Básico', precio: '$ 90.000', vigencia: '30 días', incluye: ['1 consulta general', '1 baño y peluquería'] },
  {
    nombre: 'Plan Integral', precio: '$ 240.000', vigencia: '90 días',
    incluye: ['3 consultas generales', '2 vacunaciones', '3 baños y peluquería', '1 desparasitación'],
  },
]

const PASOS = [
  { titulo: 'Registra a tu mascota', texto: 'Crea tu cuenta y guarda su especie, raza, edad y peso.' },
  { titulo: 'Elige servicio, día y hora', texto: 'Franjas de 30 minutos entre las 08:00 y las 18:00. Te asignamos a alguien del equipo.' },
  { titulo: 'Abre la puerta', texto: 'El profesional llega a tu dirección. Al terminar, la visita queda en el historial.' },
]

export default function Landing() {
  useEffect(() => { document.title = 'PetCare 360° · Cuidado de mascotas a domicilio' }, [])
  return (
    <div className="lp">
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <header className="lp-barra">
        <div className="lp-ancho lp-barra__fila">
          <a className="lp-marca" href="#contenido"><Isotipo size={32} />PetCare 360°</a>
          <nav className="lp-nav" aria-label="Secciones">
            <a href="#servicios">Servicios</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#planes">Planes</a>
          </nav>
          <div className="lp-barra__acciones">
            <Link className="lp-btn lp-btn--linea" to="/acceso">Ingresar</Link>
            <Link className="lp-btn lp-btn--pino lp-solo-ancho" to="/registro">Crear cuenta</Link>
          </div>
        </div>
      </header>

      <main id="contenido" tabIndex={-1}>
        <section className="lp-heroe">
          <div className="lp-ancho lp-heroe__fila">
            <div className="lp-heroe__texto">
              <h1>El veterinario toca a tu puerta.</h1>
              <p>Consultas, vacunas, desparasitación, baño y peluquería para tu mascota, en tu casa y a la hora que elijas.</p>
              <div className="lp-acciones">
                <Link className="lp-btn lp-btn--accion" to="/registro">Crear cuenta</Link>
                <a className="lp-btn lp-btn--linea" href="#servicios">Ver servicios y precios</a>
              </div>
            </div>
            <div className="lp-puerta">
              <img src={perroNariz} width={900} height={962} alt="Perro que acerca la nariz a la cámara, como quien sale a recibir" fetchPriority="high" />
            </div>
          </div>
        </section>

        <section className="lp-seccion" id="servicios">
          <div className="lp-ancho lp-servicios">
            <div>
              <h2>Lo que llega a tu casa</h2>
              <ul className="lp-lista">
                {SERVICIOS.map((s) => (
                  <li key={s.nombre}>
                    <div>
                      <h3>{s.nombre}</h3>
                      <p>{s.texto} Dura {s.min} minutos.</p>
                    </div>
                    <strong className="lp-precio">{s.precio}</strong>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lp-fotos">
              <img className="lp-fotos__alta" src={perroBano} width={800} height={532} loading="lazy" alt="Perro pequeño recibiendo un baño" />
              <img src={gatoSofa} width={960} height={640} loading="lazy" alt="Gato dormido sobre el brazo de un sofá amarillo" />
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-pino" id="como-funciona">
          <div className="lp-ancho">
            <h2>De tu teléfono a tu sala</h2>
            <ol className="lp-pasos">
              {PASOS.map((p, i) => (
                <li key={p.titulo}>
                  <span className="lp-pasos__num" aria-hidden="true">{i + 1}</span>
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-seccion">
          <div className="lp-ancho lp-historial">
            <div>
              <h2>Cada visita queda escrita</h2>
              <p>Qué se hizo, qué medicamento y en qué dosis, las recomendaciones, el peso y cuándo toca el próximo control. Tú lo consultas cuando quieras y calificas la atención.</p>
            </div>
            <figure className="lp-ficha" aria-label="Ejemplo de un registro de visita">
              <figcaption><strong>Firulais</strong><span>Ejemplo de registro</span></figcaption>
              <dl>
                <div><dt>Visita</dt><dd>Consulta de control</dd></div>
                <div><dt>Hallazgo</dt><dd>Buen estado de salud, piel y oídos sanos</dd></div>
                <div><dt>Peso</dt><dd>12,5 kg</dd></div>
                <div><dt>Recomendación</dt><dd>Mantener la dieta y los paseos diarios</dd></div>
              </dl>
            </figure>
          </div>
        </section>

        <section className="lp-seccion lp-mango" id="planes">
          <div className="lp-ancho">
            <h2>Planes para no estar pendiente</h2>
            <div className="lp-planes">
              {PLANES.map((p) => (
                <article key={p.nombre} className="lp-plan">
                  <h3>{p.nombre}</h3>
                  <p className="lp-plan__precio"><strong>{p.precio}</strong> por {p.vigencia}</p>
                  <ul>{p.incluye.map((x) => <li key={x}>{x}</li>)}</ul>
                  <Link className="lp-btn lp-btn--pino" to="/registro">Crear cuenta</Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-cierre">
          <div className="lp-ancho lp-cierre__fila">
            <img src={perroEspera} width={800} height={533} loading="lazy" alt="Perro asomado sobre el respaldo de un sillón, esperando" />
            <div>
              <h2>Alguien ya está esperando visita</h2>
              <p>Crea la cuenta, agrega a tu mascota y agenda la primera.</p>
              <div className="lp-acciones">
                <Link className="lp-btn lp-btn--mango" to="/registro">Crear cuenta</Link>
                <Link className="lp-btn lp-btn--clara" to="/acceso">Ya tengo cuenta</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-pie">
        <div className="lp-ancho">
          <p className="lp-marca"><Isotipo size={28} />PetCare 360°</p>
          <p>Cuidado de mascotas a domicilio. Los veterinarios y el equipo de atención ingresan por el <Link to="/acceso">mismo acceso</Link>.</p>
          <p>Fotografías de referencia con licencia CC0: rawpixel, Sabri Tuzcu, Matt Bango y Andrew Branch.</p>
        </div>
      </footer>
    </div>
  )
}
