import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTACTO } from './src/landing/contacto.ts'

// La dirección pública del sitio vive en UN solo lugar (src/landing/contacto.ts → sitioUrl). Aquí se escribe en lo que
// necesita una URL absoluta: canonical, og:* y JSON-LD de index.html, y robots.txt y sitemap.xml (marcador __SITIO_URL__).
const MARCADOR_SITIO = /__SITIO_URL__/g
function sitioUrl(): Plugin {
  const sitio = CONTACTO.sitioUrl.replace(/\/+$/, '')
  return {
    name: 'petcare:sitio-url',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(MARCADOR_SITIO, sitio) },
    writeBundle(opciones) {
      for (const archivo of ['robots.txt', 'sitemap.xml']) {
        const ruta = join(opciones.dir ?? 'dist', archivo)
        writeFileSync(ruta, readFileSync(ruta, 'utf8').replace(MARCADOR_SITIO, sitio))
      }
    },
  }
}

// Precarga las fuentes del texto en español (subconjunto latino) desde el HTML: sin esto el navegador las descubre
// solo cuando el CSS ya bajó y se aplicó, y el texto de la primera pantalla se pinta con la fuente de respaldo.
function precargaFuentes(): Plugin {
  return {
    name: 'petcare:precarga-fuentes',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const archivos = Object.keys(ctx.bundle ?? {}).filter((f) => /(inter|bricolage-grotesque)-latin-wght-normal-.*\.woff2$/.test(f))
        return archivos.map((f) => ({
          tag: 'link', injectTo: 'head-prepend' as const,
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: '/' + f, crossorigin: '' },
        }))
      },
    },
  }
}

// Rompe la cascada de la primera visita. Cada pantalla es un chunk perezoso, así que sin ayuda el navegador pide
// HTML → JS de arranque → (React pinta) → chunk de la ruta + su CSS → (React pinta) → imagen principal.
// Este script externo (compatible con la CSP script-src 'self') corre en el <head> y, según la ruta y la sesión,
// precarga ya el chunk de la pantalla, su CSS y la imagen de la portada, en paralelo con el JS de arranque.
function precargaRuta(): Plugin {
  return {
    name: 'petcare:precarga-ruta',
    apply: 'build',
    generateBundle(_o, bundle) {
      const chunk = (re: RegExp) => Object.values(bundle).find((b) => b.type === 'chunk' && re.test(b.fileName)) as
        | (typeof bundle)[string] & { viteMetadata?: { importedCss: Set<string> } } | undefined
      const recursos = (re: RegExp) => {
        const c = chunk(re)
        return c ? { js: '/' + c.fileName, css: [...(c.viteMetadata?.importedCss ?? [])].map((f) => '/' + f) } : null
      }
      const asset = (re: RegExp) => { const k = Object.keys(bundle).find((f) => re.test(f)); return k ? '/' + k : null }
      const mapa = {
        landing: recursos(/^assets\/Landing-[\w-]+\.js$/),
        cliente: recursos(/^assets\/AreaCliente-[\w-]+\.js$/),
        personal: recursos(/^assets\/AreaPersonal-[\w-]+\.js$/),
        admin: recursos(/^assets\/AreaAdmin-[\w-]+\.js$/),
        heroe: asset(/^assets\/perro-nariz-[\w-]+\.webp$/) && asset(/^assets\/perro-nariz-480-[\w-]+\.webp$/)
          ? { grande: asset(/^assets\/perro-nariz-(?!480)[\w-]+\.webp$/), chico: asset(/^assets\/perro-nariz-480-[\w-]+\.webp$/) } : null,
        // En escritorio la foto del baño (sección «Servicios») ya entra en la primera pantalla y puede ser el LCP.
        bano: { grande: asset(/^assets\/perro-bano-(?!480)[\w-]+\.webp$/), chico: asset(/^assets\/perro-bano-480-[\w-]+\.webp$/) },
      }
      const codigo = `(function(){var M=${JSON.stringify(mapa)},p=location.pathname,h=document.head,s=null;
try{s=JSON.parse(localStorage.getItem('petcare360.sesion')||'null')}catch(e){}
function l(a){var e=document.createElement('link');for(var k in a)e.setAttribute(k,a[k]);h.appendChild(e)}
function r(x){if(!x)return;l({rel:'modulepreload',href:x.js});x.css.forEach(function(c){l({rel:'preload',as:'style',href:c})})}
if(p==='/'&&!s&&!matchMedia('(display-mode: standalone)').matches){r(M.landing);
if(M.heroe&&M.heroe.chico&&M.heroe.grande)l({rel:'preload',as:'image',href:M.heroe.grande,imagesrcset:M.heroe.chico+' 480w, '+M.heroe.grande+' 900w',imagesizes:'(min-width: 900px) 460px, 90vw',fetchpriority:'high'});
if(M.bano.chico&&M.bano.grande)l({rel:'preload',as:'image',media:'(min-width: 900px)',href:M.bano.grande,imagesrcset:M.bano.chico+' 480w, '+M.bano.grande+' 800w',imagesizes:'440px'})}
else if(p.indexOf('/cliente')===0)r(M.cliente);else if(p.indexOf('/personal')===0)r(M.personal);else if(p.indexOf('/admin')===0)r(M.admin)})();`
      this.emitFile({ type: 'asset', fileName: 'precarga.js', source: codigo })
    },
    transformIndexHtml: () => [{ tag: 'script', attrs: { src: '/precarga.js' }, injectTo: 'head' as const }],
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // Un build sin URL de API produciría una app rota en producción: se falla antes.
  if (command === 'build' && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL es obligatoria para compilar (ver apps/web/.env.example)')
  }
  if (command === 'build' && !CONTACTO.sitioUrl) {
    throw new Error('Falta CONTACTO.sitioUrl en src/landing/contacto.ts (canonical, robots.txt y sitemap.xml la necesitan)')
  }
  return {
    build: {
      rolldownOptions: {
        output: {
          // Bibliotecas de terceros en chunks propios y estables: un despliegue que solo toca el código de la app
          // no invalida la caché de React, el router ni TanStack Query (el nombre lleva hash de contenido).
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
              { name: 'vendor-router', test: /node_modules[\\/]react-router[\\/]/, priority: 20 },
              { name: 'vendor-query', test: /node_modules[\\/]@tanstack[\\/]/, priority: 10 },
            ],
          },
        },
      },
    },
    plugins: [
      react(),
      sitioUrl(),
      precargaFuentes(),
      precargaRuta(),
      VitePWA({
        // «prompt»: la versión nueva queda en espera y la app avisa (EstadoPwa); al pulsar «Actualizar» se activa y se recarga.
        // Así nunca se recarga solo la página con un formulario a medias. Sin acción, se activa al cerrar la app.
        registerType: 'prompt',
        injectRegister: 'script', // registerSW.js externo: compatible con CSP script-src 'self'
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'PetCare 360°',
          short_name: 'PetCare 360',
          description: 'Servicios integrales para mascotas a domicilio: consultas, vacunas, baño y peluquería.',
          lang: 'es-CO',
          dir: 'ltr',
          // El marcador «origen=pwa» permite medir aperturas desde el ícono; la ruta «/» redirige al inicio del rol.
          start_url: '/?origen=pwa',
          scope: '/',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          // Sin bloqueo de orientación: la app es adaptable y el usuario decide si rota el teléfono.
          orientation: 'any',
          categories: ['health', 'lifestyle'],
          // El manifiesto no admite variantes por esquema de color. Se usa el verde de marca en ambos:
          // coincide con la barra superior de la app (clara y oscura) y con el fondo del ícono, así que la
          // pantalla de arranque de Android queda continua y no destella en blanco con el teléfono en modo oscuro.
          background_color: '#0B3B32',
          theme_color: '#0B3B32',
          prefer_related_applications: false,
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          // Accesos del ícono (mantener pulsado). Cada rol solo ve los suyos: si la ruta no es de su rol, la app lo lleva a su inicio.
          shortcuts: [
            { name: 'Agendar cita', short_name: 'Agendar', description: 'Reserva una visita a domicilio', url: '/cliente/agendar?origen=pwa', icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }] },
            { name: 'Mis citas', short_name: 'Citas', description: 'Revisa tus próximas visitas', url: '/cliente/citas?origen=pwa', icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }] },
            { name: 'Mis mascotas', short_name: 'Mascotas', description: 'Perfiles e historial de tus mascotas', url: '/cliente/mascotas?origen=pwa', icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }] },
            { name: 'Agenda del día', short_name: 'Agenda', description: 'Para el equipo de atención', url: '/personal?origen=pwa', icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }] },
          ],
          screenshots: [
            { src: 'screenshots/movil-inicio.png', sizes: '540x1170', type: 'image/png', form_factor: 'narrow', label: 'Inicio del cliente con la próxima visita' },
            { src: 'screenshots/movil-agendar.png', sizes: '540x1170', type: 'image/png', form_factor: 'narrow', label: 'Agendar una visita a domicilio' },
            { src: 'screenshots/escritorio-inicio.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Panel del cliente en pantalla grande' },
          ],
        },
        workbox: {
          // Solo el shell estático. Los datos de la API (otro origen) nunca se guardan en caché:
          // contienen información personal y deben estar siempre al día.
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          // Las capturas del manifiesto solo las descarga el instalador; no hace falta tenerlas sin conexión.
          // Fuentes: solo el subconjunto latino (todo el español). Los demás (cirílico, griego, vietnamita, latino extendido)
          // pesan ~190 KB y retrasan la instalación en redes lentas; si algún día hacen falta, el navegador las pide a la red.
          globIgnores: ['screenshots/**', 'assets/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese,latin-ext}-*.woff2'],
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          clientsClaim: true, // la primera visita ya queda controlada (sin conexión desde el primer uso)
        },
      }),
    ],
  }
})
