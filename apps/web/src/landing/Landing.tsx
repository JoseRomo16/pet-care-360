import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Isotipo } from '../components/ui'
import { CONTACTO, hayContacto } from './contacto'
import perroEspera from './img/perro-espera.webp'
import perroEspera480 from './img/perro-espera-480.webp'
import { useCatalogo } from './catalogo'
import { textoMinutos, useConfiguracion } from '../lib/configuracion'
import { listaLegible } from '../lib/ciudades'
import { useQuieto } from './ui/useQuieto'
import { Hero } from './editorial/Hero'
import { NavFlotante } from './editorial/NavFlotante'
import { Relato } from './editorial/Relato'
import { Planes } from './editorial/Planes'
import { Servicios } from './editorial/Servicios'
import './landing.css'
import './editorial/editorial.css'

const CONFIANZA = [
  { icono: 'puerta', titulo: 'Atención a domicilio', texto: 'La visita ocurre en tu casa: tu mascota no se estresa con el transporte ni la sala de espera.' },
  { icono: 'libro', titulo: 'Historial de cada visita', texto: 'Hallazgos, medicamentos, dosis, peso y próximo control quedan escritos y tú los consultas cuando quieras.' },
  { icono: 'persona', titulo: 'El profesional que corresponde', texto: 'Consultas, vacunas y desparasitación las atiende un médico veterinario; el baño y la peluquería, un estilista.' },
  { icono: 'escudo', titulo: 'Tus datos, con tu autorización', texto: 'Pedimos tu consentimiento de forma expresa, conforme a la Ley 1581 de 2012, antes de crear la cuenta.' },
]

const PREGUNTAS = [
  { p: '¿Qué servicios puedo pedir?', r: 'Consulta general, vacunación, desparasitación y baño con peluquería, todos a domicilio. Arriba ves la duración y el precio de cada uno.' },
  { p: '¿El plan anual se renueva solo?', r: 'No. Los planes anuales son un pago único: al terminar los 365 días o las visitas incluidas, tú decides si compras otro. No hay cobros automáticos.' },
  { p: '¿Cómo se elige quién me atiende?', r: 'Tú eliges el servicio, el día y la hora. El sistema asigna al profesional con menos carga entre quienes pueden hacer ese servicio: un médico veterinario para salud, un estilista para estética.' },
  { p: '¿En qué horario atienden?', r: 'Las visitas se agendan entre las 08:00 y las 18:00, en franjas de 30 minutos.' },
  { p: '¿Qué queda registrado de cada visita?', r: 'Lo que se hizo, medicamento y dosis, recomendaciones, el peso y cuándo toca el siguiente control. Lo ves en el historial de tu mascota y puedes calificar la atención.' },
  { p: '¿Qué incluye un plan?', r: 'Un plan agrupa visitas por adelantado a un precio menor que pagar cada servicio por separado y tiene una vigencia: 30 días el Plan Básico y 90 días el Plan Integral. También hay versiones anuales de 365 días con 15 % menos: doce veces el Básico o cuatro veces el Integral, en un solo pago. Cada servicio incluido se usa un número de veces; al terminarse las veces o la fecha, puedes comprar otro plan. También puedes pagar una sola atención sin plan.' },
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

const ETAPAS = 5
const ANIO = new Date().getFullYear()

function shaderDisponible() {
  if (window.matchMedia('(max-width: 767px)').matches) return false
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const motor = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software/i.test(motor)
}

// El shader baja aparte: el texto no espera por el fondo.
const Fondo = lazy(() => import('./editorial/Fondo'))
const Reserva = lazy(() => import('./editorial/Reserva').then((m) => ({ default: m.Reserva })))

export default function Landing() {
  const quieto = useQuieto()
  // El shader solo corre donde sale a cuenta: pantalla ≥ 768 px, WebGL2 por hardware (no un renderizador por software,
  // que ahogaría el hilo principal) y sin «ahorrar datos». En los demás casos queda el degradado CSS.
  const [conShader] = useState(shaderDisponible)

  // Scroll con inercia. Con un diálogo abierto no interviene.
  useEffect(() => {
    // Scroll nativo en táctiles y pantallas angostas: la inercia no aporta y cuesta JavaScript.
    if (quieto || window.matchMedia('(pointer: coarse), (max-width: 767px)').matches) return
    let destruir = () => {}
    let vivo = true
    // Se carga en reposo: el scroll con inercia no es necesario para pintar la portada.
    const arrancar = () => import('lenis').then(({ default: Lenis }) => {
      if (!vivo) return
      const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.1, prevent: () => !!document.querySelector('[role="dialog"]') })
      destruir = () => lenis.destroy()
    })
    const id = window.setTimeout(() => { void arrancar() }, 600)
    return () => {
      vivo = false
      window.clearTimeout(id)
      destruir()
    }
  }, [quieto])

  const [reserva, setReserva] = useState<string | null>(null)
  const { catalogo, arrancando, guardadoEl } = useCatalogo()
  // Lo que está bajo el relato se monta tras el primer pintado: el titular y la foto no esperan a renderizar toda la página.
  // Por etapas (relato, servicios, planes, confianza y preguntas, cierre y pie) para que ninguna tarea larga bloquee el hilo.
  const [etapa, setEtapa] = useState(0)
  const lista = etapa >= ETAPAS
  useEffect(() => {
    if (etapa >= ETAPAS) return
    const id = window.setTimeout(() => setEtapa((e) => e + 1), etapa === 0 ? 200 : 70)
    return () => window.clearTimeout(id)
  }, [etapa])
  // Un enlace directo como /#planes apunta a algo que aún no existía al cargar: se baja hasta ahí al montarse.
  useEffect(() => {
    if (lista && window.location.hash.length > 1) document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView()
  }, [lista])
  const [montarReserva, setMontarReserva] = useState(false)
  const reservar = (servicio = '') => { setMontarReserva(true); setReserva(servicio) }

  useEffect(() => {
    document.documentElement.classList.add('lp-html')
    return () => document.documentElement.classList.remove('lp-html')
  }, [])
  useEffect(() => { document.title = 'PetCare 360° · Veterinario y peluquería para mascotas a domicilio' }, [])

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
  }, [lista])

  const c = CONTACTO
  // Ciudades y anticipación mínima salen de la API (GET /configuracion); sin respuesta, la portada queda con el texto base.
  const config = useConfiguracion().data
  const preguntas: typeof PREGUNTAS = config?.ciudades.length
    ? [
        { p: '¿En qué ciudad atienden?', r: `Por ahora solo atendemos en ${listaLegible(config.ciudades)}. Si vives en otra ciudad puedes crear tu cuenta, pero todavía no podemos programar visitas allá.` },
        ...PREGUNTAS.map((q) => q.p === '¿En qué horario atienden?'
          ? { ...q, r: `${q.r} Se reservan con al menos ${textoMinutos(config.cita_antelacion_min)} de anticipación.` }
          : q),
      ]
    : PREGUNTAS
  const redes = Object.entries(c.redes).filter(([, url]) => url)

  return (
    <div className="lp">
      <a className="pc-skip" href="#contenido">Saltar al contenido</a>
      <NavFlotante onReservar={() => reservar()} montado={lista} />

      <main id="contenido" tabIndex={-1}>
        <div className="e-tablado">
          {conShader && <Suspense fallback={null}><Fondo quieto={!!quieto} /></Suspense>}
          <Hero onReservar={() => reservar()} />
          {etapa >= 1 && <Relato />}
        </div>
        {etapa >= 2 && (
        <Servicios servicios={catalogo.servicios} onReservar={reservar}
          aviso={arrancando ? 'El servicio está arrancando; la primera consulta puede tardar cerca de un minuto.' : guardadoEl ? `Datos guardados el ${guardadoEl}.` : ''} />)}

        {etapa >= 3 && <Planes servicios={catalogo.servicios} planes={catalogo.planes} onReservar={() => reservar()} />}

        {etapa >= 4 && (<>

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
              {preguntas.map((q) => (
                <details key={q.p}>
                  <summary>{q.p}</summary>
                  <p>{q.r}{'enlace' in q && q.enlace && <Pegar> <Link to="/privacidad">Ver política de privacidad</Link>.</Pegar>}</p>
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
                <Link className="e-btn e-btn--terra" to="/registro">Crear cuenta</Link>
                <Link className="e-btn e-btn--linea" to="/acceso">Ya tengo cuenta</Link>
              </div>
            </div>
          </div>
        </section>
        </>)}
        {!lista && <div className="e-hueco" aria-hidden="true" />}
      </main>

      {lista && <footer className="lp-pie">
        <div className="lp-ancho lp-pie__cols">
          <div className="lp-pie__marca">
            <p className="lp-marca"><Isotipo size={28} />PetCare 360°</p>
            <p>Cuidado de mascotas a domicilio: salud y estética con historial de cada visita.</p>
          </div>
          <nav aria-label="Pie: secciones">
            <h2 className="lp-pie__t">Explora</h2>
            <a href="#servicios">Servicios</a>
            <a href="#relato">Cómo funciona</a>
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
          <p>© {ANIO} PetCare 360°.{c.razonSocial && c.nit ? ` ${c.razonSocial} · NIT ${c.nit}.` : ''}</p>
          <p>Fotografías de referencia con licencia CC0: rawpixel, Sabri Tuzcu, Matt Bango y Andrew Branch.</p>
        </div>
      </footer>}

      {montarReserva && (
        <Suspense fallback={null}>
          <Reserva abierta={reserva !== null} inicial={reserva ?? ''} servicios={catalogo.servicios} onCerrar={() => setReserva(null)} />
        </Suspense>
      )}
    </div>
  )
}
