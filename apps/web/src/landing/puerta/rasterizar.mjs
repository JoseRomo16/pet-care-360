// Rasteriza img/puerta.svg con Chromium headless (los filtros SVG pesados son lentos en teléfonos: el héroe usa el raster).
// Uso (desde apps/web):  SHARP_DIR=<carpeta con node_modules/sharp> node src/landing/puerta/rasterizar.mjs [calidad]
// Sharp NO es dependencia del proyecto: instálalo en una carpeta temporal (npm i sharp).
// Salida: img/puerta-escritorio.{webp,avif} (1920×1080) e img/puerta-movil.{webp,avif} (800×1360, recorte 1000×1700 de la escena), más PNG de control en OUT_DIR.
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { chromium } from '@playwright/test'

const AQUI = dirname(fileURLToPath(import.meta.url))
const IMG = join(AQUI, '..', 'img')
const OUT = process.env.OUT_DIR ?? IMG
mkdirSync(OUT, { recursive: true })
const sharp = createRequire(join(process.env.SHARP_DIR, 'x.cjs'))('sharp')
const q = Number(process.argv[2] ?? 62)

const svg = readFileSync(join(IMG, 'puerta.svg'), 'utf8')
const RECORTES = {
  escritorio: { vb: '200 0 1920 1080', w: 1920, h: 1080, webp: q, avif: q - 12 },
  movil: { vb: '1000 -610 1000 1700', w: 800, h: 1360, webp: q - 4, avif: q - 16 },
}

const navegador = await chromium.launch()
try {
  for (const [nombre, r] of Object.entries(RECORTES)) {
    const pagina = await navegador.newPage({ viewport: { width: r.w, height: r.h }, deviceScaleFactor: 1 })
    const dibujo = svg.replace(/viewBox="[^"]+" width="\d+" height="\d+"/, `viewBox="${r.vb}" width="${r.w}" height="${r.h}"`)
    await pagina.setContent(`<!doctype html><body style="margin:0;background:#000">${dibujo}</body>`)
    await pagina.waitForTimeout(500)
    const png = await pagina.screenshot({ type: 'png' })
    await pagina.close()
    writeFileSync(join(OUT, `puerta-${nombre}.png`), png)
    const w = await sharp(png).webp({ quality: r.webp, effort: 6, smartSubsample: true }).toBuffer()
    const a = await sharp(png).avif({ quality: r.avif, effort: 6 }).toBuffer()
    writeFileSync(join(IMG, `puerta-${nombre}.webp`), w)
    writeFileSync(join(IMG, `puerta-${nombre}.avif`), a)
    console.log(nombre, `webp ${Math.round(w.length / 1024)} KB`, `avif ${Math.round(a.length / 1024)} KB`)
  }
} finally {
  await navegador.close()
}
void statSync
