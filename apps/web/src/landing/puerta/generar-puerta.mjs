// Genera img/puerta.svg: la puerta de «La puerta», dibujada a mano (código propio, sin fotos ni plantillas de terceros).
// Uso (desde apps/web):  node src/landing/puerta/generar-puerta.mjs
// Escena de 2400 × 1620 unidades (x 0..2400, y -420..1200). La puerta mide 400 × 780 y está centrada en x = 1500.
// Luz: sol bajo a la derecha (mango/terracota) y relleno frío del cielo a la izquierda.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
let semilla = 7
const azar = () => { semilla = (semilla * 16807) % 2147483647; return (semilla - 1) / 2147483646 }
const entre = (a, b) => a + (b - a) * azar()
const f = (n) => Math.round(n * 10) / 10

// ── Geometría (única fuente; puerta.config.ts repite estos números) ─────────────────────────
const P = { x0: 1300, x1: 1700, y0: 120, y1: 900 } // hoja de la puerta
const CASA = { x0: 1268, x1: 1732, y0: 88 }         // marco exterior (moldura)
const SUELO_PARED = 960                              // donde la pared toca el patio
const ESCALON = { fondo: 900, frente: 1005, base: 1075, xi0: 1260, xi1: 1740, xf0: 1217, xf1: 1783 }

// ── Plantas: hojas generadas con semilla ─────────────────────────────────────────────────────
function hoja(cx, cy, ang, largo, ancho, fill) {
  const a = (ang * Math.PI) / 180
  const dx = Math.cos(a), dy = Math.sin(a)
  const px = -dy, py = dx
  const tx = cx + dx * largo, ty = cy + dy * largo
  const c1x = cx + dx * largo * 0.35 + px * ancho, c1y = cy + dy * largo * 0.35 + py * ancho
  const c2x = cx + dx * largo * 0.35 - px * ancho, c2y = cy + dy * largo * 0.35 - py * ancho
  const nervio = `M${f(cx)} ${f(cy)}L${f((cx + tx) / 2 + 0)} ${f((cy + ty) / 2)}`
  return `<path d="M${f(cx)} ${f(cy)}C${f(c1x)} ${f(c1y)} ${f(tx - dx * largo * 0.2 + px * ancho * 0.5)} ${f(ty - dy * largo * 0.2 + py * ancho * 0.5)} ${f(tx)} ${f(ty)}C${f(tx - dx * largo * 0.2 - px * ancho * 0.5)} ${f(ty - dy * largo * 0.2 - py * ancho * 0.5)} ${f(c2x)} ${f(c2y)} ${f(cx)} ${f(cy)}Z" fill="${fill}"/><path d="${nervio}" stroke="#0d2a14" stroke-opacity=".35" stroke-width="1.2" fill="none"/>`
}

function planta({ x, base, ancho, alto, tipo, desenfoque, escala = 1 }) {
  const id = `m${x}`
  let hojas = ''
  const n = tipo === 'alta' ? 46 : 34
  for (let i = 0; i < n; i++) {
    const t = i / n
    const ang = tipo === 'alta' ? -90 + entre(-62, 62) : -90 + entre(-80, 80)
    const largo = (tipo === 'alta' ? entre(0.35, 0.75) : entre(0.3, 0.6)) * alto
    const ancha = entre(14, 26) * escala
    const verde = ['url(#hoja-a)', 'url(#hoja-b)', 'url(#hoja-c)'][Math.floor(azar() * 3)]
    hojas += hoja(x + entre(-ancho * 0.12, ancho * 0.12), base - ancho * 0.9 - t * alto * 0.15, ang, largo, ancha, verde)
  }
  const ph = ancho * 0.95 // altura de la maceta
  return `<g filter="url(#${desenfoque})">
  <ellipse cx="${x + 22}" cy="${base + 6}" rx="${ancho * 0.72}" ry="${ancho * 0.12}" fill="#1b0f12" opacity=".55" filter="url(#blur6)"/>
  <path d="M${x - ancho / 2} ${base - ph}H${x + ancho / 2}L${x + ancho * 0.36} ${base}H${x - ancho * 0.36}Z" fill="url(#barro)"/>
  <path d="M${x - ancho / 2} ${base - ph}H${x + ancho / 2}L${x + ancho * 0.36} ${base}H${x - ancho * 0.36}Z" fill="url(#barro-luz)" opacity=".8"/>
  <rect x="${x - ancho * 0.56}" y="${base - ph - 4}" width="${ancho * 1.12}" height="${ancho * 0.2}" rx="6" fill="url(#barro)"/>
  <rect x="${x - ancho * 0.56}" y="${base - ph - 4}" width="${ancho * 1.12}" height="${ancho * 0.2}" rx="6" fill="url(#barro-luz)" opacity=".7"/>
  <rect x="${x - ancho * 0.56}" y="${base - ph - 4}" width="${ancho * 1.12}" height="3" fill="#ffd9a3" opacity=".55"/>
  <ellipse cx="${x}" cy="${base - ph + 2}" rx="${ancho * 0.46}" ry="${ancho * 0.07}" fill="#2a1a12"/>
  <g id="${id}">${hojas}</g></g>`.replace('<g filter', `<use href="#${id}" transform="translate(-120 -24) scale(1 1)" filter="url(#silueta)" opacity=".5"/><g filter`)
}

// ── Piezas de la puerta ──────────────────────────────────────────────────────────────────────
function panelRelieve(x, y, w, h) {
  // Panel elevado: ranura oscura, losa con bisel iluminado y campo central hundido.
  return `<g>
  <rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="3" fill="#021410" opacity=".85" filter="url(#blur2)"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#0f4a3f" filter="url(#bisel)"/>
  <rect x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 32}" rx="2" fill="#0d4338" filter="url(#bisel-hondo)"/>
  <rect x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 32}" rx="2" filter="url(#veta-vf)" opacity=".35" style="mix-blend-mode:overlay"/>
</g>`
}

function panelVidrio(x, y, w, h, i) {
  const cx = x + w / 2, cy = y + h / 2
  const brillo = [0.95, 0.8, 0.6, 0.9, 0.75, 0.55][i]
  return `<g>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#interior)"/>
  <ellipse cx="${cx + (i % 2 ? -14 : 12)}" cy="${cy - 10}" rx="${w * 0.42}" ry="${h * 0.5}" fill="#FFF1C4" opacity="${brillo}" filter="url(#blur10)"/>
  <rect x="${x}" y="${y + h * 0.62}" width="${w}" height="${h * 0.38}" fill="#6b3a12" opacity=".35"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#cortina)" opacity=".5" style="mix-blend-mode:multiply"/>
</g>`
}

function patita(cx, cy, esc, rot) {
  const d = (rx, ry, x, y) => `<ellipse cx="${f(cx + x * esc)}" cy="${f(cy + y * esc)}" rx="${f(rx * esc)}" ry="${f(ry * esc)}"/>`
  return `<g fill="#24150a" opacity=".55" transform="rotate(${rot} ${cx} ${cy})">${d(9, 7.5, 0, 6)}${d(3.4, 4.4, -9, -5)}${d(3.4, 4.4, -3.2, -9.5)}${d(3.4, 4.4, 3.4, -9.5)}${d(3.4, 4.4, 9.4, -5)}</g>`
}

// ── Construcción ─────────────────────────────────────────────────────────────────────────────
function escena() {
  const g = []
  const W = 2400, YT = -420, YB = 1200
  const pared = `<rect x="0" y="${YT}" width="${W}" height="${SUELO_PARED - YT}" fill="url(#pared)"/>`
  g.push(pared)
  // Estuco: grano fino + manchas anchas
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${SUELO_PARED - YT}" filter="url(#estuco)" style="mix-blend-mode:overlay" opacity=".95"/>`)
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${SUELO_PARED - YT}" filter="url(#manchas)" style="mix-blend-mode:soft-light" opacity=".55"/>`)
  // Sombra del alero arriba (la casa proyecta hacia abajo) y sombra de hojas sobre la pared
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${420 + 150}" fill="url(#alero)"/>`)
  g.push(`<g opacity=".34" filter="url(#blur12)" style="mix-blend-mode:multiply" fill="#2a1730">`)
  for (let i = 0; i < 16; i++) g.push(hoja(entre(1700, 2250), entre(-80, 260), entre(170, 250), entre(120, 230), entre(18, 36), '#2a1730'))
  g.push(`</g>`)
  // Zócalo (franja inferior de la pared)
  g.push(`<rect x="0" y="${ESCALON.fondo}" width="${W}" height="${SUELO_PARED - ESCALON.fondo}" fill="url(#zocalo)"/>`)
  g.push(`<rect x="0" y="${ESCALON.fondo}" width="${W}" height="${SUELO_PARED - ESCALON.fondo}" filter="url(#estuco)" style="mix-blend-mode:overlay" opacity=".8"/>`)
  g.push(`<rect x="0" y="${ESCALON.fondo - 3}" width="${W}" height="4" fill="#fff0d0" opacity=".28"/>`)

  // Patio: adoquín en perspectiva (punto de fuga en 1500, 306)
  g.push(`<rect x="0" y="${SUELO_PARED}" width="${W}" height="${YB - SUELO_PARED}" fill="url(#patio)"/>`)
  g.push(`<rect x="0" y="${SUELO_PARED}" width="${W}" height="${YB - SUELO_PARED}" filter="url(#piedra)" style="mix-blend-mode:overlay" opacity=".9"/>`)
  let juntas = ''
  for (let z = 0; z < 1.6; z += 0.4) {
    const y = 306 + 654 * (4 / (4 - z))
    juntas += `<path d="M0 ${f(y)}H${W}" stroke="#2a1a1c" stroke-opacity="${0.5 - z * 0.12}" stroke-width="${2 + z * 3}"/>`
  }
  for (let k = -9; k <= 9; k++) {
    const x0 = 1500 + k * 148
    juntas += `<path d="M${f(x0)} ${SUELO_PARED}L${f(1500 + (x0 - 1500) * (4 / 2.4))} ${YB}" stroke="#2a1a1c" stroke-opacity=".4" stroke-width="2.4"/>`
  }
  g.push(`<g>${juntas}</g>`)
  g.push(`<rect x="0" y="${SUELO_PARED}" width="${W}" height="${YB - SUELO_PARED}" fill="url(#luz-suelo)"/>`)
  // Sombra de contacto de la pared sobre el patio
  g.push(`<rect x="0" y="${SUELO_PARED - 2}" width="${W}" height="34" fill="url(#ao-pared)"/>`)
  // Sombra del escalón hacia la izquierda (el sol está a la derecha)
  g.push(`<path d="M${ESCALON.xf0} ${ESCALON.base}L${ESCALON.xf0 - 330} ${ESCALON.base + 70}L${ESCALON.xf0 - 250} ${YB}H${ESCALON.xf0}Z" fill="url(#sombra-izq)" filter="url(#blur6)"/>`)
  g.push(`<path d="M${ESCALON.xi0 + 10} ${SUELO_PARED}L${ESCALON.xf0 - 280} ${SUELO_PARED + 40}L${ESCALON.xf0 - 230} ${ESCALON.base + 40}L${ESCALON.xf0} ${ESCALON.base}Z" fill="#1a0f1a" opacity=".38" filter="url(#blur10)"/>`)

  // Luz de la ventana de la puerta que se derrama sobre la moldura y la pared
  g.push(`<ellipse cx="1500" cy="260" rx="420" ry="360" fill="url(#derrame)" style="mix-blend-mode:screen"/>`)

  // Sombra proyectada del marco sobre la pared (hacia la izquierda y abajo)
  g.push(`<rect x="${CASA.x0 - 22}" y="${CASA.y0 - 10}" width="${CASA.x1 - CASA.x0 + 8}" height="${P.y1 - CASA.y0 + 40}" fill="#150b18" opacity=".5" filter="url(#blur12)" transform="translate(-26 10)"/>`)

  // Moldura (jamba y dintel)
  g.push(`<rect x="${CASA.x0}" y="${CASA.y0}" width="${CASA.x1 - CASA.x0}" height="${P.y1 - CASA.y0}" fill="url(#moldura)"/>`)
  g.push(`<rect x="${CASA.x0}" y="${CASA.y0}" width="${CASA.x1 - CASA.x0}" height="${P.y1 - CASA.y0}" filter="url(#bisel-suave)" fill="url(#moldura)"/>`)
  g.push(`<rect x="${CASA.x0 - 18}" y="${CASA.y0 - 30}" width="${CASA.x1 - CASA.x0 + 36}" height="34" rx="2" fill="url(#moldura)" filter="url(#bisel)"/>`)
  g.push(`<rect x="${CASA.x0 - 18}" y="${CASA.y0 + 4}" width="${CASA.x1 - CASA.x0 + 36}" height="10" fill="#1a0f14" opacity=".55" filter="url(#blur2)"/>`)
  // Filete interior de la moldura
  g.push(`<rect x="${CASA.x0 + 12}" y="${CASA.y0 + 12}" width="${CASA.x1 - CASA.x0 - 24}" height="${P.y1 - CASA.y0 - 12}" fill="none" stroke="#6d4a2c" stroke-opacity=".45" stroke-width="3"/>`)
  g.push(`<rect x="${CASA.x0 + 15}" y="${CASA.y0 + 15}" width="${CASA.x1 - CASA.x0 - 30}" height="${P.y1 - CASA.y0 - 15}" fill="none" stroke="#fff3da" stroke-opacity=".5" stroke-width="1.5"/>`)

  // Hueco oscuro (la puerta queda hundida)
  g.push(`<rect x="${P.x0 - 8}" y="${P.y0 - 8}" width="${P.x1 - P.x0 + 16}" height="${P.y1 - P.y0 + 8}" fill="#0c0807"/>`)

  // ── Hoja de la puerta ──
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="${P.x1 - P.x0}" height="${P.y1 - P.y0}" fill="url(#puerta)"/>`)
  // Vetas: montantes verticales, travesaños horizontales
  const stiles = [[1300, 50], [1485, 30], [1650, 50]]
  for (const [sx, sw] of stiles) g.push(`<rect x="${sx}" y="${P.y0}" width="${sw}" height="${P.y1 - P.y0}" filter="url(#veta-vf)" style="mix-blend-mode:overlay" opacity=".5"/>`)
  const rails = [[120, 40], [330, 42], [505, 55], [850, 50]]
  for (const [ry, rh] of rails) g.push(`<rect x="${P.x0}" y="${ry}" width="${P.x1 - P.x0}" height="${rh}" filter="url(#veta-hf)" style="mix-blend-mode:overlay" opacity=".75"/>`)
  // Vidrio (6 cristales) y bastidores
  const vid = [[1350, 160, 135, 170], [1515, 160, 135, 170]]
  let k = 0
  for (const [vx, vy, vw, vh] of vid) {
    const pw = vw, ph = vh / 3
    for (let r = 0; r < 3; r++) g.push(panelVidrio(vx, vy + r * ph, pw, ph - (r < 2 ? 3 : 0), k++))
  }
  // Reflejos sobre el vidrio
  g.push(`<g style="mix-blend-mode:screen" opacity=".55"><path d="M1350 160H1420L1350 280Z" fill="url(#reflejo)"/><path d="M1515 160H1595L1515 300Z" fill="url(#reflejo)"/><path d="M1350 160H1485V190L1350 215Z" fill="#ffb78a" opacity=".25"/><path d="M1515 160H1650V190L1515 215Z" fill="#ffb78a" opacity=".25"/></g>`)
  // Listones del cristal (bisel)
  for (const [vx] of vid) for (let r = 1; r < 3; r++) g.push(`<rect x="${vx}" y="${160 + r * (170 / 3) - 4}" width="135" height="6" fill="#0f4a3f" filter="url(#bisel-fino)"/>`)
  g.push(`<rect x="1344" y="154" width="12" height="182" fill="#0f4a3f" filter="url(#bisel-fino)"/><rect x="1644" y="154" width="12" height="182" fill="#0f4a3f" filter="url(#bisel-fino)"/><rect x="1485" y="154" width="30" height="182" fill="#0f4a3f" filter="url(#bisel-fino)"/>`)
  g.push(`<rect x="1344" y="154" width="312" height="10" fill="#0f4a3f" filter="url(#bisel-fino)"/><rect x="1344" y="326" width="312" height="10" fill="#0f4a3f" filter="url(#bisel-fino)"/>`)
  // Paneles elevados
  g.push(panelRelieve(1350, 385, 135, 120))
  g.push(panelRelieve(1515, 385, 135, 120))
  g.push(panelRelieve(1350, 572, 135, 268))
  g.push(panelRelieve(1515, 572, 135, 268))
  // Tinte cálido del sol (derecha) y relleno frío (izquierda) sobre toda la hoja
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="${P.x1 - P.x0}" height="${P.y1 - P.y0}" fill="url(#sol-puerta)" style="mix-blend-mode:soft-light"/>`)
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="${P.x1 - P.x0}" height="${P.y1 - P.y0}" fill="url(#fria-puerta)" style="mix-blend-mode:multiply" opacity=".55"/>`)
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="${P.x1 - P.x0}" height="${P.y1 - P.y0}" fill="url(#brillo-pintura)" style="mix-blend-mode:screen"/>`)
  // Oclusión ambiental: derecha (moldura bloquea el sol rasante), arriba y abajo
  g.push(`<rect x="1650" y="${P.y0}" width="50" height="${P.y1 - P.y0}" fill="url(#ao-der)"/>`)
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="${P.x1 - P.x0}" height="26" fill="url(#ao-sup)"/>`)
  g.push(`<rect x="${P.x0}" y="${P.y1 - 46}" width="${P.x1 - P.x0}" height="46" fill="url(#ao-inf)"/>`)
  g.push(`<rect x="${P.x0}" y="${P.y0}" width="14" height="${P.y1 - P.y0}" fill="url(#ao-izq)"/>`)

  // Zapata metálica inferior
  g.push(`<rect x="1328" y="858" width="344" height="34" rx="3" fill="url(#laton)" filter="url(#sombra-metal)"/><rect x="1328" y="858" width="344" height="34" rx="3" fill="url(#laton-brillo)" opacity=".7"/>`)
  for (const px of [1342, 1658]) g.push(`<circle cx="${px}" cy="875" r="3.6" fill="#4b300b"/><circle cx="${px - 1}" cy="874" r="1.4" fill="#ffe9ab"/>`)

  // Mirilla
  g.push(`<g filter="url(#sombra-metal)"><circle cx="1500" cy="351" r="13" fill="url(#laton)"/><circle cx="1500" cy="351" r="9" fill="#120c07"/><circle cx="1500" cy="351" r="7" fill="url(#lente)"/><circle cx="1497" cy="348" r="2.2" fill="#fff" opacity=".85"/><circle cx="1500" cy="351" r="13" fill="none" stroke="#fff1bf" stroke-opacity=".55" stroke-width="1"/></g>`)

  // Bisagras (izquierda)
  for (const hy of [210, 500, 790]) {
    g.push(`<g filter="url(#sombra-metal)"><rect x="1296" y="${hy}" width="22" height="74" rx="9" fill="url(#laton-v)"/><rect x="1296" y="${hy}" width="22" height="74" rx="9" fill="url(#laton-brillo-v)" opacity=".8"/><path d="M1296 ${hy + 24}h22M1296 ${hy + 50}h22" stroke="#3b2608" stroke-width="2" opacity=".7"/><circle cx="1307" cy="${hy + 8}" r="2.3" fill="#2d1c06"/><circle cx="1307" cy="${hy + 66}" r="2.3" fill="#2d1c06"/></g>`)
  }

  // Cerradura (pasador) y manija de palanca
  g.push(`<g filter="url(#sombra-metal)">
    <circle cx="1675" cy="462" r="23" fill="url(#laton)"/><circle cx="1675" cy="462" r="23" fill="url(#laton-brillo)" opacity=".7"/>
    <circle cx="1675" cy="462" r="15" fill="none" stroke="#3b2608" stroke-opacity=".55" stroke-width="2"/>
    <circle cx="1675" cy="462" r="9" fill="#1a1107"/><rect x="1673" y="455" width="4" height="12" rx="1.5" fill="#6d5028"/>
    <circle cx="1670" cy="456" r="2" fill="#fff4c9" opacity=".65"/>
  </g>`)
  g.push(`<g filter="url(#sombra-metal)">
    <circle cx="1675" cy="545" r="25" fill="url(#laton)"/><circle cx="1675" cy="545" r="25" fill="url(#laton-brillo)" opacity=".75"/>
    <circle cx="1675" cy="545" r="17" fill="none" stroke="#3b2608" stroke-opacity=".5" stroke-width="2"/>
    <path d="M1675 534 C1650 534 1625 536 1596 540 C1585 541.500 1582 549 1586 554 C1590 560 1598 560 1606 558 C1630 554 1655 556 1675 556Z" fill="url(#laton-v)"/>
    <path d="M1675 534 C1650 534 1625 536 1596 540 C1585 541.500 1582 549 1586 554 C1590 560 1598 560 1606 558 C1630 554 1655 556 1675 556Z" fill="url(#laton-brillo-v)" opacity=".85"/>
    <path d="M1668 537 C1640 537 1618 539 1598 542" stroke="#fffbe0" stroke-opacity=".85" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  </g>`)
  g.push(`<circle cx="1670" cy="539" r="3" fill="#fff6cf" opacity=".7"/>`)

  // Sombra proyectada por la moldura derecha sobre la hoja (sol rasante) — refuerzo
  g.push(`<rect x="1640" y="${P.y0}" width="60" height="${P.y1 - P.y0}" fill="url(#ao-der)" opacity=".6"/>`)

  // Escalón: cara superior y contrahuella
  const E = ESCALON
  g.push(`<path d="M${E.xi0} ${E.fondo}H${E.xi1}L${E.xf1} ${E.frente}H${E.xf0}Z" fill="url(#escalon-sup)"/>`)
  g.push(`<path d="M${E.xi0} ${E.fondo}H${E.xi1}L${E.xf1} ${E.frente}H${E.xf0}Z" filter="url(#piedra)" style="mix-blend-mode:overlay" opacity=".95"/>`)
  // Desgaste central y grietas
  g.push(`<ellipse cx="1500" cy="958" rx="160" ry="30" fill="#e7c89c" opacity=".16" filter="url(#blur12)"/>`)
  g.push(`<path d="M1388 902L1396 925L1384 950L1392 1004" stroke="#2c1d18" stroke-opacity=".55" stroke-width="1.8" fill="none"/><path d="M1590 903L1580 931L1598 962L1589 1004" stroke="#2c1d18" stroke-opacity=".4" stroke-width="1.5" fill="none"/>`)
  g.push(`<rect x="${E.xf0}" y="${E.frente}" width="${E.xf1 - E.xf0}" height="${E.base - E.frente}" fill="url(#escalon-fre)"/>`)
  g.push(`<rect x="${E.xf0}" y="${E.frente}" width="${E.xf1 - E.xf0}" height="${E.base - E.frente}" filter="url(#piedra)" style="mix-blend-mode:overlay" opacity=".9"/>`)
  g.push(`<rect x="${E.xf0}" y="${E.frente - 1}" width="${E.xf1 - E.xf0}" height="4" fill="#fff0d2" opacity=".6"/>`)
  g.push(`<rect x="${E.xf0}" y="${E.base - 18}" width="${E.xf1 - E.xf0}" height="18" fill="url(#ao-inf2)"/>`)
  // Umbral oscuro bajo la puerta
  g.push(`<rect x="${P.x0 - 8}" y="${P.y1}" width="${P.x1 - P.x0 + 16}" height="14" fill="url(#ao-umbral)"/>`)
  // Sombra del marco/puerta sobre el escalón
  g.push(`<path d="M${E.xi0} ${E.fondo}H${E.xi1}L${E.xi1 - 18} ${E.fondo + 34}H${E.xi0 - 120}Z" fill="#190d1a" opacity=".3" filter="url(#blur10)"/>`)

  // Tapete: fibra de coco con borde y huellas de patita
  g.push(`<path d="M1336 940H1664L1694 1002H1306Z" fill="#150b08" opacity=".5" filter="url(#blur6)" transform="translate(-8 6)"/>`)
  g.push(`<path d="M1350 934H1650L1680 996H1320Z" fill="#8c6a43"/>`)
  g.push(`<path d="M1350 934H1650L1680 996H1320Z" filter="url(#fibra)" style="mix-blend-mode:multiply" opacity=".95"/>`)
  g.push(`<path d="M1366 944H1634L1658 988H1342Z" fill="none" stroke="#3a2512" stroke-opacity=".55" stroke-width="3.5"/>`)
  g.push(`<path d="M1320 996H1680L1681 1003H1319Z" fill="#2e1c0d" opacity=".9"/>`)
  g.push(patita(1452, 970, 1.3, -14), patita(1530, 978, 1.3, 12), patita(1494, 954, 1.0, -3))
  g.push(`<path d="M1350 934H1650L1680 996H1320Z" fill="url(#sol-tapete)" style="mix-blend-mode:soft-light"/>`)

  // Macetas
  g.push(planta({ x: 1118, base: 1040, ancho: 150, alto: 360, tipo: 'alta', desenfoque: 'blur1' }))
  g.push(planta({ x: 1905, base: 1105, ancho: 190, alto: 330, tipo: 'ancha', desenfoque: 'blur5', escala: 1.35 }))

  // Luz final: sol bajo, bloom, viñeta y grano
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${YB - YT}" fill="url(#sol-global)" style="mix-blend-mode:soft-light"/>`)
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${YB - YT}" fill="url(#sol-calido)" style="mix-blend-mode:screen" opacity=".5"/>`)
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${YB - YT}" fill="url(#vineta)"/>`)
  g.push(`<rect x="0" y="${YT}" width="${W}" height="${YB - YT}" filter="url(#grano)" style="mix-blend-mode:overlay" opacity=".5"/>`)
  return g.join('\n')
}

const defs = `
<linearGradient id="pared" x1="0" y1="0" x2="1" y2="0.08">
  <stop offset="0" stop-color="#2c2236"/><stop offset=".3" stop-color="#4d3544"/><stop offset=".55" stop-color="#8f5048"/><stop offset=".78" stop-color="#cf7440"/><stop offset="1" stop-color="#ea8d3e"/>
</linearGradient>
<linearGradient id="zocalo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f2837"/><stop offset=".6" stop-color="#77544f"/><stop offset="1" stop-color="#b57b57"/></linearGradient>
<linearGradient id="patio" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b3340"/><stop offset=".5" stop-color="#7c6158"/><stop offset="1" stop-color="#c58e62"/></linearGradient>
<linearGradient id="luz-suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#150a14" stop-opacity=".35"/><stop offset=".5" stop-color="#150a14" stop-opacity="0"/><stop offset="1" stop-color="#150a14" stop-opacity=".25"/></linearGradient>
<linearGradient id="ao-pared" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e060f" stop-opacity=".65"/><stop offset="1" stop-color="#0e060f" stop-opacity="0"/></linearGradient>
<linearGradient id="sombra-izq" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#150a18" stop-opacity=".6"/><stop offset="1" stop-color="#150a18" stop-opacity="0"/></linearGradient>
<linearGradient id="alero" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#150b1d" stop-opacity=".85"/><stop offset=".7" stop-color="#150b1d" stop-opacity=".4"/><stop offset="1" stop-color="#150b1d" stop-opacity="0"/></linearGradient>
<linearGradient id="moldura" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8e7b72"/><stop offset=".5" stop-color="#d7bba0"/><stop offset="1" stop-color="#f1d0a4"/></linearGradient>
<linearGradient id="puerta" x1="0" y1="0" x2="1" y2="0.1"><stop offset="0" stop-color="#062a24"/><stop offset=".5" stop-color="#0c4338"/><stop offset="1" stop-color="#145a4b"/></linearGradient>
<linearGradient id="sol-puerta" x1="0" y1="0" x2="1" y2="0.2"><stop offset="0" stop-color="#7a6aa8" stop-opacity=".1"/><stop offset=".45" stop-color="#e09a58" stop-opacity=".55"/><stop offset="1" stop-color="#ffc060" stop-opacity="1"/></linearGradient>
<linearGradient id="fria-puerta" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a6aa0"/><stop offset=".4" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
<linearGradient id="sol-tapete" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d78b0" stop-opacity=".4"/><stop offset="1" stop-color="#ffb04a" stop-opacity=".9"/></linearGradient>
<linearGradient id="brillo-pintura" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset=".74" stop-color="#ffe2b0" stop-opacity=".16"/><stop offset=".86" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="ao-der" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#08030a" stop-opacity="0"/><stop offset="1" stop-color="#08030a" stop-opacity=".62"/></linearGradient>
<linearGradient id="ao-izq" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#08030a" stop-opacity=".45"/><stop offset="1" stop-color="#08030a" stop-opacity="0"/></linearGradient>
<linearGradient id="ao-sup" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#08030a" stop-opacity=".6"/><stop offset="1" stop-color="#08030a" stop-opacity="0"/></linearGradient>
<linearGradient id="ao-inf" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#08030a" stop-opacity=".55"/><stop offset="1" stop-color="#08030a" stop-opacity="0"/></linearGradient>
<linearGradient id="ao-inf2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0409" stop-opacity="0"/><stop offset="1" stop-color="#0a0409" stop-opacity=".55"/></linearGradient>
<linearGradient id="ao-umbral" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050205" stop-opacity=".95"/><stop offset="1" stop-color="#050205" stop-opacity="0"/></linearGradient>
<linearGradient id="escalon-sup" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3f3545"/><stop offset=".5" stop-color="#7d625d"/><stop offset="1" stop-color="#cf9660"/></linearGradient>
<linearGradient id="escalon-fre" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f2638"/><stop offset=".5" stop-color="#5b4650"/><stop offset="1" stop-color="#966240"/></linearGradient>
<linearGradient id="laton" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5c3d0e"/><stop offset=".22" stop-color="#c9962b"/><stop offset=".42" stop-color="#fbe6a0"/><stop offset=".62" stop-color="#b8821f"/><stop offset=".85" stop-color="#6e4a10"/><stop offset="1" stop-color="#d2a13a"/></linearGradient>
<linearGradient id="laton-v" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a4610"/><stop offset=".3" stop-color="#e2b550"/><stop offset=".5" stop-color="#fff0b4"/><stop offset=".72" stop-color="#b8821f"/><stop offset="1" stop-color="#5c3d0e"/></linearGradient>
<linearGradient id="laton-brillo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a1a05" stop-opacity=".35"/></linearGradient>
<linearGradient id="laton-brillo-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a1a05" stop-opacity=".4"/></linearGradient>
<radialGradient id="lente" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#5b7a86"/><stop offset=".5" stop-color="#16262c"/><stop offset="1" stop-color="#05090b"/></radialGradient>
<linearGradient id="interior" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb754"/><stop offset=".5" stop-color="#ff9d3a"/><stop offset="1" stop-color="#b8571e"/></linearGradient>
<linearGradient id="reflejo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe4cf" stop-opacity=".9"/><stop offset="1" stop-color="#ffe4cf" stop-opacity="0"/></linearGradient>
<radialGradient id="derrame" cx=".5" cy=".4" r=".5"><stop offset="0" stop-color="#ffc060" stop-opacity=".55"/><stop offset=".5" stop-color="#ff9f3a" stop-opacity=".18"/><stop offset="1" stop-color="#ff9f3a" stop-opacity="0"/></radialGradient>
<linearGradient id="sol-global" x1="0" y1="0" x2="1" y2="0.15"><stop offset="0" stop-color="#2f3466" stop-opacity=".8"/><stop offset=".5" stop-color="#b8704f" stop-opacity=".4"/><stop offset="1" stop-color="#ff9a3a" stop-opacity=".8"/></linearGradient>
<radialGradient id="sol-calido" cx=".98" cy=".58" r=".6"><stop offset="0" stop-color="#ff8f2e" stop-opacity=".6"/><stop offset=".5" stop-color="#ff8a2a" stop-opacity=".2"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
<radialGradient id="vineta" cx=".62" cy=".5" r=".78"><stop offset=".45" stop-color="#0d0612" stop-opacity="0"/><stop offset="1" stop-color="#0d0612" stop-opacity=".72"/></radialGradient>
<linearGradient id="barro" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b3a2c"/><stop offset=".5" stop-color="#b8643e"/><stop offset="1" stop-color="#e58a4a"/></linearGradient>
<linearGradient id="barro-luz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a2a5a" stop-opacity=".55"/><stop offset=".6" stop-color="#3a2a5a" stop-opacity="0"/><stop offset="1" stop-color="#ffcf7a" stop-opacity=".4"/></linearGradient>
<linearGradient id="hoja-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c5a2c"/><stop offset="1" stop-color="#4f9a45"/></linearGradient>
<linearGradient id="hoja-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f4426"/><stop offset="1" stop-color="#3b8a3d"/></linearGradient>
<linearGradient id="hoja-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d6e30"/><stop offset="1" stop-color="#9fc254"/></linearGradient>
<linearGradient id="cortina" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".12" stop-color="#d8a56a"/><stop offset=".25" stop-color="#fff"/><stop offset=".4" stop-color="#d8a56a"/><stop offset=".55" stop-color="#fff"/><stop offset=".7" stop-color="#d8a56a"/><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#d8a56a"/></linearGradient>

<filter id="blur2" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2"/></filter>
<filter id="silueta" x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix type="matrix" values="0 0 0 0 .08  0 0 0 0 .03  0 0 0 0 .1  0 0 0 .75 0"/><feGaussianBlur stdDeviation="9"/></filter>
<filter id="blur1" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter>
<filter id="blur5" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="blur4" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>
<filter id="blur6" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="blur10" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="blur12" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="12"/></filter>

<!-- Veta de madera: ruido alargado, deformado por otro ruido, con poros finos. -->
<filter id="veta-vf" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.11 0.0025" numOctaves="4" seed="11" result="t"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="4" result="w"/>
  <feDisplacementMap in="t" in2="w" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.9 0.02" numOctaves="2" seed="21" result="poros"/>
  <feBlend in="d" in2="poros" mode="multiply" result="m"/>
  <feColorMatrix in="m" type="matrix" values="2.3 0 0 0 -.62  2.3 0 0 0 -.62  2.3 0 0 0 -.62  0 0 0 0 1"/>
  <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
</filter>
<filter id="veta-hf" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.0025 0.11" numOctaves="4" seed="17" result="t"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="9" result="w"/>
  <feDisplacementMap in="t" in2="w" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feColorMatrix in="d" type="matrix" values="2.3 0 0 0 -.62  2.3 0 0 0 -.62  2.3 0 0 0 -.62  0 0 0 0 1"/>
</filter>

<!-- Bisel iluminado: luz rasante desde la derecha (azimut 340°, elevación 32°). -->
<filter id="bisel" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="b"/>
  <feDiffuseLighting in="b" surfaceScale="9" diffuseConstant="1.15" lighting-color="#fff6e6" result="dif"><feDistantLight azimuth="340" elevation="34"/></feDiffuseLighting>
  <feSpecularLighting in="b" surfaceScale="9" specularConstant="1.1" specularExponent="26" lighting-color="#ffd9a0" result="esp"><feDistantLight azimuth="340" elevation="34"/></feSpecularLighting>
  <feComposite in="esp" in2="SourceAlpha" operator="in" result="espin"/>
  <feComposite in="SourceGraphic" in2="dif" operator="arithmetic" k1="1.5" k2="0" k3="0" k4="0" result="sombreado"/>
  <feComposite in="sombreado" in2="espin" operator="arithmetic" k1="0" k2="1" k3=".75" k4="0" result="fin"/>
  <feComposite in="fin" in2="SourceAlpha" operator="in"/>
</filter>
<filter id="bisel-hondo" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
  <feComponentTransfer in="b" result="inv"><feFuncA type="linear" slope="-1" intercept="1"/></feComponentTransfer>
  <feDiffuseLighting in="b" surfaceScale="-6" diffuseConstant="1.1" lighting-color="#fff" result="dif"><feDistantLight azimuth="340" elevation="38"/></feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="dif" operator="arithmetic" k1="1.4" k2="0" k3="0" k4="0" result="s"/>
  <feComposite in="s" in2="SourceAlpha" operator="in"/>
</filter>
<filter id="bisel-fino" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="1.4" result="b"/>
  <feDiffuseLighting in="b" surfaceScale="5" diffuseConstant="1.2" lighting-color="#fff4e0" result="dif"><feDistantLight azimuth="340" elevation="38"/></feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="dif" operator="arithmetic" k1="1.5" k2="0" k3="0" k4="0" result="s"/>
  <feComposite in="s" in2="SourceAlpha" operator="in"/>
</filter>
<filter id="bisel-suave" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="7" result="b"/>
  <feDiffuseLighting in="b" surfaceScale="14" diffuseConstant="1.1" lighting-color="#fff2dc" result="dif"><feDistantLight azimuth="340" elevation="30"/></feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="dif" operator="arithmetic" k1="1.35" k2="0" k3="0" k4="0" result="s"/>
  <feComposite in="s" in2="SourceAlpha" operator="in"/>
</filter>
<filter id="sombra-metal" x="-40%" y="-40%" width="180%" height="180%">
  <feDropShadow dx="-4" dy="5" stdDeviation="3.5" flood-color="#0a0407" flood-opacity=".6"/>
</filter>

<!-- Estuco: grano fino con relieve + manchas anchas de humedad y polvo. -->
<filter id="estuco" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.38" numOctaves="3" seed="5" result="n"/>
  <feDiffuseLighting in="n" surfaceScale="1.6" diffuseConstant="1" lighting-color="#fff"><feDistantLight azimuth="340" elevation="52"/></feDiffuseLighting>
  <feColorMatrix type="matrix" values="1.15 0 0 0 -.04  0 1.15 0 0 -.04  0 0 1.15 0 -.04  0 0 0 1 0"/>
</filter>
<filter id="manchas" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.006" numOctaves="4" seed="13"/>
  <feColorMatrix type="matrix" values="1.8 0 0 0 -.4  1.6 0 0 0 -.35  1.4 0 0 0 -.3  0 0 0 0 1"/>
</filter>
<filter id="piedra" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="4" seed="31" result="a"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="2" result="b"/>
  <feBlend in="a" in2="b" mode="multiply" result="m"/>
  <feDiffuseLighting in="m" surfaceScale="2.6" diffuseConstant="1" lighting-color="#fff"><feDistantLight azimuth="340" elevation="50"/></feDiffuseLighting>
  <feColorMatrix type="matrix" values="1.7 0 0 0 -.2  1.7 0 0 0 -.2  1.7 0 0 0 -.2  0 0 0 1 0"/>
</filter>
<filter id="fibra" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="1.1 0.35" numOctaves="3" seed="8" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 .62  0 0 0 0 .48  0 0 0 0 .32  2.2 0 0 0 -.45" result="hebras"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3" result="g"/>
  <feColorMatrix in="g" type="matrix" values="0 0 0 0 .2  0 0 0 0 .12  0 0 0 0 .06  1.4 0 0 0 -.35" result="pelos"/>
  <feMerge><feMergeNode in="hebras"/><feMergeNode in="pelos"/></feMerge>
</filter>
<filter id="grano" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="77"/>
  <feColorMatrix type="saturate" values="0"/>
</filter>
`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -420 2400 1620" width="2400" height="1620" role="img" aria-label="Puerta verde de una casa al atardecer">
<!-- Dibujo propio de PetCare 360°. Generado por src/landing/puerta/generar-puerta.mjs (no editar a mano). -->
<defs>${defs}</defs>
${escena()}
</svg>
`
writeFileSync(join(AQUI, '..', 'img', 'puerta.svg'), svg)
console.log('puerta.svg', Math.round(svg.length / 1024), 'KB')
