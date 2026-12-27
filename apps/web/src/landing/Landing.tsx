import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Bath, Bug, PawPrint, Stethoscope, Syringe } from 'lucide-react'
import { BotonTema } from '../components/BotonTema'
import { Isotipo } from '../components/ui'
import { CONTACTO, hayContacto } from './contacto'
import perroNariz from './img/perro-nariz.webp'
import perroBano from './img/perro-bano.webp'
import { useCatalogo, type ServicioVista } from './catalogo'
import { Gato } from './Gato'
import { Portada } from './Portada'
import { Puerta } from './Puerta'
import { Recorrido } from './Recorrido'
import { BentoCard, BentoGrid } from './ui/BentoGrid'
import './tailwind.css'
import './landing.css'

/** Héroe activo. 'portada' vuelve a la foto anterior (componente Portada) sin tocar nada más. */
const HEROE: 'puerta' | 'portada' = 'puerta'

const PASOS = [
  { titulo: 'Crea tu cuenta', texto: 'Regístrate con tu correo y autoriza el tratamiento de tus datos.' },
  { titulo: 'Registra a tu mascota', texto: 'Guarda su especie, raza, edad y peso una sola vez.' },
  { titulo: 'Elige servicio, día y hora', texto: 'Franjas de 30 minutos entre las 08:00 y las 18:00. Te asignamos a alguien del equipo.' },
  { titulo: 'Abre la puerta', texto: 'El profesional llega a tu dirección. Al terminar, la visita queda en el historial.' },
]

const CONFIANZA = [
  { icono: 'puerta', clase: 'mango', titulo: 'Atención a domicilio', texto: 'La visita ocurre en tu casa: tu mascota no se estresa con el transporte ni la sala de espera.' },
  { icono: 'libro', clase: 'pino', titulo: 'Historial de cada visita', texto: 'Hallazgos, medicamentos, dosis, peso y próximo control quedan escritos y tú los consultas cuando quieras.' },
  { icono: 'persona', clase: 'bugambilia', titulo: 'El profesional que corresponde', texto: 'Consultas, vacunas y desparasitación las atiende un médico veterinario; el baño y la peluquería, un estilista.' },
  { icono: 'escudo', clase: 'turquesa', titulo: 'Tus datos, con tu autorización', texto: 'Pedimos tu consentimiento de forma expresa, conforme a la Ley 1581 de 2012, antes de crear la cuenta.' },
]

const REGISTRO = [
  ['Visita', 'Consulta de control'],
  ['Hallazgo', 'Buen estado de salud, piel y oídos sanos'],
  ['Peso', '12,5 kg'],
  ['Recomendación', 'Mantener la dieta y los paseos diarios'],
  ['Próximo control', 'Dentro de seis meses'],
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

/** Ícono y composición de cada servicio del catálogo (por nombre, porque los ids de la API son numéricos). */
function iconoDe(s: ServicioVista) {
  const n = s.nombre.toLowerCase()
  if (/vacun/.test(n)) return Syringe
  if (/ba[ñn]o|peluq/.test(n)) return Bath
  if (/desparas/.test(n)) return Bug
  if (/consulta/.test(n)) return Stethoscope
  return PawPrint
}
const TONOS = ['pino', 'claro', 'claro', 'mango'] as const
const ANCHOS = ['tw:md:col-span-2', '', '', 'tw:md:col-span-2']

function fondoDe(s: ServicioVista, i: number) {
  const n = s.nombre.toLowerCase()
  const foto = /consulta/.test(n) ? perroNariz : /ba[ñn]o|peluq/.test(n) ? perroBano : null
  if (foto) {
    return <img src={foto} alt="" loading="lazy" decoding="async" className="lp-bento__foto" />
  }
  const Icon = iconoDe(s)
  return <Icon className="lp-bento__marca" strokeWidth={1.2} aria-hidden="true" data-i={i} />
}

export default function Landing() {
  const [menu, setMenu] = useState(false)
  const [scroll, setScroll] = useState(false)
  const [empuja, setEmpuja] = useState(false)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const temporizador = useRef(0)
  const { catalogo, arrancando, guardadoEl } = useCatalogo()

  useEffect(() => { document.title = 'PetCare 360° · Veterinario y peluquería para mascotas a domicilio' }, [])

  // Barra: transparente sobre el héroe, crema al bajar.
  useEffect(() => {
    const f = () => setScroll(window.scrollY > 24)
    f()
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

  // Las secciones entran al llegar al viewport; el historial se «escribe» campo por campo (solo sin reducir movimiento).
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

  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  // Al abrir una pregunta el gato empuja la tarjeta (nada de esto corre con «reducir movimiento»).
  const alAbrir = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    const d = e.currentTarget
    if (!d.open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setEmpuja(false)
    d.classList.remove('lp-empujada')
    window.clearTimeout(temporizador.current)
    requestAnimationFrame(() => {
      setEmpuja(true); d.classList.add('lp-empujada')
      temporizador.current = window.setTimeout(() => { setEmpuja(false); d.classList.remove('lp-empujada') }, 1300)
    })
  }

  const cerrar = () => setMenu(false)
  const c = CONTACTO
  const redes = Object.entries(c.redes).filter(([, url]) => url)

  return (
    <div className="lp">
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <header className={`lp-barra${scroll || menu ? ' lp-barra--scroll' : ''}`}>
        <div className="lp-ancho lp-barra__fila">
          <a className="lp-marca" href="#inicio" onClick={cerrar}><Isotipo size={32} />PetCare 360°</a>
          <nav className="lp-nav" aria-label="Secciones">
            <a href="#servicios">Servicios</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#planes">Planes</a>
            <a href="#preguntas">Preguntas</a>
          </nav>
          <div className="lp-barra__acciones">
            <BotonTema className="lp-tema lp-tema--barra" />
            <Link className="lp-btn lp-btn--linea lp-solo-ancho" to="/acceso">Iniciar sesión</Link>
            <Link className="lp-btn lp-btn--accion" to="/registro">Crear cuenta</Link>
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
            <div className="lp-menu__tema"><span>Apariencia</span><BotonTema className="lp-tema" /></div>
          </div>
        </nav>
      </header>

      <main id="contenido" tabIndex={-1}>
        {HEROE === 'puerta' ? <Puerta /> : <Portada />}

        <section className="lp-seccion lp-lienzo" id="servicios" aria-labelledby="lp-h-servicios">
          <div className="lp-ancho">
            <div className="lp-revela lp-cabeza">
              <h2 id="lp-h-servicios">Lo que llega a tu casa</h2>
              <p>Cada servicio lo hace la persona que corresponde, en tu sala y a la hora que elijas.</p>
            </div>
            <div className="lp-revela">
              <BentoGrid aria-label="Servicios y precios">
                {catalogo.servicios.map((s, i) => {
                  const tono = TONOS[i % TONOS.length]
                  return (
                    <BentoCard key={s.id} nombre={s.nombre} Icon={iconoDe(s)} descripcion={s.texto}
                      detalle={`${s.min} minutos · ${s.quien}`} precio={s.precio} tono={tono}
                      className={ANCHOS[i % ANCHOS.length]} fondo={fondoDe(s, i)}
                      accion={<Link className={`lp-btn lp-btn--chico ${tono === 'pino' ? 'lp-btn--mango' : tono === 'mango' ? 'lp-btn--pino' : 'lp-btn--accion'}`} to="/registro">Agendar<span className="lp-sr">: {s.nombre}</span></Link>} />
                  )
                })}
              </BentoGrid>
              <p className="lp-nota">Precios en pesos colombianos (COP).</p>
              <p className="lp-nota" role="status">
                {arrancando && 'El servicio está arrancando; la primera consulta puede tardar cerca de un minuto.'}
                {!arrancando && guardadoEl && `Datos guardados el ${guardadoEl}.`}
              </p>
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-pino" id="como-funciona" aria-labelledby="lp-h-pasos">
          <div className="lp-ancho">
            <h2 id="lp-h-pasos" className="lp-revela">De tu teléfono a tu sala</h2>
            <Recorrido pasos={PASOS} />
          </div>
        </section>

        <section className="lp-seccion lp-lienzo" aria-labelledby="lp-h-historial">
          <div className="lp-ancho lp-historial">
            <div className="lp-revela">
              <h2 id="lp-h-historial">Cada visita queda escrita</h2>
              <p>Qué se hizo, qué medicamento y en qué dosis, las recomendaciones, el peso y cuándo toca el próximo control. Tú lo consultas cuando quieras y calificas la atención.</p>
            </div>
            <figure className="lp-ficha lp-escribe lp-revela" aria-label="Ejemplo de un registro de visita">
              <figcaption><strong>Firulais</strong><span>Ejemplo de registro</span></figcaption>
              <dl>
                {REGISTRO.map(([t, v], i) => (
                  <div key={t} style={{ '--i': i } as React.CSSProperties}><dt>{t}</dt><dd><span>{v}</span></dd></div>
                ))}
              </dl>
            </figure>
          </div>
        </section>

        <section className="lp-seccion lp-lienzo lp-lienzo--plan" id="planes" aria-labelledby="lp-h-planes">
          <div className="lp-ancho">
            <h2 id="lp-h-planes" className="lp-revela">Planes para no estar pendiente</h2>
            <div className="lp-planes">
              {catalogo.planes.map((p) => (
                <article key={p.id} className={`lp-plan lp-revela${p.destacado ? ' lp-plan--destacado' : ''}`}>
                  {p.destacado && <p className="lp-plan__sello">El más completo</p>}
                  <h3>{p.nombre}</h3>
                  <p className="lp-plan__precio"><strong>{p.precio}</strong> por {p.vigencia}</p>
                  <ul>{p.incluye.map((x) => <li key={x}>{x}</li>)}</ul>
                  <Link className={`lp-btn ${p.destacado ? 'lp-btn--mango' : 'lp-btn--pino'}`} to="/registro">Crear cuenta para contratar<span className="lp-sr"> {p.nombre}</span></Link>
                </article>
              ))}
            </div>
            <p className="lp-nota">Precios en pesos colombianos (COP). Contratas el plan desde tu cuenta.</p>
          </div>
        </section>

        <section className="lp-seccion lp-lienzo" aria-labelledby="lp-h-confianza">
          <div className="lp-ancho">
            <h2 id="lp-h-confianza" className="lp-revela">Por qué confiar tu mascota a PetCare 360°</h2>
            <ul className="lp-confianza">
              {CONFIANZA.map((x, i) => (
                <li key={x.titulo} className={`lp-revela lp-confianza--${x.clase}`} style={{ transitionDelay: `${i * 60}ms` }}>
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
            <div className="lp-faq__lista">
              <Gato empuja={empuja} />
              {PREGUNTAS.map((q) => (
                <details key={q.p} onToggle={alAbrir}>
                  <summary>{q.p}</summary>
                  <p>{q.r}{q.enlace && <Pegar> <Link to="/privacidad">Ver política de privacidad</Link>.</Pegar>}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-seccion lp-cierre" aria-labelledby="lp-h-cierre">
          <div className="lp-ancho lp-cierre__fila lp-revela">
            <div>
              <h2 id="lp-h-cierre">Alguien ya está esperando visita</h2>
              <p>Crea la cuenta, agrega a tu mascota y agenda la primera.</p>
            </div>
            <div className="lp-acciones">
              <Link className="lp-btn lp-btn--mango" to="/registro">Crear cuenta</Link>
              <Link className="lp-btn lp-btn--clara" to="/acceso">Ya tengo cuenta</Link>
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
          <p>Fotografías de referencia con licencia CC0: rawpixel y Matt Bango. La puerta y el gato son dibujos propios.</p>
        </div>
      </footer>
    </div>
  )
}
