import { useEffect, useRef, useState, type ReactNode } from 'react'
import { preload } from 'react-dom'
import { Link } from 'react-router'
import { BotonTema } from '../components/BotonTema'
import { Isotipo } from '../components/ui'
import { CONTACTO, hayContacto } from './contacto'
import perroNariz from './img/perro-nariz.webp'
import perroNariz480 from './img/perro-nariz-480.webp'
import gatoSofa from './img/gato-sofa.webp'
import gatoSofa480 from './img/gato-sofa-480.webp'
import perroBano from './img/perro-bano.webp'
import perroBano480 from './img/perro-bano-480.webp'
import perroEspera from './img/perro-espera.webp'
import perroEspera480 from './img/perro-espera-480.webp'
import './landing.css'

// Catálogo de ejemplo (apps/api/db/seed.sql). Decisión: se mantiene como copia estática en vez de
// pedirlo a la API. La portada es pública y debe pintar sin red ni cold-start del backend (LCP),
// el catálogo cambia rara vez, y un endpoint público solo para esto añade superficie sin ganancia
// clara. Si cambian precios en el seed/catálogo real, actualizar aquí.
const SERVICIOS = [
  { nombre: 'Consulta general', texto: 'Valoración médica en tu casa.', min: 40, precio: '$ 60.000', quien: 'Médico veterinario' },
  { nombre: 'Vacunación', texto: 'Aplicación de vacuna con carné.', min: 20, precio: '$ 45.000', quien: 'Médico veterinario' },
  { nombre: 'Baño y peluquería', texto: 'Baño, secado y corte.', min: 60, precio: '$ 50.000', quien: 'Estilista' },
  { nombre: 'Desparasitación', texto: 'Desparasitación interna y externa.', min: 20, precio: '$ 35.000', quien: 'Médico veterinario' },
]

const PLANES = [
  { nombre: 'Plan Básico', precio: '$ 90.000', vigencia: '30 días', incluye: ['1 consulta general', '1 baño y peluquería'] },
  {
    nombre: 'Plan Integral', precio: '$ 240.000', vigencia: '90 días', destacado: true,
    incluye: ['3 consultas generales', '2 vacunaciones', '3 baños y peluquería', '1 desparasitación'],
  },
]

const PASOS = [
  { titulo: 'Crea tu cuenta', texto: 'Regístrate con tu correo y autoriza el tratamiento de tus datos.' },
  { titulo: 'Registra a tu mascota', texto: 'Guarda su especie, raza, edad y peso una sola vez.' },
  { titulo: 'Elige servicio, día y hora', texto: 'Franjas de 30 minutos entre las 08:00 y las 18:00. Te asignamos a alguien del equipo.' },
  { titulo: 'Abre la puerta', texto: 'El profesional llega a tu dirección. Al terminar, la visita queda en el historial.' },
]

const CONFIANZA = [
  { icono: 'puerta', titulo: 'Atención a domicilio', texto: 'La visita ocurre en tu casa: tu mascota no se estresa con el transporte ni la sala de espera.' },
  { icono: 'libro', titulo: 'Historial de cada visita', texto: 'Hallazgos, medicamentos, dosis, peso y próximo control quedan escritos y tú los consultas cuando quieras.' },
  { icono: 'persona', titulo: 'El profesional que corresponde', texto: 'Consultas, vacunas y desparasitación las atiende un médico veterinario; el baño y la peluquería, un estilista.' },
  { icono: 'escudo', titulo: 'Tus datos, con tu autorización', texto: 'Pedimos tu consentimiento de forma expresa, conforme a la Ley 1581 de 2012, antes de crear la cuenta.' },
]

const PREGUNTAS = [
  { p: '¿Qué servicios puedo pedir?', r: 'Consulta general, vacunación, desparasitación y baño con peluquería, todos a domicilio. Arriba ves la duración y el precio de cada uno.' },
  { p: '¿Cómo se elige quién me atiende?', r: 'Tú eliges el servicio, el día y la hora. El sistema asigna al profesional con menos carga entre quienes pueden hacer ese servicio: un médico veterinario para salud, un estilista para estética.' },
  { p: '¿En qué horario atienden?', r: 'Las visitas se agendan entre las 08:00 y las 18:00, en franjas de 30 minutos.' },
  { p: '¿Qué queda registrado de cada visita?', r: 'Lo que se hizo, medicamento y dosis, recomendaciones, el peso y cuándo toca el siguiente control. Lo ves en el historial de tu mascota y puedes calificar la atención.' },
  { p: '¿Qué incluye un plan?', r: 'Un plan agrupa visitas por adelantado a un precio cerrado y tiene una vigencia: 30 días el Plan Básico y 90 días el Plan Integral. Los servicios incluidos están detallados en cada plan.' },
  { p: '¿Cómo cuidan mis datos y los de mi mascota?', r: 'Solo los usamos para prestarte el servicio y pedimos tu autorización al registrarte. Puedes leer la política completa en la página de privacidad.', enlace: true },
]

const ICONOS: Record<string, ReactNode> = {
  puerta: <path d="M4 21V9l8-6 8 6v12M9 21v-7h6v7" />,
  libro: <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h11M9 8h6" />,
  persona: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 9a7.5 7.5 0 0 1 15 0" />,
  escudo: <path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Zm-3 9 2.2 2.2L15.5 10" />,
}

function Icono({ nombre }: { nombre: string }) {
  return (
    <svg className="lp-icono" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONOS[nombre]}</svg>
  )
}

function Pegar({ children }: { children: ReactNode }) { return <>{children}</> }

export default function Landing() {
  const [menu, setMenu] = useState(false)
  const [scroll, setScroll] = useState(false)
  const botonMenu = useRef<HTMLButtonElement>(null)

  // Precarga de la imagen LCP (React hoistea el <link rel="preload"> al <head>).
  preload(perroNariz, {
    as: 'image', fetchPriority: 'high',
    imageSrcSet: `${perroNariz480} 480w, ${perroNariz} 900w`, imageSizes: '(min-width: 900px) 460px, 90vw',
  })

  useEffect(() => { document.title = 'PetCare 360° · Veterinario y peluquería para mascotas a domicilio' }, [])

  // Barra: sombra al hacer scroll.
  useEffect(() => {
    const f = () => setScroll(window.scrollY > 8)
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])

  // Menú móvil: Escape lo cierra y devuelve el foco al botón.
  useEffect(() => {
    if (!menu) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); botonMenu.current?.focus() } }
    document.addEventListener('keydown', f)
    return () => document.removeEventListener('keydown', f)
  }, [menu])

  // Momento de scroll: las secciones entran al llegar al viewport (solo si no se pidió reducir movimiento).
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const raiz = document.querySelector('.lp')
    raiz?.classList.add('lp-anima')
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('lp-visto'); io.unobserve(e.target) }
    }, { rootMargin: '0px 0px -12% 0px' })
    document.querySelectorAll('.lp-revela').forEach((el) => io.observe(el))
    return () => { io.disconnect(); raiz?.classList.remove('lp-anima') }
  }, [])

  const cerrar = () => setMenu(false)
  const c = CONTACTO
  const redes = Object.entries(c.redes).filter(([, url]) => url)

  return (
    <div className="lp">
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <header className={`lp-barra${scroll ? ' lp-barra--scroll' : ''}`}>
        <div className="lp-ancho lp-barra__fila">
          <a className="lp-marca" href="#inicio" onClick={cerrar}><Isotipo size={32} />PetCare 360°</a>
          <nav className="lp-nav" aria-label="Secciones">
            <a href="#servicios">Servicios</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#planes">Planes</a>
            <a href="#preguntas">Preguntas</a>
          </nav>
          <div className="lp-barra__acciones">
            <BotonTema className="lp-tema" />
            <Link className="lp-btn lp-btn--linea lp-solo-ancho" to="/acceso">Iniciar sesión</Link>
            <Link className="lp-btn lp-btn--pino" to="/registro">Crear cuenta</Link>
            <button ref={botonMenu} type="button" className="lp-hamburguesa" aria-expanded={menu} aria-controls="lp-menu"
              aria-label={menu ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenu((m) => !m)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {menu ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>
        <nav id="lp-menu" className="lp-menu" aria-label="Menú" hidden={!menu}>
          <div className="lp-ancho">
            <a href="#servicios" onClick={cerrar}>Servicios</a>
            <a href="#como-funciona" onClick={cerrar}>Cómo funciona</a>
            <a href="#planes" onClick={cerrar}>Planes</a>
            <a href="#preguntas" onClick={cerrar}>Preguntas</a>
            <Link to="/acceso" onClick={cerrar}>Iniciar sesión</Link>
          </div>
        </nav>
      </header>

      <main id="contenido" tabIndex={-1}>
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
            <div className="lp-puerta">
              <img src={perroNariz} srcSet={`${perroNariz480} 480w, ${perroNariz} 900w`} sizes="(min-width: 900px) 460px, 90vw"
                width={900} height={962} alt="Perro que acerca la nariz a la cámara, como quien sale a recibir" fetchPriority="high" decoding="async" />
            </div>
          </div>
        </section>

        <section className="lp-seccion" id="servicios" aria-labelledby="lp-h-servicios">
          <div className="lp-ancho lp-servicios">
            <div className="lp-revela">
              <h2 id="lp-h-servicios">Lo que llega a tu casa</h2>
              <ul className="lp-lista">
                {SERVICIOS.map((s) => (
                  <li key={s.nombre}>
                    <div>
                      <h3>{s.nombre}</h3>
                      <p>{s.texto}</p>
                      <p className="lp-meta">{s.min} minutos · {s.quien}</p>
                    </div>
                    <strong className="lp-precio"><span className="lp-sr">Precio: </span>{s.precio}</strong>
                  </li>
                ))}
              </ul>
              <p className="lp-nota">Precios en pesos colombianos (COP).</p>
            </div>
            <div className="lp-fotos lp-revela">
              <img className="lp-fotos__alta" src={perroBano} srcSet={`${perroBano480} 480w, ${perroBano} 800w`} sizes="(min-width: 900px) 440px, 90vw"
                width={800} height={532} loading="lazy" decoding="async" alt="Perro pequeño recibiendo un baño" />
              <img src={gatoSofa} srcSet={`${gatoSofa480} 480w, ${gatoSofa} 960w`} sizes="(min-width: 900px) 440px, 90vw"
                width={960} height={640} loading="lazy" decoding="async" alt="Gato dormido sobre el brazo de un sofá amarillo" />
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-pino" id="como-funciona" aria-labelledby="lp-h-pasos">
          <div className="lp-ancho">
            <h2 id="lp-h-pasos" className="lp-revela">De tu teléfono a tu sala</h2>
            <ol className="lp-pasos">
              {PASOS.map((p, i) => (
                <li key={p.titulo} className="lp-revela" style={{ transitionDelay: `${i * 80}ms` }}>
                  <span className="lp-pasos__num" aria-hidden="true">{i + 1}</span>
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-seccion" aria-labelledby="lp-h-historial">
          <div className="lp-ancho lp-historial">
            <div className="lp-revela">
              <h2 id="lp-h-historial">Cada visita queda escrita</h2>
              <p>Qué se hizo, qué medicamento y en qué dosis, las recomendaciones, el peso y cuándo toca el próximo control. Tú lo consultas cuando quieras y calificas la atención.</p>
            </div>
            <figure className="lp-ficha lp-revela" aria-label="Ejemplo de un registro de visita">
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

        <section className="lp-seccion lp-mango" id="planes" aria-labelledby="lp-h-planes">
          <div className="lp-ancho">
            <h2 id="lp-h-planes" className="lp-revela">Planes para no estar pendiente</h2>
            <div className="lp-planes">
              {PLANES.map((p) => (
                <article key={p.nombre} className={`lp-plan lp-revela${p.destacado ? ' lp-plan--destacado' : ''}`}>
                  <h3>{p.nombre}</h3>
                  <p className="lp-plan__precio"><strong>{p.precio}</strong> por {p.vigencia}</p>
                  <ul>{p.incluye.map((x) => <li key={x}>{x}</li>)}</ul>
                  <Link className="lp-btn lp-btn--pino" to="/registro">Crear cuenta para contratar<span className="lp-sr"> {p.nombre}</span></Link>
                </article>
              ))}
            </div>
            <p className="lp-nota lp-nota--mango">Precios en pesos colombianos (COP). Contratas el plan desde tu cuenta.</p>
          </div>
        </section>

        <section className="lp-seccion" aria-labelledby="lp-h-confianza">
          <div className="lp-ancho">
            <h2 id="lp-h-confianza" className="lp-revela">Por qué confiar tu mascota a PetCare 360°</h2>
            <ul className="lp-confianza">
              {CONFIANZA.map((x, i) => (
                <li key={x.titulo} className="lp-revela" style={{ transitionDelay: `${i * 60}ms` }}>
                  <Icono nombre={x.icono} />
                  <h3>{x.titulo}</h3>
                  <p>{x.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-seccion lp-faq" id="preguntas" aria-labelledby="lp-h-faq">
          <div className="lp-ancho lp-faq__fila">
            <h2 id="lp-h-faq" className="lp-revela">Preguntas frecuentes</h2>
            <div className="lp-revela">
              {PREGUNTAS.map((q) => (
                <details key={q.p}>
                  <summary>{q.p}</summary>
                  <p>{q.r}{q.enlace && <Pegar> <Link to="/privacidad">Ver política de privacidad</Link>.</Pegar>}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-cierre" aria-labelledby="lp-h-cierre">
          <div className="lp-ancho lp-cierre__fila">
            <img src={perroEspera} srcSet={`${perroEspera480} 480w, ${perroEspera} 800w`} sizes="(min-width: 900px) 540px, 90vw"
              width={800} height={533} loading="lazy" decoding="async" alt="Perro asomado sobre el respaldo de un sillón, esperando" />
            <div className="lp-revela">
              <h2 id="lp-h-cierre">Alguien ya está esperando visita</h2>
              <p>Crea la cuenta, agrega a tu mascota y agenda la primera.</p>
              <div className="lp-acciones">
                <Link className="lp-btn lp-btn--mango lp-btn--grande" to="/registro">Crear cuenta</Link>
                <Link className="lp-btn lp-btn--clara lp-btn--grande" to="/acceso">Ya tengo cuenta</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-pie">
        <div className="lp-ancho lp-pie__cols">
          <div className="lp-pie__marca">
            <p className="lp-marca"><Isotipo size={28} />PetCare 360°</p>
            <p>Cuidado de mascotas a domicilio: salud y estética con historial de cada visita.</p>
          </div>
          <nav aria-label="Pie: secciones">
            <h2 className="lp-pie__t">Explora</h2>
            <a href="#servicios">Servicios</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#planes">Planes</a>
            <a href="#preguntas">Preguntas</a>
          </nav>
          <nav aria-label="Pie: cuenta y legal">
            <h2 className="lp-pie__t">Cuenta y legal</h2>
            <Link to="/acceso">Iniciar sesión</Link>
            <Link to="/registro">Crear cuenta</Link>
            <Link to="/privacidad">Política de privacidad</Link>
            <Link to="/terminos">Términos y condiciones</Link>
          </nav>
          {(hayContacto() || redes.length > 0) && (
            <div>
              <h2 className="lp-pie__t">Contacto</h2>
              {c.correo && <a href={`mailto:${c.correo}`}>{c.correo}</a>}
              {c.telefono && <a href={`tel:${c.telefono.replace(/[^\d+]/g, '')}`}>{c.telefono}</a>}
              {c.whatsapp && <a href={`https://wa.me/${c.whatsapp}`} rel="noopener noreferrer">WhatsApp</a>}
              {c.direccion && <p>{c.direccion}</p>}
              {redes.map(([n, url]) => <a key={n} href={url} rel="noopener noreferrer" className="lp-cap">{n}</a>)}
            </div>
          )}
        </div>
        <div className="lp-ancho lp-pie__base">
          <p>© {new Date().getFullYear()} PetCare 360°.{c.razonSocial && c.nit ? ` ${c.razonSocial} · NIT ${c.nit}.` : ''}</p>
          <p>Fotografías de referencia con licencia CC0: rawpixel, Sabri Tuzcu, Matt Bango y Andrew Branch.</p>
        </div>
      </footer>
    </div>
  )
}
