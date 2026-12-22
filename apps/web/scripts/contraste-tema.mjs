// Verifica los pares de color del tema oscuro (WCAG 2.2 AA: texto 4.5:1, UI/gráficos 3:1). Uso: node scripts/contraste-tema.mjs
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const C = { canvas: '#0D1A16', surface: '#15261F', s50: '#1A2E27', s100: '#203830', s200: '#2B463D', s300: '#3D5E52', sk50: '#173029', sk100: '#24453B', chrome: '#0F2B24', chromeAdm: '#0A211C', raised: '#1B4137', mango: '#FFB01F', ink: '#12231E', pino: '#0B3B32' }
const T = 4.5, U = 3
const pares = [
  ['texto / lienzo', '#F5EEDD', C.canvas, T], ['texto / superficie', '#F5EEDD', C.surface, T], ['texto / muted', '#F5EEDD', C.s100, T],
  ['secundario slate-700 / superficie', '#CDDDD6', C.surface, T], ['apoyo slate-600 / superficie', '#B0C6BD', C.surface, T], ['apoyo slate-600 / lienzo', '#B0C6BD', C.canvas, T], ['apoyo slate-600 / muted', '#B0C6BD', C.s100, T],
  ['ícono slate-500 / superficie', '#93AFA4', C.surface, U], ['borde de control slate-400 / superficie', '#7F9E92', C.surface, U], ['borde de control slate-400 / lienzo', '#7F9E92', C.canvas, U],
  ['enlace / superficie', '#6FE0C6', C.surface, T], ['enlace / lienzo', '#6FE0C6', C.canvas, T], ['foco / superficie', '#6FE0C6', C.surface, U],
  ['Cliente: on-primary / primary', '#2E0716', '#FF8FB5', T], ['Cliente: primary como texto / superficie', '#FF8FB5', C.surface, T], ['Cliente: tint-text / tint', '#FFB3CE', '#3A1626', T], ['Cliente: on-primary / hover', '#2E0716', '#FFB0CB', T],
  ['Personal: on-primary / primary', '#04231D', '#4FD1B5', T], ['Personal: primary como texto / superficie', '#4FD1B5', C.surface, T], ['Personal: tint-text / tint', '#8FEBD6', '#0F3A33', T],
  ['Admin: on-primary / primary (mango)', '#12231E', '#FFB01F', T], ['Admin: primary como texto / superficie', '#FFB01F', C.surface, T], ['Admin: tint-text / tint', '#FFD27A', '#3A2C0E', T],
  ['éxito texto / tinte', '#6FDDA2', '#123626', T], ['aviso texto / tinte', '#FFCB6B', '#3A2C0E', T], ['peligro texto / tinte', '#FF9A8A', '#3E1D19', T], ['peligro texto / superficie', '#FF9A8A', C.surface, T],
  ['info texto / tinte', '#7FD3E4', '#12333B', T], ['neutro texto / tinte', '#B9CCC4', '#22352F', T],
  ['punto éxito / superficie', '#3CC283', C.surface, U], ['punto aviso / superficie', '#F0B03A', C.surface, U], ['punto peligro / superficie', '#F26B57', C.surface, U], ['punto info / superficie', '#38B6CF', C.surface, U],
  ['destructivo texto / relleno', '#2B0A06', '#FF9A8A', T], ['destructivo hover', '#2B0A06', '#FFB3A6', T],
  ['chrome: texto / barra', '#FFFFFF', C.chrome, T], ['chrome: texto apagado / barra', '#BFD8CF', C.chrome, T], ['chrome: texto apagado / barra Admin', '#BFD8CF', C.chromeAdm, T], ['chrome: apagado / hover', '#BFD8CF', C.raised, T],
  ['chrome: Cliente activo blanco / bugambilia', '#FFFFFF', '#C01F5E', T], ['chrome: Personal activo pino / aguamarina', C.pino, '#6FE0C6', T], ['chrome: Admin activo / mango', '#072C25', '#FFB01F', T],
  ['chrome: acento mango / barra', '#FFB01F', C.chrome, U], ['chrome: acento aguamarina / barra', '#6FE0C6', C.chrome, U],
  ['toast: blanco / fondo', '#FFFFFF', '#24453B', T], ['toast: ícono / fondo', '#8FD6B4', '#24453B', U],
  ['avatar texto / fondo', '#E3F3EC', C.sk100, T], ['mascota perro / bg', '#FF9DBD', '#3A1626', U], ['mascota gato / bg', '#6FE0C6', '#0F3A33', U], ['mascota otro / bg', '#FFCB6B', '#3A2C0E', U],
  ['bloque mango: tinta / mango', C.ink, C.mango, T], ['bloque mango: texto atenuado / mango', '#3B3A1C', C.mango, T],
  ['portada de acceso (pino) texto / pino', '#FFFFFF', C.pino, T], ['filete sand-200 / superficie (decorativo)', C.s200, C.surface, 1.0],
  ['borde sand-300 / superficie (secundario)', C.s300, C.surface, 1.5],
]
let fallos = 0
for (const [n, f, b, min] of pares) { const r = cr(f, b); const ok = r >= min; if (!ok) fallos++; console.log(`${ok ? 'OK  ' : 'FALLA'} ${r.toFixed(2).padStart(5)}:1 (mín ${min})  ${n}`) }
console.log(fallos ? `\n${fallos} par(es) bajo el mínimo` : '\nTodos los pares cumplen'); process.exit(fallos ? 1 : 0)
