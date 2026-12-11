---
name: PETCARE 360°
description: >
  PWA de cuidado de mascotas a domicilio para tres roles (Cliente, Personal, Administrador).
  Convención de la categoría ejecutada con precisión: lienzo gris frío, superficies blancas con
  sombra doble suave, tinta casi negra, un único azul de acción, estados en pares tinte/texto,
  Inter Variable con cifras tabulares, íconos lucide. Tema claro único, WCAG 2.2 AA.
colors:
  canvas: "#F3F4F6"
  surface: "#FFFFFF"
  surface-subtle: "#F9FAFB"
  surface-muted: "#F3F4F6"
  hairline: "#E5E7EB"
  border-control: "#D1D5DB"
  border-strong: "#858D9B"
  ink: "#111827"
  ink-secondary: "#374151"
  ink-muted: "#4B5563"
  icon-gray: "#6B7280"
  action-blue: "#2563EB"
  action-blue-deep: "#1D4ED8"
  on-action: "#FFFFFF"
  action-tint: "#EFF6FF"
  action-tint-strong: "#DBEAFE"
  rating-amber: "#D97706"
  toast-ink: "#111827"
  toast-mint: "#34D399"
  scrim: "rgba(17, 24, 39, .5)"
  success-tint: "#ECFDF5"
  success-text: "#047857"
  success-dot: "#059669"
  warning-tint: "#FFFBEB"
  warning-text: "#B45309"
  warning-dot: "#D97706"
  danger-tint: "#FEF2F2"
  danger-text: "#B91C1C"
  danger-dot: "#DC2626"
  info-tint: "#EFF6FF"
  info-text: "#1D4ED8"
  info-dot: "#2563EB"
  neutral-tint: "#F3F4F6"
  neutral-text: "#374151"
  neutral-dot: "#6B7280"
typography:
  display:
    fontFamily: "Inter Variable, Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: "2.25rem"
    letterSpacing: "-0.02em"
    fontFeature: "'cv11', 'ss01'"
  h1:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
    letterSpacing: "-0.01em"
    fontFeature: "'cv11', 'ss01'"
  h2:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: "1.75rem"
    fontFeature: "'cv11', 'ss01'"
  title:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.5rem"
    fontFeature: "'cv11', 'ss01'"
  body:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
    fontFeature: "'cv11', 'ss01'"
  body-sm:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    fontFeature: "'cv11', 'ss01'"
  label:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: "1.125rem"
    fontFeature: "'cv11', 'ss01'"
  caption:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
    fontFeature: "'cv11', 'ss01'"
  button:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: "1.25rem"
    fontFeature: "'cv11', 'ss01'"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "24px"
  space-6: "32px"
  space-7: "40px"
  space-8: "48px"
  space-10: "64px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.on-action}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-deep}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-subtle}"
  button-tonal:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
  button-tonal-hover:
    backgroundColor: "{colors.hairline}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.action-blue}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  button-ghost-hover:
    backgroundColor: "{colors.action-tint}"
    textColor: "{colors.action-blue-deep}"
  button-peligro:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.md}"
    height: "44px"
  button-peligro-hover:
    backgroundColor: "{colors.danger-tint}"
  button-destructive:
    backgroundColor: "{colors.danger-text}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.md}"
    height: "44px"
  button-disabled:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.icon-gray}"
  button-sm:
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "4px 12px"
    height: "36px"
  text-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
    height: "48px"
  text-input-disabled:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink-muted}"
  chip-info:
    backgroundColor: "{colors.info-tint}"
    textColor: "{colors.info-text}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 10px 2px 8px"
    height: "24px"
  chip-exito:
    backgroundColor: "{colors.success-tint}"
    textColor: "{colors.success-text}"
    rounded: "{rounded.pill}"
  chip-aviso:
    backgroundColor: "{colors.warning-tint}"
    textColor: "{colors.warning-text}"
    rounded: "{rounded.pill}"
  chip-peligro:
    backgroundColor: "{colors.danger-tint}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.pill}"
  chip-neutro:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.neutral-text}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-desde-600:
    padding: "20px"
  visita:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  acceso:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "16px 8px"
  acceso-icono:
    backgroundColor: "{colors.action-tint}"
    textColor: "{colors.action-blue}"
    rounded: "{rounded.md}"
    size: "40px"
  fila:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    padding: "12px 16px"
    height: "64px"
  fila-hover:
    backgroundColor: "{colors.surface-subtle}"
  avatar-persona:
    backgroundColor: "{colors.action-tint-strong}"
    textColor: "{colors.action-blue-deep}"
    rounded: "{rounded.pill}"
    size: "44px"
  nav-tab-activa:
    textColor: "{colors.action-blue}"
    typography: "{typography.caption}"
    height: "64px"
  nav-tab-activa-icono:
    backgroundColor: "{colors.action-tint}"
    rounded: "{rounded.pill}"
    width: "56px"
    height: "30px"
  nav-lateral-item:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
  nav-lateral-item-activo:
    backgroundColor: "{colors.action-tint}"
    textColor: "{colors.action-blue-deep}"
  tabs:
    backgroundColor: "{colors.hairline}"
    rounded: "{rounded.md}"
    padding: "3px"
  tabs-tab-seleccionada:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    height: "38px"
  seleccion-dia-hora:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.md}"
  opcion-seleccionada:
    backgroundColor: "{colors.action-tint}"
    rounded: "{rounded.md}"
    height: "64px"
  tabla-encabezado:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.caption}"
    padding: "10px 16px"
  dialog:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
    width: "min(520px, 100vw - 32px)"
  toast:
    backgroundColor: "{colors.toast-ink}"
    textColor: "{colors.on-action}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
---

# Design System: PETCARE 360°

> Contrato para personas y agentes de IA, derivado del código publicado en `apps/web/src`.
> Los valores normativos están en el front matter de arriba y en `apps/web/src/styles/tokens.css`;
> deben coincidir. En componentes se consumen los tokens semánticos (`--pc-color-*`, `--pc-text-*`,
> `--pc-radius-*`, `--pc-shadow-*`, `--pc-space-*`), nunca hex ni px a mano.

## Overview

**Creative North Star: "El oficio de lo conocido"**

PETCARE 360° no busca parecer distinta: se ve como la app de servicio a domicilio que la gente ya sabe usar, y gana por el detalle con que está hecha. Un lienzo gris frío sostiene superficies blancas con una sombra doble apenas perceptible; la tinta es casi negra, el único color que pide acción es un azul, y el resto del color está reservado para decir en qué estado está algo. Nada es decorativo: cada borde, sombra o tinte agrupa algo que se toca o comunica un estado.

La jerarquía la hacen el tamaño, el peso y el aire, no el color. Inter Variable con cifras tabulares lleva todo el texto, de modo que horas, fechas y precios se alinean en columna. Tres roles comparten exactamente el mismo lenguaje y el mismo azul; lo que cambia entre ellos es la densidad y la composición, no la piel.

**Key Characteristics:**
- Un solo color de acción (azul #2563EB) en los tres roles; el resto es blanco, gris y tinta.
- Estados siempre como par tinte + texto oscuro del mismo tono, con punto o ícono, nunca solo color.
- Superficies blancas sin borde, separadas del lienzo por sombra doble suave; filetes de 1 px dentro.
- Inter Variable autoalojada, `tabular-nums` en todo lo que es cifra u hora.
- Móvil primero con barra de pestañas inferior; en escritorio, columna lateral fija de 240 px.

## Colors

Paleta neutra fría con un único azul de acción y cuatro pares de estado; tema claro único.

### Primary
- **Azul de acción** (#2563EB): relleno del botón primario, día y hora elegidos, pasos completados del progreso, ícono de marca, enlaces, anillo de foco, `accent-color` de casillas. Blanco encima 5.17:1.
- **Azul profundo** (#1D4ED8): hover del primario y texto sobre tinte azul (ítem activo de la barra lateral, número de paso, chip «Programada»). 6.16:1 sobre #EFF6FF.
- **Tinte azul** (#EFF6FF): fondo del ítem de navegación activo, del ícono de accesos y vacío, de la opción elegida, de la fila de tabla seleccionada y de la parada «siguiente» del Personal.
- **Tinte azul fuerte** (#DBEAFE): fondo del avatar de iniciales de personas, anillo exterior del paso actual, selección de texto, hover sobre la parada «siguiente».

### Neutral
- **Lienzo** (#F3F4F6): fondo de la app. También relleno tonal de botones secundarios dentro de tarjetas y de notas.
- **Superficie** (#FFFFFF): tarjetas, listas, tablas, barra de pestañas, barra lateral, diálogos, campos.
- **Superficie sutil** (#F9FAFB): hover de fila, encabezado de tabla, campo deshabilitado, casillas.
- **Filete** (#E5E7EB): separadores entre filas, bordes de barra, borde de días y horas sin elegir; también el carril del control segmentado.
- **Borde de control** (#D1D5DB): borde del botón secundario sobre el lienzo y del resumen de filtros.
- **Borde fuerte** (#858D9B): el borde que identifica un campo de texto y las estrellas vacías (3.34:1 sobre blanco, 3.04:1 sobre lienzo).
- **Tinta** (#111827): texto principal y títulos. 16.12:1 sobre el lienzo.
- **Tinta secundaria** (#374151): texto de apoyo en tarjetas, ítems de la barra lateral, pestañas sin elegir.
- **Tinta tenue** (#4B5563): metadatos, ayudas, etiquetas de datos. Es el gris más claro permitido para texto (6.87:1 sobre el lienzo).
- **Gris de ícono** (#6B7280): solo íconos, placeholders y texto de botón deshabilitado; nunca texto informativo sobre el lienzo (4.39:1).

### Estados
- **Éxito** texto #047857 sobre #ECFDF5, punto #059669.
- **Aviso** texto #B45309 sobre #FFFBEB, punto #D97706.
- **Peligro** texto #B91C1C sobre #FEF2F2, punto #DC2626.
- **Info** texto #1D4ED8 sobre #EFF6FF, punto #2563EB.
- **Neutro** texto #374151 sobre blanco con contorno interior de filete, punto #6B7280.
- Estados de cita: Programada = info, Confirmada = éxito, Realizada = neutro, Cancelada = peligro, No atendida = aviso.
- **Calificación** (#D97706): solo estrellas llenas, nunca texto.
- **Aviso flotante**: fondo tinta #111827, texto blanco, ícono menta #34D399 (9.23:1).

### Named Rules
**La regla del azul único.** Un solo color pide acción en toda la app y en los tres roles: #2563EB. Si un elemento azul no se puede tocar ni indica selección, foco o estado «info», sobra.

**La regla del par de estado.** Todo estado se pinta como tinte claro + texto oscuro del mismo tono (≥ 4.8:1), acompañado de un punto de 6 px o un ícono de 14 px; el tono saturado («dot») nunca lleva texto.

## Typography

**Fuente única:** Inter Variable (`@fontsource-variable/inter`, autoalojada, compatible con CSP `'self'`), con respaldo `Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`. Rasgos `cv11` y `ss01` activos en todo el documento. Una sola familia: la jerarquía sale del peso (400/500/600/700) y del tamaño, no de un contraste de familias.

### Hierarchy
- **Display** (700, 30/36, −0.02em): precio del plan. Cifra grande, una por tarjeta.
- **H1** (700, 24/32, −0.01em): título de pantalla («Hola, Laura»), título de acceso, cifras del resumen del Administrador, comprobante.
- **H2** (600, 20/28): título de diálogo, número del día en el selector, precios en línea.
- **Title** (600, 18/24): título de sección, de tarjeta, de la visita y del paso; día de la línea de tiempo.
- **Body** (400, 16/24): texto corrido, campos (16 px evita el zoom de iOS); en 600 para el título de fila.
- **Body-sm** (400, 14/20): metadatos, celdas de tabla, enlaces de sección, ítems de la barra lateral.
- **Label** (500, 13/18): ayudas y errores de campo, texto de accesos, contexto de cifras.
- **Caption** (500, 12/16): chips (en 600), etiquetas de la barra de pestañas, encabezados de tabla, sufijos «a. m.».
- **Button** (600, 15/20): etiquetas de botón.

### Named Rules
**La regla de la cifra tabular.** Toda hora, fecha, precio, cantidad o cifra lleva `font-variant-numeric: tabular-nums`; la hora se compone como número + sufijo pequeño («9:30» + «a. m.») y no se parte.

**La regla de la frase normal.** Títulos, botones y etiquetas en sentence case. La única palabra en mayúsculas es el logotipo «PETCARE 360°» (14 px, 700, +0.02em).

## Layout

Rejilla de 4 px (`space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 24 · `space-6` 32 · `space-7` 40 · `space-8` 48 · `space-10` 64). Dentro de un componente 8/12; entre bloques de una sección 12/16; entre secciones de pantalla 24 en móvil y 32 desde 1024 px.

- **Margen lateral (`--pc-gutter`)**: 16 px; 24 px desde 600 px; 32 px desde 1024 px.
- **Contenido**: ancho máximo 1120 px (`--pc-ancho-contenido`) centrado; formularios a 40rem; columna lateral de detalle a 20rem.
- **Móvil**: una columna; barra superior de 56 px con la marca y salir; barra de pestañas fija de 64 px; el contenido reserva su alto más 32 px abajo.
- **Escritorio (≥ 1024 px)**: rejilla `240px | 1fr`. La barra lateral es blanca con filete derecho, fija a todo lo alto, con marca arriba y la persona y «Salir» al fondo. Contenido con 32 px arriba y 64 px abajo.
- **Detalle a dos columnas** (`.pc-detalle`, `.pc-inicio`, `.pc-mascota-cuerpo`): una columna en móvil; en escritorio principal fluida + lateral de 20rem fija al desplazar.
- **Rejilla de tarjetas** (`.pc-rejilla`): columnas de al menos 16rem (planes: 18rem), tantas como quepan.
- **Accesos rápidos**: tres mosaicos en fila en móvil; en el lateral de escritorio se vuelven filas compactas dentro de una sola tarjeta con filetes.
- **Barra de acción** (`.pc-barra-accion`): pegajosa sobre la barra de pestañas en móvil, a sangre del margen; en escritorio se queda en línea.

## Elevation & Depth

Profundidad de dos niveles más un nivel de interfaz superpuesta. Las superficies no llevan borde: la sombra doble (un contacto de 1–2 px y una difusión amplia) las separa del lienzo gris.

**Shadow Vocabulary**
- **Tarjeta** (`0 1px 2px rgba(17,24,39,.04), 0 4px 16px rgba(17,24,39,.06)`): tarjetas, listas con filetes, tablas, accesos, visita, vacío, esqueleto, resumen.
- **Elevada** (`0 2px 4px rgba(17,24,39,.06), 0 12px 32px rgba(17,24,39,.14)`): hover de tarjetas que navegan (visita, accesos, `pc-card--enlace`), diálogos, aviso flotante, enlace «Saltar al contenido».
- **Barra** (sin sombra: `border-top` 1 px #E5E7EB): barra de pestañas y barra de acción en móvil. El token `--pc-shadow-bar` existe pero no se usa.
- **Foco**: no es sombra; `outline` de 2 px #2563EB con 2 px de separación (ver Accessibility).

### Named Rules
**La regla de la sombra que se gana.** Solo lleva sombra lo que es una superficie (tarjeta, lista, tabla, diálogo); dentro de ella se separa con filetes de 1 px #E5E7EB, nunca con otra tarjeta sombreada anidada.

## Shapes

- **sm 8 px**: ítems de la barra lateral, botones pequeños, enlaces con área de toque, pastilla de próxima cita de mascota, ícono de acceso compacto.
- **md 12 px**: botones, campos, alertas, notas, días y horas, opciones, control segmentado, aviso flotante, ícono de accesos y vacío.
- **lg 16 px**: tarjetas, listas, tablas, visita, accesos, diálogos, tarjeta de acceso.
- **pill 999 px**: chips de estado, cápsula del ícono activo en la barra de pestañas, pista de las barras del panel, contador de filtros.
- **Círculo**: avatares (44 px; 32 sm; 64 lg), botón solo-ícono de 44 px, puntos del progreso (24 px) y de la línea de tiempo (12 px).

Bordes: 1 px como norma; 2 px solo en el plan recomendado (borde azul completo) y en los puntos del progreso. Íconos: una sola familia, `lucide-react`, trazo 2, 14–24 px según contexto.

## Components

### Buttons
Rectángulos de esquina 12 px, alto mínimo 44 px, 600 a 15 px, gap 8 px entre ícono y texto; presión `scale(.98)` en 120 ms.
- **Primario** (`.pc-btn--primary`; `--rol` es alias): azul de acción, texto blanco; hover azul profundo.
- **Secundario**: blanco con borde #D1D5DB sobre el lienzo; dentro de una superficie blanca pasa automáticamente a relleno tonal #F3F4F6 sin borde (hover #E5E7EB).
- **Tonal**: relleno #F3F4F6 sin borde, para acciones secundarias dentro de tarjetas.
- **Ghost**: solo texto azul; hover con tinte azul.
- **Peligro**: blanco, texto rojo #B91C1C, borde rojo claro; hover con tinte rojo. Para «Cancelar visita» antes de confirmar.
- **Destructivo**: relleno #B91C1C, texto blanco; solo dentro del diálogo de confirmación.
- **Deshabilitado**: gris explícito (#F3F4F6, texto #6B7280, filete), no solo opacidad. **Cargando**: conserva el color, `aria-busy`, giro de 18 px.
- **Pequeño** (`--sm`): 36 px, esquina 8 px, 14 px 600. **Bloque** (`--bloque`): ancho completo en móvil; en escritorio ancho automático con mínimo 12rem, salvo dentro de tarjetas, diálogos y acceso.
- **Solo ícono** (`.pc-icon-btn`): círculo de 44 px, transparente, hover #E5E7EB, siempre con `aria-label`.

### Inputs & Forms
- **Campo** (`.pc-campo__control`): blanco, borde 1 px #858D9B, esquina 12 px, alto 48 px, padding 12/14, 16 px. Hover: borde #4B5563. Foco: contorno azul 2 px + borde azul. Error: borde rojo y contorno rojo al enfocar. Deshabilitado: #F9FAFB y tinta tenue.
- Etiqueta siempre visible arriba (14 px 600); «(opcional)» en 400 tenue; ayuda y error en 13 px debajo, el error con ícono de 16 px.
- **Select** con chevron propio; **textarea** desde 112 px.
- **Casilla** (`.pc-check`): caja #F9FAFB con filete y esquina 12, casilla de 24 px en azul.
- Formularios a 40rem; pares de campos a dos columnas desde 560 px.

### Chips
Cápsula de 24 px de alto, 12 px 600, padding 2/10/2/8, tabulares. Llevan un punto de 6 px en el tono del estado, o un ícono de 14 px en su lugar. Variantes: info, éxito, aviso, peligro y neutro (blanco con contorno interior de filete). Sobre un fondo azul (parada «siguiente») el chip info pasa a blanco.

### Cards & Containers
- **Tarjeta** (`.pc-card` = `.pc-tarjeta`): blanca, esquina 16, sombra de tarjeta, padding 16 (20 desde 600 px), columna flex con gap 12; un botón final o `__pie` baja al fondo para alinear acciones entre tarjetas vecinas.
- **Lista con filetes** (`.pc-lista` > `.pc-fila`): una sola superficie con filas separadas por filete; fila de al menos 64 px, título 16/600, meta 14 en tinta tenue con íconos grises; hover #F9FAFB.
- **Datos** (`.pc-datos--filas`): etiqueta a la izquierda, valor a la derecha (500, tabular) entre filetes; se apilan bajo 400 px.
- **Nota** (`.pc-nota`): caja #F3F4F6, esquina 12, 14 px en tinta secundaria.

### Navigation
- **Barra de pestañas (móvil)**: blanca con filete superior, hasta 5 destinos de 64 px; ícono de 24 px y etiqueta de 12 px. Activa: texto azul 600 y cápsula #EFF6FF de 56 × 30 px detrás del ícono, `aria-current="page"`.
- **Barra lateral (escritorio)**: ítems de 40 px, ícono de 18 px, 14 px 500 en tinta secundaria; hover #F3F4F6; activo #EFF6FF con texto #1D4ED8 600.
- **Encabezado de pantalla**: H1 + subtítulo 14 tenue; acciones a la derecha; «Volver» como enlace azul de 44 px en pantallas de detalle.
- **Cabecera de sección**: título 18/600 y, a la derecha, «Ver todas» como enlace azul 14/600 con área de 44 px.
- **Control segmentado** (`Pestanas`, patrón ARIA Tabs): carril #E5E7EB con 3 px de relleno y esquina 12; pestaña elegida blanca con sombra mínima; en escritorio no se estira.

### Selección (agendar)
- **Día**: 60 × 72 px, filete, número en H2 tabular; elegido en azul lleno con texto blanco. Fila desplazable con *snap*.
- **Hora**: 44 px, 14/600 tabular, en rejilla de ≥ 5.75rem; elegida en azul lleno; ocupada tachada sobre gris.
- **Opción** (`.pc-opcion`): fila de 64 px con filete y esquina 12; elegida con borde azul y tinte azul.
- **Paso**: número en círculo de 24 px sobre tinte azul + título 18/600.

### Progreso y línea de tiempo
- **Progreso de la cita**: puntos de 24 px unidos por tramos de 2 px; hecho y actual en azul lleno (el actual con anillo #DBEAFE de 3 px); cancelado y alerta con su par de estado.
- **Línea de tiempo de salud**: columna de fecha (día en Title, mes en caption), riel de 2 px y punto de 12 px con anillo del tono de estado.

### Tabla densa
Superficie blanca con sombra de tarjeta y desplazamiento propio; encabezado pegajoso #F9FAFB en caption 600 tenue; celdas 14 px tabulares con filete inferior; filas que navegan estiran su enlace a toda la fila y se marcan en #F3F4F6 al pasar o enfocar. Variante compacta con padding 8/12. Columnas secundarias se ocultan bajo 720 px y se resumen en una segunda línea.

### Feedback
- **Alerta**: caja con esquina 12 y par de estado, ícono a la izquierda; la de error recibe el foco al enviar.
- **Vacío**: superficie con ícono de 24 px en cuadro azul tenue de 48 px, título 16/600 y una frase de 40ch; dentro de tarjeta pierde la sombra.
- **Cargando**: esqueleto con la forma de la lista, latido de opacidad (estático con movimiento reducido).
- **Diálogo**: `<dialog>` nativo, hasta 520 px, esquina 16, sombra elevada, velo tinta al 50 %, cuerpo con padding 24 y acciones a la derecha (a lo ancho bajo 560 px).
- **Aviso flotante**: cápsula tinta con texto blanco 14/500 e ícono menta, centrado sobre la barra de pestañas; en escritorio centrado en el área de contenido.

### Signature: tarjeta de próxima visita
La pieza que abre el Inicio del Cliente: una tarjeta blanca a todo el ancho con el chip de estado en la cabecera, el servicio en Title, el cuándo en 14/500 tabular, un filete, y debajo quién (avatar de iniciales + nombre + oficio) y dónde (ícono de ubicación + dirección), cerrando con el botón primario «Ver detalles». Toda la tarjeta es el enlace; al pasar sube a la sombra elevada. En escritorio la acción se coloca a la derecha del título y quién/dónde se reparten en dos columnas.

### Signature: ruta del día (Personal)
Lista con filetes donde la hora manda: 22/28 700 tabular en una columna de 4.5rem. La parada siguiente se tiñe entera de azul claro y lleva la etiqueta «Siguiente» en cápsula azul llena; las cerradas pasan a tinta tenue. Las acciones de la visita se alinean bajo el título.

## Motion

- **Rápida** 120 ms: hover, presión de botones (`scale(.98)`), tarjetas (`scale(.99)`), cambios de color.
- **Base** 200 ms: entrada de pantalla (opacidad + 4 px), diálogo (opacidad + 8 px + `scale(.98)`), aviso, panel de edición, flecha de filtros.
- **Curva**: `cubic-bezier(.2, .8, .2, 1)` para todo.
- Solo se animan `opacity`, `transform`, `background-color`, `border-color`, `color` y `box-shadow`.
- `prefers-reduced-motion: reduce`: duraciones a ~0, una sola iteración, sin desplazamiento suave; el esqueleto queda fijo.

## Accessibility

Objetivo WCAG 2.2 AA. Pares verificados:

| Par | Ratio |
|---|---|
| Tinta #111827 / lienzo #F3F4F6 | 16.12:1 |
| Tinta tenue #4B5563 / lienzo · blanco | 6.87 · 7.56:1 |
| Tinta secundaria #374151 / blanco | 10.31:1 |
| Blanco / azul de acción #2563EB | 5.17:1 |
| Azul de acción / lienzo (enlaces) | 4.70:1 |
| Azul profundo #1D4ED8 / tinte azul #EFF6FF | 6.16:1 |
| Azul profundo / tinte fuerte #DBEAFE (avatar) | 5.49:1 |
| Éxito #047857 / #ECFDF5 | 5.21:1 |
| Aviso #B45309 / #FFFBEB | 4.84:1 |
| Peligro #B91C1C / #FEF2F2 · blanco | 5.91 · 6.47:1 |
| Neutro #374151 / #F3F4F6 | 9.37:1 |
| Menta #34D399 / tinta (aviso) | 9.23:1 |
| Borde fuerte #858D9B / blanco · lienzo (no texto) | 3.34 · 3.04:1 |
| Gris de ícono #6B7280 / blanco (no texto informativo) | 4.83:1 |

Reglas observadas en el código:
- Foco visible en todo: `outline` 2 px #2563EB con 2 px de separación (−2 px dentro de filas y barras); nunca se quita sin reemplazo.
- Objetivos táctiles de 44 px en móvil (`--pc-touch-min`); en escritorio los controles compactos bajan a 36–40 px.
- HTML nativo primero (`button`, `a`, `dialog`, `details`, `fieldset`); ARIA Tabs en el control segmentado; `aria-current` en navegación; `aria-pressed` en día, hora y opción.
- Enlace «Saltar al contenido»; un H1 por pantalla.
- El color nunca va solo: chips con punto o ícono y texto; estrellas con radios accesibles; barras del panel con la cifra y el porcentaje escritos.
- Sin estilos en línea (CSP `style-src 'self'`): longitudes de barras como `rect` SVG.

## Role surfaces

### Cliente
Teléfono, en casa. Densidad aireada. Inicio: saludo en H1, tarjeta de próxima visita, tres accesos (Agendar visita, Mis mascotas, Planes), mascotas con su próxima cita en una pastilla #F9FAFB y la lista «Después» con columna de fecha (día de la semana, número en Title 700, mes). Agendar en tres pasos numerados con días, horas y opciones; en escritorio el resumen vive en la columna lateral fija. Planes en rejilla con el precio en Display.

### Personal
Teléfono en la calle, una mano. Densidad media. Agenda del día con selector de días y la ruta (hora grande, parada siguiente teñida). En el detalle de atención, la tarjeta de acciones se vuelve barra fija sobre las pestañas en móvil, con dos botones al alcance del pulgar; en escritorio va en la columna lateral.

### Administrador
Escritorio. Densidad alta. Panel con una franja de resumen (cuatro cifras en H1 tabular separadas por filetes, 2 × 2 en móvil), tabla de visitas de hoy y barras de reparto (pista de 6 px, valor y porcentaje escritos). Citas con barra de filtros (plegable con `details` en móvil). Catálogo y Personal con tabla + panel lateral de edición de 24rem fijo, sin modales; la fila en edición se tiñe de azul claro.

## Do's and Don'ts

### Do:
- **Do** consumir solo tokens semánticos (`--pc-color-*`, `--pc-text-*`, `--pc-radius-*`, `--pc-shadow-*`, `--pc-space-*`) en componentes; los primitivos viven en `tokens.css`.
- **Do** usar el azul #2563EB para la acción principal de la pantalla, la selección y el foco, igual en los tres roles.
- **Do** pintar cada estado con su par tinte/texto y un punto o ícono, siguiendo el mapeo de estados de cita.
- **Do** poner las superficies blancas (esquina 16, sombra de tarjeta) sobre el lienzo #F3F4F6 y separar su contenido con filetes de 1 px #E5E7EB.
- **Do** mostrar horas y fechas en es-CO con `tabular-nums` («9:00 a. m.», «Hoy», «mañana», «lun 14 dic»).
- **Do** dar a cada pantalla sus estados vacío, cargando y error con la forma del contenido real.
- **Do** escribir botones con verbo + objeto en sentence case («Agendar visita», «Ver detalles»).

### Don't:
- **Don't** introducir un segundo color de acción ni un color por rol; el azul es el mismo para Cliente, Personal y Administrador.
- **Don't** usar texto más claro que #4B5563, ni #6B7280 para texto informativo.
- **Don't** usar degradados, barras de color a un lado de tarjetas o filas, ni anillos interiores para marcar «recomendado» o «siguiente»: se usa borde completo o tinte completo.
- **Don't** anidar tarjetas sombreadas dentro de tarjetas; dentro de una superficie se separa con filetes.
- **Don't** poner texto sobre el tono «dot» de un estado, ni texto en el ámbar de calificación #D97706.
- **Don't** escribir etiquetas en MAYÚSCULAS sostenidas ni añadir etiquetas pequeñas encima de los títulos; el único texto en mayúsculas es el logotipo.
- **Don't** usar emoji como ícono, ni otra familia que no sea lucide en trazo 2.
- **Don't** escribir estilos en línea: la CSP los bloquea.

## Responsive

| Ancho | Cambios |
|---|---|
| < 400 | Datos clave-valor se apilan |
| < 560 | La meta de la fila no se parte (la última pieza se corta con elipsis); chip de estado bajo el título; acciones del diálogo a lo ancho |
| ≥ 560 | Pares de campos a dos columnas, opciones a dos, chip de estado a la derecha de la fila |
| ≥ 600 | Margen 24 px, tarjetas con padding 20, tarjeta de acceso centrada sobre el lienzo |
| < 720 | Tablas ocultan columnas secundarias y las resumen en segunda línea; editar queda solo-ícono |
| ≥ 900 | Resumen del panel en una fila de cuatro |
| ≥ 1024 | Barra lateral de 240 px, margen 32 px, detalle a dos columnas, barra de acción en línea, botones bloque con ancho automático |

Se reducen columnas, no se reordenan filas (salvo el resumen del plan, que sube antes de las elecciones en móvil). Todo lo fijo abajo respeta `safe-area-inset-bottom`.

## Agent Prompt Guide

### Quick Color Reference
Acción `#2563EB` · Hover/texto en tinte `#1D4ED8` · Tinte `#EFF6FF` · Tinta `#111827` · Secundaria `#374151` · Tenue `#4B5563` · Ícono `#6B7280` · Lienzo `#F3F4F6` · Superficie `#FFFFFF` · Filete `#E5E7EB` · Borde de campo `#858D9B` · Éxito `#047857/#ECFDF5` · Aviso `#B45309/#FFFBEB` · Peligro `#B91C1C/#FEF2F2`.

### Example Component Prompts
- «Añade una fila de cita del Administrador dentro de `.pc-lista`: `.pc-fila` de 64 px, hora tabular en `.pc-fila__hora`, mascota en título 16/600, servicio y dirección en meta 14 tenue con íconos lucide de 16 px, `ChipEstado` a la derecha desde 560 px.»
- «Crea el vacío de Mascotas con `Vacio`: ícono PawPrint en el cuadro azul tenue de 48 px, una frase y un botón primario "Registrar mascota".»

### Iteration Guide
1. Parte de las clases de `app.css` (índice al inicio del archivo) antes de crear una nueva.
2. Lee valores de `tokens.css`; si falta uno, añádelo allí y aquí antes de usarlo.
3. Revisa a 390 px y a 1280 px, con teclado y con movimiento reducido.
4. Verifica el contraste de cualquier par nuevo y añádelo a la tabla.
5. Ante un vacío en este documento, pregunta; no inventes.

## Known Gaps
- Modo oscuro: no existe; el tema es claro único (`color-scheme: light`).
- Valores fuera de tokens en el código: bordes del botón peligro (#FECACA, hover #FCA5A5), hover destructivo (#991B1B), anillos de la línea de tiempo (#D1FAE5, #FEF3C7, #FEE2E2), sombra de la pestaña elegida y de la barra de atención fija, esquina de pestaña de 9 px y tipografía de la hora de ruta (22/28 700). Deben pasar a tokens antes de reutilizarse.
- La cabecera de la tarjeta de próxima visita lleva una etiqueta pequeña («Próxima visita») junto al chip; no es un patrón del sistema y no se replica en otras tarjetas.
- Notificaciones push y mapa de rutas: fuera del alcance de esta versión.
