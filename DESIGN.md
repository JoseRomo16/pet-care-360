---
version: alpha
name: PETCARE 360°
description: >
  PWA de cuidado de mascotas a domicilio para tres roles (Cliente, Personal, Administrador).
  Cálida y confiable: lienzo casi blanco, tinta azul marino, un solo coral de acción
  (#BE5130) usado con moderación, Poppins para títulos y Mulish para cuerpo, esquinas
  redondeadas (10/16/24) y una sola sombra suave. La pieza firma es la tarjeta de visita:
  hora grande y una ruta punteada hasta la casa. WCAG 2.2 AA en cada par de color.
colors:
  # Primitivos
  coral: "#E8734A"            # marca — solo superficie/decoración, nunca texto pequeño
  coral-action: "#BE5130"     # acción accesible (blanco encima 4.76:1)
  navy: "#1F3B57"
  navy-deep: "#16324A"
  ink: "#16222E"
  accent: "#2E86AB"           # foco, íconos, bordes activos, títulos grandes
  link: "#256E8C"
  muted: "#5B6B78"
  hairline: "#E2E9EF"
  border-strong: "#7F92A1"    # borde que identifica un control (campos, estrellas, vacío): 3.22:1 sobre blanco
  canvas: "#FBFCFD"
  surface: "#FFFFFF"
  surface-soft: "#EAF1F7"
  success: "#1E7D4F"
  warning: "#9A5B00"
  danger: "#C0392B"
  success-on-dark: "#7FD1A6"  # ícono de éxito sobre ink (aviso)
  gold: "#F2B544"             # acento NO semántico del Admin; solo sobre navy-deep
  tint-success: "#EDF6F1"
  tint-warning: "#F6ECDD"
  tint-danger: "#FBEEEC"
  tint-info: "#E2EEF3"
  tint-coral: "#FCEDE6"
  # Semánticos
  primary: "{colors.coral-action}"
  on-primary: "#FFFFFF"
  text: "{colors.ink}"
  text-muted: "{colors.muted}"
  text-link: "{colors.link}"
  bg: "{colors.canvas}"
  bg-elevated: "{colors.surface}"
  bg-subtle: "{colors.surface-soft}"
  focus-ring: "{colors.accent}"
  info: "{colors.link}"
  scrim: "rgba(22,34,46,.45)"
  border-control: "{colors.border-strong}"
  on-role: "#FFFFFF"
  # Tinte por rol (barra superior, navegación activa, botón "rol", día/hora seleccionados)
  role-cliente: "{colors.navy}"
  role-personal: "{colors.success}"
  role-admin: "{colors.navy-deep}"
  role-cliente-soft: "{colors.surface-soft}"   # fondo del ítem de navegación activo
  role-personal-soft: "{colors.tint-success}"
  role-admin-soft: "{colors.surface-soft}"
  role-admin-accent: "{colors.gold}"           # barra de 4 px bajo la barra superior del Admin
typography:
  display:  { fontFamily: Poppins, fontSize: 40px, fontWeight: 600, lineHeight: 1.1 }
  h1:       { fontFamily: Poppins, fontSize: 28px, fontWeight: 600, lineHeight: 1.2 }
  h2:       { fontFamily: Poppins, fontSize: 22px, fontWeight: 600, lineHeight: 1.3 }
  title:    { fontFamily: Poppins, fontSize: 18px, fontWeight: 500, lineHeight: 1.4 }
  body:     { fontFamily: Mulish, fontSize: 16px, fontWeight: 400, lineHeight: 1.55 }
  body-sm:  { fontFamily: Mulish, fontSize: 14px, fontWeight: 400, lineHeight: 1.5 }
  caption:  { fontFamily: Mulish, fontSize: 12px, fontWeight: 500, lineHeight: 1.4 }
  button:   { fontFamily: Poppins, fontSize: 15px, fontWeight: 600, lineHeight: 1 }
  numeric:  { fontFamily: Mulish, fontSize: inherit, fontVariantNumeric: tabular-nums }
rounded: { sm: 8px, button: 10px, card: 16px, sheet: 24px, pill: 999px }
spacing: { s1: 4px, s2: 8px, s3: 12px, s4: 16px, s5: 24px, s6: 32px, s8: 48px, s10: 64px }
elevation:
  card: "0 1px 2px rgba(22,34,46,.06), 0 4px 12px rgba(22,34,46,.08)"
  sheet: "0 -2px 16px rgba(22,34,46,.12)"
  focus: "0 0 0 2px {colors.canvas}, 0 0 0 4px {colors.accent}"
motion:
  press: 120ms
  ui: 200ms
  ease-out: "cubic-bezier(.2,.8,.2,1)"
breakpoints: { sm: 360px, md: 768px, lg: 1024px, xl: 1280px }
containers: { content: 960px, admin: 1200px, form: 40rem, aside: 20rem, button-min-desktop: 16rem }
components:
  button-primary:          { backgroundColor: "{colors.primary}", textColor: "{colors.on-primary}", rounded: "{rounded.button}", minHeight: 44px, typography: "{typography.button}" }
  button-primary-pressed:  { backgroundColor: "{colors.primary}", filter: "brightness(.92)" }
  button-primary-disabled: { opacity: .5, cursor: not-allowed }
  button-rol:              { backgroundColor: "{colors.role-*}", textColor: "{colors.on-role}", rounded: "{rounded.button}", minHeight: 44px }
  button-block-desktop:    { width: auto, minWidth: "{containers.button-min-desktop}", note: "≥ lg; a todo lo ancho dentro de dialog y acceso" }
  button-secondary:        { backgroundColor: transparent, border: "1.5px solid {colors.navy}", textColor: "{colors.navy}" }
  button-ghost:            { backgroundColor: transparent, textColor: "{colors.text-link}" }
  button-destructive:      { backgroundColor: "{colors.danger}", textColor: "#FFFFFF" }
  text-input:              { backgroundColor: "{colors.surface}", border: "1px solid {colors.border-control}", rounded: "{rounded.button}", minHeight: 48px }
  text-input-focused:      { boxShadow: "{elevation.focus}" }
  text-input-error:        { border: "1px solid {colors.danger}" }
  card:                    { backgroundColor: "{colors.surface}", rounded: "{rounded.card}", boxShadow: "{elevation.card}", padding: "{spacing.s4}", layout: "flex column, hijos sin estirar; CTA final al fondo" }
  kpi:                     { backgroundColor: "{colors.surface}", rounded: "{rounded.card}", boxShadow: "{elevation.card}", padding: "{spacing.s4}" }
  tabs:                    { backgroundColor: "{colors.surface-soft}", selected: "{colors.surface} + texto {colors.role-*}", minHeight: 44px, rounded: "{rounded.button}" }
  section-link:            { textColor: "{colors.text-link}", minHeight: 44px, typography: "{typography.body-sm}", fontWeight: 700 }
  chip-exito:              { backgroundColor: "{colors.tint-success}", textColor: "{colors.success}", rounded: "{rounded.pill}" }
  chip-aviso:              { backgroundColor: "{colors.tint-warning}", textColor: "{colors.warning}", rounded: "{rounded.pill}" }
  chip-peligro:            { backgroundColor: "{colors.tint-danger}", textColor: "{colors.danger}", rounded: "{rounded.pill}" }
  chip-info:               { backgroundColor: "{colors.tint-info}", textColor: "{colors.link}", rounded: "{rounded.pill}" }
  visita-hero:             { backgroundColor: "{colors.navy}", textColor: "{colors.on-role}", rounded: "{rounded.sheet}" }
  topbar:                  { backgroundColor: "{colors.role-*}", textColor: "{colors.on-role}", borderBottom: "4px {colors.role-admin-accent} (solo Admin)", logo: "isotipo coral sobre pastilla {colors.surface}" }
  dialog:                  { backgroundColor: "{colors.surface}", rounded: "{rounded.sheet}", backdrop: "{colors.scrim}" }
---

# PETCARE 360° — Sistema de diseño

> Contrato para personas y agentes de IA. Los valores se leen de los tokens (front matter
> arriba ↔ `apps/web/src/styles/tokens.css`). En componentes no se escriben hex ni px a mano.
> Si cambias un valor, cámbialo aquí primero y luego en `tokens.css`: no deben divergir.

## Overview

PETCARE 360° lleva el cuidado de la mascota a la casa: un veterinario o estilista llega a
la puerta a una hora acordada. La interfaz se siente **cálida, cercana y confiable**: mucho
aire, tinta azul marino seria, un coral afectuoso reservado para la acción principal y
esquinas redondeadas amables. Tres roles comparten un mismo lenguaje; cada uno se reconoce
por su **tinte de rol** y por la densidad de su superficie (ver *Superficies por rol*).

**Características clave**
- Un solo acento de acción (coral #BE5130) por pantalla; el resto es blanco + tinta.
- Pieza firma: la **tarjeta de visita** — hora grande, ruta punteada SVG hasta una casa.
- Móvil primero y PWA instalable; en escritorio la app gana navegación lateral, no se estira.
- Accesible por defecto (WCAG 2.2 AA), con foco visible y objetivos táctiles ≥ 44 px.
- Fechas y horas siempre en zona America/Bogota, formato es-CO (12 h, «a. m.»/«p. m.»).

## Colors

### Brand & Accent
- **Coral acción** (`{colors.primary}` — #BE5130): relleno del botón primario y coral como texto. Uno por pantalla.
- **Coral de marca** (`{colors.coral}` — #E8734A): logo, ilustración, superficies decorativas. Nunca lleva texto pequeño.
- **Azul acento** (`{colors.accent}` — #2E86AB): anillo de foco, íconos, bordes activos, títulos grandes.
- **Enlace** (`{colors.text-link}` — #256E8C): enlaces de texto normal y botón *ghost*.

### Role tints
**Una sola regla:** el tinte de rol (`--pc-role`, fijado por `data-rol` en `.pc-app`) pinta
la barra superior, el indicador de navegación activa (barra de 3 px + fondo `role-*-soft`),
`button-rol` y el día/hora/opción seleccionados al agendar. Nada más usa el tinte.
- **Cliente** (`{colors.role-cliente}` — #1F3B57 navy): además, héroe de visita.
- **Personal** (`{colors.role-personal}` — #1E7D4F verde): agenda del día, acciones operativas.
- **Administrador** (`{colors.role-admin}` — #16324A navy-deep) + **barra de acento oro**
  (`{colors.role-admin-accent}` — #F2B544) de 4 px bajo la barra superior. El Admin **no** usa
  el ámbar de aviso #9A5B00 como cromo: ese color queda reservado al estado «aviso». El oro
  es decorativo y solo va sobre navy-deep (nunca sobre blanco: 1.83:1).
- El isotipo coral va siempre sobre una pastilla blanca (radio `button`) para verse sobre cualquier tinte.

### Surface
- **Canvas** (`{colors.bg}` — #FBFCFD): fondo de la app.
- **Surface** (`{colors.bg-elevated}` — #FFFFFF): tarjetas, diálogos, campos.
- **Surface soft** (`{colors.bg-subtle}` — #EAF1F7): chips neutros, zonas sutiles, esqueletos.
- **Scrim** (`{colors.scrim}` — ink al 45 %): fondo de diálogos modales.

### Hairlines & Borders
- **Hairline** (`{colors.hairline}` — #E2E9EF): divisores y contornos de lista. No se combina sombra y borde fuerte en el mismo elemento.
- **Border strong** (`{colors.border-strong}` — #7F92A1): bordes que identifican un control (campos, estrellas vacías) y el contorno discontinuo del estado vacío. ≥ 3:1 sobre blanco y canvas (WCAG 1.4.11).

### Text
- **Ink** (`{colors.text}` — #16222E): texto principal. Nunca negro puro.
- **Muted** (`{colors.text-muted}` — #5B6B78): secundario. **Es el gris más claro permitido.**

### Semantic
- **Éxito** #1E7D4F sobre tinte #EDF6F1 · **Aviso** #9A5B00 sobre #F6ECDD · **Peligro** #C0392B sobre #FBEEEC · **Info** #256E8C sobre #E2EEF3.
- Estados de cita → chip: Programada = info · Confirmada = éxito · Realizada = neutro (surface soft, ya pasó) · Cancelada = peligro · No atendida = aviso. Siempre texto + ícono, nunca solo color.

## Typography

### Font Family
**Poppins** (600/500) para títulos, cifras grandes y botones; **Mulish Variable** para cuerpo.
Ambas empaquetadas con `@fontsource` (sin CDN externo, compatible con CSP `'self'`).

### Hierarchy
| Token | Tamaño | Peso | Line height | Familia | Uso |
|---|---|---|---|---|---|
| `display` | 40 | 600 | 1.1 | Poppins | Hora en la tarjeta de visita, cifras KPI |
| `h1` | 28 | 600 | 1.2 | Poppins | Título de pantalla |
| `h2` | 22 | 600 | 1.3 | Poppins | Sección |
| `title` | 18 | 500 | 1.4 | Poppins | Título de tarjeta / fila |
| `body` | 16 | 400 | 1.55 | Mulish | Texto corrido, campos |
| `body-sm` | 14 | 400 | 1.5 | Mulish | Metadatos, ayudas |
| `caption` | 12 | 500 | 1.4 | Mulish | Etiquetas de chip, sufijos «a. m.» |
| `button` | 15 | 600 | 1.0 | Poppins | Etiquetas de CTA |
| `numeric` | — | — | — | — | `tabular-nums` en precios, horas y KPIs |

### Principles
- Cuerpo mínimo 16 px en campos (evita el zoom de iOS); line-height de cuerpo ≥ 1.5.
- Tamaños en `rem` para respetar el tamaño de texto del sistema.
- Sentence case en títulos y botones; sin MAYÚSCULAS sostenidas ni *eyebrows* decorativos.
- La hora se compone como número grande + sufijo pequeño («9:30 a. m.») y no se parte en dos líneas.

### Note on Font Substitutes
Si las fuentes no cargan: `system-ui, -apple-system, 'Segoe UI', sans-serif`.

## Layout

### Spacing System
Rejilla 4/8: `s1 4 · s2 8 · s3 12 · s4 16 · s5 24 · s6 32 · s8 48 · s10 64`.
Dentro de componente 8/12 · entre bloques 16/24 · entre secciones 32 · márgenes de página 16 → 24 → 32.

### Grid & Container
- Móvil: una columna, ancho fluido, márgenes de 16 px.
- `lg` (≥ 1024): navegación lateral a todo lo alto (la lista de destinos queda fija al
  desplazar) + contenido con ancho máximo `{containers.content}` (960); el Admin usa
  `{containers.admin}` (1200). Las rejillas de tarjetas pasan a 2–4 columnas, las listas
  siguen en una.
- Formularios (`.pc-form`): ancho máximo `{containers.form}` (40rem), también en escritorio.
- CTA `bloque` en `lg`: ancho automático con mínimo 16rem; a todo lo ancho dentro de diálogos
  y pantallas de acceso; en la barra de acción se alinea a la derecha.
- Detalle a dos columnas (`.pc-detalle` → `.pc-detalle__principal` + `.pc-detalle__lateral`):
  una columna en móvil; en `lg`, principal fluida + lateral de `{containers.aside}` (fija al desplazar).
- Rejilla de tarjetas (`.pc-rejilla`): columnas de ≥ 16rem, tantas como quepan.

### Whitespace Philosophy
Una idea por bloque. El aire separa; los bordes y sombras solo cuando agrupan algo que se toca.

## Elevation & Depth

| Nivel | Tratamiento | Uso |
|---|---|---|
| 0 · plano | Sin sombra, sobre canvas | Texto, encabezados, listas planas |
| 1 · tarjeta | `{elevation.card}` sobre surface | Tarjetas de mascota, cita, plan, KPI |
| 2 · hoja | `{elevation.sheet}` + `{colors.scrim}` | Diálogos, barra de acción fija |
| 3 · foco | `{elevation.focus}` (gap canvas 2 px + anillo accent 2 px) | Todo control con `:focus-visible` |

### Decorative Depth
Solo la tarjeta de visita usa profundidad decorativa (ruta punteada SVG). No hay gradientes de relleno.

## Shapes

### Border Radius Scale
| Token | Valor | Uso |
|---|---|---|
| `sm` | 8 | Chips cuadrados, miniaturas |
| `button` | 10 | Botones, campos, selectores |
| `card` | 16 | Tarjetas, filas destacadas |
| `sheet` | 24 | Diálogos, tarjeta de visita |
| `pill` | 999 | Chips de estado, días del selector, avatar |

### Iconography
Una sola familia: **lucide-react**, trazo 2, 18–24 px. Íconos decorativos con `aria-hidden`;
botones solo-ícono con `aria-label`. Nada de emoji como ícono estructural. Especie de la
mascota con ícono propio (perro, gato, otro).

## Components

### Buttons
**`button-primary`** — Coral acción, texto blanco, radio 10, alto mín. 44, `button`. La acción principal de la pantalla: «Agendar visita», «Confirmar», «Guardar».
**`button-primary-pressed`** — Brillo al 92 %, sin mover el layout, 120 ms.
**`button-primary-disabled`** — Opacidad 50 %, `disabled` nativo (no enfocable), cursor not-allowed. Si el motivo no es obvio, va con texto de ayuda debajo (p. ej. «Podrás marcarla como realizada a partir del día de la visita»).
**`button-rol`** — Relleno del tinte de rol; la acción operativa del Personal/Admin («Confirmar visita», «Marcar como realizada»).
**`button-secondary`** — Contorno navy 1.5 px. **`button-ghost`** — solo texto enlace. **`button-destructive`** — relleno peligro, siempre tras un diálogo de confirmación.
**Loading** — un *spinner* reemplaza el ícono, la etiqueta se mantiene, `aria-busy`, ancho estable.

### Inputs & Forms
**`text-input`** — Surface, borde `border-strong` 1 px, radio 10, alto 48, `body`. Label siempre visible arriba; ayuda en `body-sm` muted debajo.
**`text-input-focused`** — anillo `{elevation.focus}`. **`text-input-error`** — borde peligro + mensaje con ícono bajo el campo, enlazado con `aria-describedby`.
Al enviar con errores, la alerta de error recibe el foco. Campos opcionales se marcan «(opcional)»; los obligatorios no llevan asterisco.

### Cards & Containers
**`card`** — Surface, radio 16, sombra `card`, padding 16. Título `title`, meta `body-sm` muted. Columna flex: en una fila de rejilla la tarjeta se estira pero sus hijos no; un botón final (o `.pc-tarjeta__pie`) baja al fondo para alinear CTAs entre tarjetas vecinas.
**`kpi`** — Misma piel que `card` (sombra nivel 1, sin borde): cifra `h1` tabular + etiqueta `body-sm`.
**`visita-hero`** (firma) — Fondo navy, hora en `display` + sufijo `caption`, servicio y mascota, ruta punteada SVG hacia una casa. Solo aparece una vez: la próxima visita del Cliente.
**`fila`** — Fila de lista tocable completa (≥ 56 px): hora tabular a la izquierda, título + meta, chip de estado a la derecha.

### Navigation
Barra superior con isotipo (pastilla blanca) y tinte de rol. Móvil: barra inferior de ≤ 5 destinos (ícono + etiqueta, `aria-current`, indicador superior de 3 px en tinte de rol). `lg+`: la misma navegación pasa a columna lateral a todo lo alto con indicador izquierdo de 3 px. Encabezado de pantalla con «volver» explícito en pantallas de detalle.
**`tabs`** — Componente `Pestanas` (patrón ARIA Tabs: `tablist` + un `tabpanel`, tabindex itinerante, ← → Inicio Fin). Pestañas de 44 px; la activa en surface con texto del tinte de rol. En `lg` no se estiran a todo el ancho.
**`section-link`** (`.pc-enlace-seccion`) — «Ver todas» en la cabecera de sección: texto enlace `body-sm` 700 con área de 44 px.

### Badges / Status
**`chip-*`** — Pill, tinte suave + texto del color semántico (≥ 4.6:1), ícono de 14 px. Ver mapeo de estados en *Colors › Semantic*.

### Tables & Data
KPIs del Admin como tarjetas de cifra (`display` + etiqueta `body-sm`), cifras con `tabular-nums`. Barras horizontales simples con valor escrito al lado (nunca solo la longitud). Dinero en COP sin decimales (`$ 85.000`).

### Feedback
**Aviso (toast)** — `role="status"`, esquina inferior, 4 s, no tapa la barra de acción. **Alerta** — inline, con ícono; la de error usa `role="alert"`. **Vacío** — ícono + una frase de qué falta + la acción para resolverlo. **Cargando** — esqueletos con la forma del contenido (estáticos con movimiento reducido). **Error de carga** — mensaje + «Reintentar» solo si el fallo es transitorio (sin red, 5xx); si el recurso no existe (404) se dice «No encontramos lo que buscas» y se ofrece un enlace de regreso (p. ej. «Volver a la agenda»). El título del vacío es `h2` por defecto; `h3` dentro de una sección.

### Dialog
**`dialog`** — `<dialog>` nativo, radio 24, foco atrapado y devuelto al cerrar, Escape cierra. En móvil se ancla abajo como hoja.

## Motion

| Token | Valor | Uso |
|---|---|---|
| `press` | 120 ms | Respuesta al presionar botones y filas |
| `ui` | 200 ms | Apertura de diálogos, cambio de pestañas, aparición de avisos |
| `ease-out` | `cubic-bezier(.2,.8,.2,1)` | Todas las entradas |

- El movimiento responde a una acción; no hay animaciones de entrada en cada sección.
- Solo se animan `opacity` y `transform`. Salidas más rápidas que entradas.
- `prefers-reduced-motion: reduce` → transiciones y animaciones a ~0 ms y una sola iteración (nada en bucle: el esqueleto queda en tinte fijo), sin desplazamientos ni `scroll-behavior` suave.

## Accessibility

Objetivo **WCAG 2.2 AA**. Pares verificados:

| Par | Ratio | Texto normal | Grande / UI |
|---|---|---|---|
| ink #16222E / canvas #FBFCFD | 15.7:1 | ✓ | ✓ |
| muted #5B6B78 / canvas | 5.35:1 | ✓ | ✓ |
| blanco / navy #1F3B57 | 11.5:1 | ✓ | ✓ |
| blanco / coral acción #BE5130 | 4.76:1 | ✓ | ✓ |
| blanco / verde personal #1E7D4F | 5.12:1 | ✓ | ✓ |
| blanco / navy-deep admin #16324A | 13.21:1 | ✓ | ✓ |
| oro #F2B544 / navy-deep (barra de acento Admin) | 7.22:1 | ✓ | ✓ |
| coral de marca #E8734A / pastilla blanca (isotipo) | 3.01:1 | ✗ | ✓ |
| navy-deep / surface-soft (nav activa Admin) | 11.59:1 | ✓ | ✓ |
| navy / surface-soft (nav activa Cliente) | 10.11:1 | ✓ | ✓ |
| verde personal / tint-success (nav activa Personal) | 4.65:1 | ✓ | ✓ |
| border-strong #7F92A1 / blanco · canvas | 3.22 · 3.13:1 | ✗ | ✓ |
| success-on-dark #7FD1A6 / ink (aviso) | 8.89:1 | ✓ | ✓ |
| link #256E8C / blanco | 5.69:1 | ✓ | ✓ |
| success / tint-success | 4.65:1 | ✓ | ✓ |
| warning / tint-warning | 4.64:1 | ✓ | ✓ |
| danger / tint-danger | 4.80:1 | ✓ | ✓ |
| link / tint-info | 4.82:1 | ✓ | ✓ |
| accent #2E86AB / canvas (foco, íconos) | 4.00:1 | ✗ | ✓ |
| ⚠️ blanco / coral de marca #E8734A | 3.01:1 | ✗ | solo grande |
| ⚠️ oro #F2B544 / blanco | 1.83:1 | ✗ | ✗ — prohibido |

Reglas:
- Foco visible con `:focus-visible` en todo control; nunca `outline: none` sin reemplazo.
- Objetivos táctiles ≥ 44 × 44 px (`--pc-touch-min`), separados ≥ 8 px.
- HTML nativo primero (`button`, `a`, `input`, `dialog`); ARIA solo para llenar vacíos.
- Enlace «Saltar al contenido» al inicio; `document.title` por pantalla; un `h1` por pantalla.
- El color nunca es el único portador de significado (chips con ícono + texto; estrellas con radios accesibles).
- Errores: inline junto al campo + alerta enfocada al enviar.

## Role surfaces

| Rol | Contexto | Inicio | Densidad | Lo que manda |
|---|---|---|---|---|
| **Cliente** | Teléfono, en casa, sin prisa | `/cliente` — próxima visita (héroe) + accesos | Aireada | Agendar en ≤ 4 pasos, ver qué pasó en cada visita |
| **Personal** | Teléfono en la calle, entre visitas | `/personal` — agenda del día con selector de días | Media, una mano | La siguiente visita y su acción (confirmar / realizada / tratamiento) |
| **Administrador** | Escritorio | `/admin` — KPIs, servicios más pedidos, citas | Densa, escaneable | Ver el día de un vistazo y gestionar catálogo y personal |

## Do's and Don'ts

### Do
- Usar tokens semánticos (`--pc-color-*`) en componentes; primitivos solo en `tokens.css`.
- Un botón `primary` por pantalla; acciones operativas con `button-rol`.
- Mostrar fechas como «hoy», «mañana» o «mar 15 dic» y horas como «9:30 a. m.».
- Escribir botones con verbo + objeto («Agendar visita», «Guardar mascota»); el aviso repite el verbo («Visita agendada»).
- Dar a cada pantalla sus estados vacío, cargando y error.

### Don't
- Texto pequeño sobre coral de marca #E8734A, ni accent #2E86AB como texto de cuerpo.
- Grises más claros que #5B6B78 para texto.
- Rejillas de tarjetas idénticas para todo, gradientes decorativos o sombras extra.
- MAYÚSCULAS en etiquetas, emoji como íconos, flechas «→» añadidas a botones.
- Estirar la vista móvil en escritorio sin navegación lateral ni ancho máximo.

## Responsive Behavior

### Breakpoints
| Nombre | Ancho | Cambios clave |
|---|---|---|
| `sm` | 360 | Base móvil, una columna, barra inferior |
| — | 560 | Formularios a 2 columnas, opciones de servicio a 2 |
| — | 720 | Accesos y cifras a 4 columnas |
| `lg` | 1024 | Navegación lateral, barra de acción deja de flotar sobre la nav |
| `xl` | 1280 | Más margen lateral; el contenido no crece más allá del ancho máximo |

### Touch Targets
44 px mínimo; días del selector y estrellas ≥ 44 px aunque el glifo sea menor.

### Collapsing Strategy
Reducir columnas, nunca reordenar filas. La acción principal de un flujo (agendar,
contratar) vive en una barra de acción fija abajo en móvil y respeta `safe-area-inset-bottom`.

## Agent Prompt Guide

### Quick Color Reference
Acción `#BE5130` · Tinta `#16222E` · Muted `#5B6B78` · Navy `#1F3B57` · Navy-deep (Admin) `#16324A` ·
Oro (acento Admin) `#F2B544` · Foco `#2E86AB` · Canvas `#FBFCFD` · Hairline `#E2E9EF` ·
Borde de control `#7F92A1` · Éxito `#1E7D4F` · Aviso `#9A5B00` · Peligro `#C0392B`.

### Example Component Prompts
- «Añade una fila de cita del Personal: `fila` con hora `numeric` a la izquierda, nombre de la mascota en `title`, dirección en `body-sm` muted, `chip-info` a la derecha; toda la fila es un enlace de ≥ 56 px.»
- «Crea el estado vacío de Mascotas: ícono lucide 32 px en muted, una frase en `body` y `button-primary` "Registrar mascota".»

### Iteration Guide
1. Cambia un componente a la vez y nómbralo por su token.
2. Lee valores de `tokens.css`; si falta uno, añádelo aquí y allí antes de usarlo.
3. Cada variante o estado nuevo es una entrada separada en `components:`.
4. Verifica contraste de todo par nuevo y añádelo a la tabla de *Accessibility*.
5. Revisa a 390 px y a 1280 px, con teclado y con `prefers-reduced-motion`.
6. Ejecuta `npm run lint`, `npm run build` y la auditoría de diseño (`impeccable`) antes de cerrar.
7. Ante un vacío en este documento, pregunta; no inventes.

## Known Gaps
- Modo oscuro (se definirá como mapa semántico paralelo y se verificará por separado).
- Gráficos avanzados del panel (hoy: barras simples con valor escrito).
- Notificaciones push y mapa de rutas (fuera del alcance de esta versión).
