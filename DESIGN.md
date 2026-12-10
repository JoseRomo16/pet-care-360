---
name: PETCARE 360° Design System
description: >
  Sistema de diseño de PETCARE 360° (app de servicios para mascotas a domicilio:
  cliente, personal, administrador). Fuente de verdad de tokens para construir UI
  cálida, confiable y accesible (WCAG 2.2 AA). Los agentes leen VALORES solo desde
  estos tokens; nunca escriben hex o px a mano.
colors:
  # Primitivos (valor crudo)
  coral:        "#E8734A"   # marca — decorativo / superficie
  coral-action: "#BE5130"   # acción accesible (relleno de botón, coral como texto)
  navy:         "#1F3B57"
  navy-deep:    "#16324A"
  ink:          "#16222E"
  accent:       "#2E86AB"   # decorativo / grande / anillo de foco
  link:         "#256E8C"   # enlaces de texto normal (accesible)
  muted:        "#5B6B78"
  border:       "#E2E9EF"
  canvas:       "#FBFCFD"
  surface:      "#FFFFFF"
  surface-alt:  "#EAF1F7"
  success:      "#1E7D4F"
  warning:      "#9A5B00"
  danger:       "#C0392B"
  # Semánticos (rol → referencia)
  primary:        "{colors.coral-action}"
  on-primary:     "#FFFFFF"
  brand-decor:    "{colors.coral}"
  text:           "{colors.ink}"
  text-muted:     "{colors.muted}"
  text-link:      "{colors.link}"
  bg:             "{colors.canvas}"
  bg-elevated:    "{colors.surface}"
  focus-ring:     "{colors.accent}"
typography:
  display:   { family: Poppins, size: 40, weight: 600, lh: 1.1 }
  h1:        { family: Poppins, size: 28, weight: 600, lh: 1.2 }
  h2:        { family: Poppins, size: 22, weight: 600, lh: 1.3 }
  title:     { family: Poppins, size: 18, weight: 500, lh: 1.4 }
  body:      { family: Mulish,  size: 16, weight: 400, lh: 1.55 }
  body-sm:   { family: Mulish,  size: 14, weight: 400, lh: 1.5 }
  caption:   { family: Mulish,  size: 12, weight: 500, lh: 1.4 }
  button:    { family: Poppins, size: 15, weight: 600, lh: 1.0 }
spacing: { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s8: 48, s10: 64 }
rounded: { sm: 8, button: 10, card: 16, sheet: 24, pill: 999 }
elevation:
  card:  "0 1px 2px rgba(22,34,46,.06), 0 4px 12px rgba(22,34,46,.08)"
  sheet: "0 -2px 16px rgba(22,34,46,.12)"
  focus: "0 0 0 2px #FBFCFD, 0 0 0 4px #2E86AB"   # gap + anillo (no se apoya en el coral)
breakpoints: { sm: 360, md: 768, lg: 1024, xl: 1280 }
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.button}"
    minHeight: 44
---

# PETCARE 360° — Sistema de diseño

> Contrato para humanos y agentes de IA: **los valores de color, espacio, radio y
> tipografía se leen de los tokens** (frontmatter de arriba / variables CSS). No se
> escriben hex ni px a mano en los componentes.

## 1. North Star

PETCARE 360° se siente **cálido, cercano y confiable** — el cuidado de una mascota en
casa. Visual limpio, mucho aire, esquinas redondeadas y un coral afectuoso como sello
de marca sobre una base azul marino seria. Sirve a tres roles (cliente, personal,
administrador) con el mismo lenguaje.

**Características clave:** cálido pero profesional · legible primero · accesible por
defecto (AA) · táctil y móvil-primero · consistente entre los tres roles.

## 2. Tokens y cómo usarlos

Dos capas: **primitivos** (valor crudo, p. ej. `coral`) y **semánticos** (rol, p. ej.
`primary`). Los componentes consumen **semánticos**; así un cambio de marca se propaga
sin tocar componentes. Convención de nombres: `--pc-{categoría}-{rol}-{variante}`,
minúsculas y con guion, prefijo `pc` (PetCare).

```css
:root{
  /* color */
  --pc-coral:#E8734A; --pc-coral-action:#BE5130;
  --pc-navy:#1F3B57; --pc-navy-deep:#16324A; --pc-ink:#16222E;
  --pc-accent:#2E86AB; --pc-link:#256E8C; --pc-muted:#5B6B78;
  --pc-border:#E2E9EF; --pc-canvas:#FBFCFD; --pc-surface:#FFFFFF; --pc-surface-alt:#EAF1F7;
  --pc-success:#1E7D4F; --pc-warning:#9A5B00; --pc-danger:#C0392B;
  /* roles */
  --pc-color-primary:var(--pc-coral-action); --pc-color-on-primary:#FFFFFF;
  --pc-color-text:var(--pc-ink); --pc-color-text-muted:var(--pc-muted);
  --pc-color-link:var(--pc-link); --pc-color-bg:var(--pc-canvas);
  --pc-color-focus:var(--pc-accent);
  /* espacio / radio */
  --pc-space-1:4px; --pc-space-2:8px; --pc-space-3:12px; --pc-space-4:16px;
  --pc-space-5:24px; --pc-space-6:32px; --pc-space-8:48px; --pc-space-10:64px;
  --pc-radius-sm:8px; --pc-radius-button:10px; --pc-radius-card:16px;
  --pc-radius-sheet:24px; --pc-radius-pill:999px;
}
```

## 3. Color

Grupos de rol. Cada entrada: **Nombre** (`token` — #hex): dónde se usa.

**Marca y acción**
- **Coral** (`brand-decor` — #E8734A): sello de marca; fondos, badges, ilustración, logo.
- **Coral acción** (`primary` — #BE5130): relleno de botón primario y coral como texto.
- **Azul acento** (`accent` — #2E86AB): íconos, bordes activos, anillo de foco, títulos grandes.
- **Enlace** (`text-link` — #256E8C): enlaces de texto normal.

**Superficie:** canvas #FBFCFD (fondo app) · surface #FFFFFF (tarjetas) · surface-alt
#EAF1F7 (chips, zonas sutiles) · border #E2E9EF (hairlines).

**Texto:** ink #16222E (principal) · muted #5B6B78 (secundario — el más claro permitido).

**Semánticos:** success #1E7D4F · warning #9A5B00 · danger #C0392B · info #256E8C.

### Contraste (WCAG 2.2 AA — verificado)

Objetivos: texto normal ≥ 4.5:1, texto grande (≥18.66px bold o ≥24px) y UI/íconos/bordes ≥ 3:1.

| Par | Ratio | Normal | Grande/UI |
|---|---|---|---|
| ink #16222E sobre canvas #FBFCFD | 15.7:1 | ✓ | ✓ |
| muted #5B6B78 sobre canvas | 5.35:1 | ✓ | ✓ |
| blanco sobre navy #1F3B57 | 11.5:1 | ✓ | ✓ |
| **blanco sobre coral-acción #BE5130** | **4.76:1** | ✓ | ✓ |
| link #256E8C sobre blanco | 5.69:1 | ✓ | ✓ |
| accent #2E86AB sobre canvas (foco/UI) | 4.00:1 | — | ✓ |
| success/warning/danger sobre blanco | ≥5.1:1 | ✓ | ✓ |
| ⚠️ blanco sobre coral de marca #E8734A | 3.01:1 | ✗ | ✓ |
| ⚠️ accent #2E86AB como texto normal | 4.11:1 | ✗ | ✓ |

**Reglas con nombre (no negociables):**
- 🎨 **«El coral es superficie, no tinta.»** El coral de marca #E8734A no lleva texto
  pequeño. El botón primario usa **#BE5130 con texto blanco**. Blanco sobre #E8734A solo
  en texto grande/bold.
- 🔵 **«El acento es para grande y no-texto.»** #2E86AB sirve a íconos, bordes, anillo de
  foco y títulos grandes; para enlaces de texto normal usa **#256E8C**.
- ⚫ **«El gris medio es el piso.»** #5B6B78 es el texto más claro permitido; nunca más claro.

**Modo oscuro:** se documenta como un mapa semántico paralelo (mismos roles, otros
valores) y se verifica de forma independiente — nunca se infiere del claro. (Pendiente, ver §12.)

## 4. Tipografía

Poppins para títulos/CTA, Mulish para cuerpo.

| Token | Tamaño | Peso | LH | Familia | Uso |
|---|---|---|---|---|---|
| display | 40 | 600 | 1.1 | Poppins | Héroe de pantalla |
| h1 | 28 | 600 | 1.2 | Poppins | Título de página |
| h2 | 22 | 600 | 1.3 | Poppins | Sección |
| title | 18 | 500 | 1.4 | Poppins | Título de tarjeta |
| body | 16 | 400 | 1.55 | Mulish | Texto corrido |
| body-sm | 14 | 400 | 1.5 | Mulish | Secundario |
| caption | 12 | 500 | 1.4 | Mulish | Etiquetas / meta |
| button | 15 | 600 | 1.0 | Poppins | Etiquetas de CTA |

**Principios:** cuerpo mínimo **16px** (app de consumo; no reducir por densidad);
line-height del cuerpo ≥ 1.5; títulos más ajustados (1.1–1.3); un paso de escala entre
niveles contiguos; usar `rem` y respetar Dynamic Type para que el texto escale.

## 5. Espaciado y layout

Escala base **4/8**: `s1 4 · s2 8 · s3 12 · s4 16 · s5 24 · s6 32 · s8 48 · s10 64`.
Ritmo vertical: dentro de componente 8/12 · entre secciones 24/32 · bloques de página 48/64.
Gutters fluidos: 16 (móvil) → 24 (tablet) → 32 (desktop). Todo valor sale de la escala;
sin números arbitrarios.

## 6. Forma y elevación

Radios: `sm 8 · button 10 · card 16 · sheet 24 · pill 999` — redondeado cálido, acorde
al tono amable de mascotas. Sombras como tokens afinados a la tinta navy:
`card = 0 1px 2px rgba(22,34,46,.06), 0 4px 12px rgba(22,34,46,.08)`;
`sheet = 0 -2px 16px rgba(22,34,46,.12)`. Hairlines con `border` #E2E9EF; no mezclar
sombra y borde fuerte en el mismo elemento.

## 7. Componentes

Cada componente se especifica con el mismo bloque (anatomía · variantes · tamaños · estados).

### Botón
- **Anatomía:** [ícono opcional] + etiqueta; min-height 44px; padding `s2 s4`; radio `button`.
- **Variantes:** primary (relleno #BE5130, texto blanco) · secondary (contorno navy, texto navy) · ghost (solo texto link) · destructive (relleno danger, texto blanco).
- **Tamaños:** sm 36 · md 44 · lg 52 (altura).
- **Estados:** ver §8. Loading = spinner reemplaza la etiqueta, ancho fijo, `aria-busy`.

### Campo de formulario (Input)
- **Anatomía:** label (siempre visible) · control · hint/ayuda · error inline.
- Borde `border`; foco = anillo de foco; error = borde danger + mensaje con ícono y texto.
- Nunca usar solo color para el error (ícono + texto). `label[for]` asociado al control.

### Tarjeta (servicio / mascota / cita)
Surface #FFFFFF, radio `card`, sombra `card`, padding `s4`. Título `title`, metadatos `body-sm` muted.

### Chip / Estado (pill)
Radio `pill`, fondo surface-alt o tono semántico al 12%, texto del color semántico (AA), con ícono. Estados de cita: Programada (info), Confirmada (accent), Realizada (success), Cancelada/No atendida (muted/danger).

### Navegación
Móvil: bottom nav (4–5 destinos, íconos + etiqueta). Desktop/admin (lg+): side nav.

### Otros
Modal/Sheet (radio `sheet`, foco atrapado), fila de lista, avatar, calificación por
estrellas, pin de mapa, y los estados **vacío / cargando / error** de cada pantalla.

## 8. Estados de interacción

Cada componente interactivo define los seis, expresados con tokens:

- **default / hover / active (pressed) / disabled / loading** por variante.
- **focus-visible (obligatorio):** anillo de 2px en accent #2E86AB con **2px de
  desplazamiento** (gap blanco), usando `:focus-visible` (no `:focus`). El desplazamiento
  evita que el anillo se apoye sobre el coral (donde el contraste cae a 1.37:1). **Nunca
  se eliminan los outlines.**
- Feedback de presión en 80–150ms; el pressed cambia color/opacidad/elevación **sin mover
  los límites de layout**.
- **disabled** = menor énfasis **y** no enfocable/activable; el color no es el único
  indicador.

## 9. Responsive

Breakpoints: `sm 360` (base móvil) · `md 768` (tablet) · `lg 1024` · `xl 1280`.
Móvil-primero; una columna → varias en `md`; bottom nav en móvil, side nav en `lg+`;
probar a **375px** y en horizontal; respetar *safe-area insets*; el contenido nunca queda
oculto tras headers o barras de CTA fijas.

## 10. Accesibilidad (WCAG 2.2 AA)

- **Contraste:** según la tabla de §3 (4.5 / 3 / 3).
- **Imágenes:** las significativas llevan `alt` descriptivo; las decorativas `alt=""` / `aria-hidden`.
- **Semántica:** `<button>`, `<a>`, `<input>` nativos primero; ARIA solo para llenar vacíos;
  los controles con solo ícono llevan `aria-label` y anuncian pressed/expanded/selected.
- **Foco:** orden = orden visual; atrapado en modales y devuelto al cerrar.
- **Objetivo táctil:** ≥ 44×44pt (iOS) / 48×48dp (Android); ampliar el área si el glifo es menor.
- **Teclado:** toda la app operable sin ratón; `prefers-reduced-motion` respetado.
- **Formularios:** label, hint y error inline + resumen de errores enfocado al enviar.
- **El color nunca es el único portador de significado** (acompañar con ícono o texto).

## 11. Reglas de oro

1. **Lee tokens, nunca hardcodees** — cero hex/px crudos en el código de componentes.
2. **El coral es superficie, no tinta** — el botón primario es #BE5130 con texto blanco.
3. **Todo control define sus estados** — default, hover, focus-visible, active, disabled, loading — o no está terminado.
4. **El foco de teclado siempre es visible** — anillo accent 2px con `:focus-visible`; jamás quitar outlines.
5. **Cumple WCAG 2.2 AA** — 4.5:1 texto, 3:1 grande/UI; verifica claro **y** oscuro por separado.
6. **Pégate a la rejilla 4/8** — espacios, tamaños y radios solo desde tokens de escala.
7. **Objetivos táctiles ≥ 44pt** y el color nunca es el único indicador.
8. **Solo íconos vectoriales, una familia, trazo consistente** — nada de emoji como ícono estructural.

## 12. Do's & Don'ts · Dónde vive · Pendientes

**Do:** usar semánticos, texto ≥16px, estados completos, AA siempre, redondeado cálido.
**Don't:** coral con texto pequeño, blanco sobre #E8734A en cuerpo, acento #2E86AB como
enlace pequeño, quitar foco, inventar espaciados, color como único indicador.

**Dónde vive:** este archivo es la fuente de verdad de tokens. Cuando exista el frontend,
los tokens se materializan en un único `tokens.css` / `tailwind.config` que **referencia
estos valores** (DESIGN.md y código no deben divergir).

**Pendientes (known gaps):** mapa de modo oscuro; set de íconos definitivo; micro-animaciones
y curvas de easing; gráficos del panel de administrador; tono de voz/copy. Ante un vacío,
el agente **pregunta**, no inventa.
