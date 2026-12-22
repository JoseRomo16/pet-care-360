#!/usr/bin/env node
/**
 * Previsualización de producción para probar en teléfonos reales (misma red Wi-Fi o por túnel HTTPS).
 *
 *   npm run preview:lan                      compila y sirve en http://0.0.0.0:4173
 *   npm run preview:lan -- --port 4176       otro puerto
 *   npm run preview:lan -- --no-build        reutiliza dist/ (ya compilado con VITE_API_URL=/api/v1)
 *   npm run preview:lan -- --api http://localhost:3000   dónde está la API local
 *
 * Qué hace:
 *  1. Compila con VITE_API_URL=/api/v1: la app llama a su propio origen y este servidor reenvía /api/* a la API local.
 *     Así no hace falta CORS ni exponer la API, y un único túnel HTTPS (cloudflared) cubre app y API.
 *  2. Sirve dist/ con las MISMAS cabeceras y reescrituras que Vercel (apps/web/vercel.json), incluida la CSP.
 *  3. Imprime las URL de la red local.
 *
 * Ojo: el service worker y la instalación PWA exigen HTTPS o localhost. Por http://192.168.x.x la app funciona
 * (diseño, teclado, cámara) pero NO se puede instalar: para eso usa el túnel o el reenvío de puertos de Chrome
 * (ver specs/pwa-moviles.md).
 */
import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { networkInterfaces } from 'node:os'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(raiz, 'dist')
const args = process.argv.slice(2)
const valor = (n, def) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : def }
const puerto = Number(valor('--port', '4173'))
const api = new URL(valor('--api', 'http://localhost:3000'))

if (!args.includes('--no-build')) {
  console.log('Compilando con VITE_API_URL=/api/v1 …')
  const r = spawnSync('npm', ['run', 'build'], { cwd: raiz, stdio: 'inherit', shell: true, env: { ...process.env, VITE_API_URL: '/api/v1' } })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
if (!existsSync(join(dist, 'index.html'))) { console.error('No hay dist/. Ejecuta sin --no-build.'); process.exit(1) }

// Cabeceras de vercel.json (la fuente de verdad de la CSP).
const vercel = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'))
const reglas = (vercel.headers ?? []).map((h) => ({
  re: new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*') + '$'),
  headers: Object.fromEntries(h.headers.map(({ key, value }) => [key, value])),
}))

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
}

function resolverArchivo(ruta) {
  const limpia = normalize(decodeURIComponent(ruta.split('?')[0])).replace(/^([/\\])+/, '')
  const abs = join(dist, limpia)
  if (abs !== dist && !abs.startsWith(dist + sep)) return null
  if (existsSync(abs) && statSync(abs).isFile()) return abs
  if (ruta.startsWith('/assets/')) return null // como Vercel: sin reescritura para /assets
  return join(dist, 'index.html') // reescritura SPA
}

const servidor = createServer((req, res) => {
  const url = req.url ?? '/'
  const ruta = url.split('?')[0]

  if (ruta.startsWith('/api/')) { // proxy hacia la API local
    const p = httpRequest({ host: api.hostname, port: api.port, path: url, method: req.method,
      headers: { ...req.headers, host: api.host, 'x-forwarded-host': req.headers.host ?? '', 'x-forwarded-proto': 'http' } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res)
    })
    p.on('error', () => { res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"error":{"code":"API_NO_DISPONIBLE","message":"La API local no responde en ' + api.origin + '"}}') })
    req.pipe(p)
    return
  }

  const archivo = resolverArchivo(ruta)
  const cabeceras = {}
  for (const r of reglas) if (r.re.test(ruta)) Object.assign(cabeceras, r.headers)
  if (!archivo) { res.writeHead(404, cabeceras); res.end('No encontrado'); return }
  res.writeHead(200, { ...cabeceras, 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream' })
  createReadStream(archivo).pipe(res)
})

servidor.listen(puerto, '0.0.0.0', () => {
  console.log(`\nPetCare 360 (producción) en:\n  http://localhost:${puerto}`)
  for (const lista of Object.values(networkInterfaces()))
    for (const i of lista ?? []) if (i.family === 'IPv4' && !i.internal) console.log(`  http://${i.address}:${puerto}   (teléfono en la misma red Wi-Fi)`)
  console.log(`API local: ${api.origin} (reenviada en /api/v1). Ctrl+C para detener.\n`)
})
