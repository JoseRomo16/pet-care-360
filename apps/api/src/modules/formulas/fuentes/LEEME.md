# Fuentes de la fórmula en PDF

Instancias estáticas TTF con un subconjunto latino (español, símbolos de medida y fracciones). Solo las usa `formulas.pdf.js`; no se
sirven por la web. Ambas tienen licencia SIL Open Font License 1.1 (textos completos en `OFL-Inter.txt` y `OFL-BricolageGrotesque.txt`)
y ninguna declara nombre reservado, así que el subconjunto puede conservar el nombre.

| Archivo | Origen | Uso |
|---|---|---|
| `Inter-Regular.ttf`, `Inter-SemiBold.ttf` | npm `inter-ui@4.1.1`, `web/Inter-*.woff2` (Inter 4.001) | Texto |
| `BricolageGrotesque-Bold.ttf` | npm `@fontsource-variable/bricolage-grotesque` (el de `apps/web`), eje `wght` fijado en 700 | Títulos |

## Cómo se generaron
Con `fonttools==4.67.0` y `brotli` en un entorno de Python. No hace falta repetirlo para trabajar en la API.

```bash
U='U+0020-007E,U+00A0-00AC,U+00AE-017F,U+0192,U+0218-021B,U+02C6,U+02DA,U+02DC,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2032,U+2033,U+2039,U+203A,U+2044,U+2070,U+2074-2079,U+2080-2089,U+20AC,U+2116,U+2122,U+2150-215E,U+2190-2193,U+2212,U+2248,U+2260,U+2264,U+2265,U+25A1'
OPC="--unicodes=$U --layout-features=kern,mark --no-hinting --name-IDs=0,1,2,3,4,5,6,13,14"
pyftsubset Inter-Regular.woff2  $OPC --output-file=Inter-Regular.ttf
pyftsubset Inter-SemiBold.woff2 $OPC --output-file=Inter-SemiBold.ttf
fonttools varLib.instancer bricolage-grotesque-latin-wght-normal.woff2 wght=700 -o bri700.ttf
pyftsubset bri700.ttf $OPC --output-file=BricolageGrotesque-Bold.ttf   # después se renombra (el origen dice «96pt ExtraBold») y se quita STAT
```

`pyftsubset` conserva el formato de entrada: aunque la salida se llame `.ttf`, sigue comprimida como woff2 y pdfkit falla al incrustarla.
Hay que guardarla sin compresión: `t = TTFont(ruta, recalcTimestamp=False); t.flavor = None; t.save(ruta)`.

Se dejan solo `kern` y `mark`: las sustituciones de Inter (por ejemplo «->» convertido en flecha) cambiarían lo que escribió el
profesional. Si cambia el subconjunto, hay que cambiar también `IMPRIMIBLE` en `formulas.texto.js`; una prueba compara los dos.
**Cambiar un TTF cambia los bytes de los PDF nuevos**, no los ya emitidos y guardados.
