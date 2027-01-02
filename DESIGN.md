---
name: PETCARE 360°
description: >
  PWA de cuidado de mascotas a domicilio para tres roles (Cliente, Personal, Administrador) y portada
  pública. Identidad «La puerta de colores»: verde pino en la estructura, mango en los bloques grandes,
  acción por rol (bugambilia Cliente, turquesa Personal, pino con acento mango Administrador), lienzo
  mantequilla, Bricolage Grotesque en títulos e Inter Variable en el cuerpo. Tema claro único, WCAG 2.2 AA.
colors:
  pino: "#0B3B32"
  pino-deep: "#0B3B32"
  admin-chrome: "#072C25"
  chrome-raised: "#16523F"
  on-chrome-muted: "#BFD8CF"
  bugambilia: "#FFB01F"
  bugambilia-action: "#C01F5E"
  bugambilia-deep: "#9C164A"
  bugambilia-tint: "#FDE7EF"
  bugambilia-tint-strong: "#F9CBDB"
  bugambilia-on-dark: "#FF9DBD"
  turquesa: "#0E8A72"
  turquesa-action: "#00705F"
  turquesa-deep: "#005A4C"
  turquesa-tint: "#DCF3EC"
  turquesa-tint-strong: "#BFE8DC"
  turquesa-on-dark: "#6FE0C6"
  mango: "#FFB01F"
  mango-tint: "#FFF0C9"
  mango-text: "#7A4B00"
  menta-tint: "#E9F4EC"
  menta-tint-strong: "#CFE8D8"
  canvas: "#FFF7E8"
  surface: "#FFFFFF"
  sand-subtle: "#FFFAEF"
  sand-muted: "#FBEFD8"
  hairline: "#F1E1C2"
  border-control: "#E3CDA4"
  border-strong: "#8A7656"
  ink: "#12231E"
  ink-secondary: "#2D4640"
  ink-muted: "#4A605A"
  icon-slate: "#6B8078"
  on-action: "#FFFFFF"
  toast-mint: "#8FD6B4"
  scrim: "rgba(22, 34, 46, .5)"
  success-tint: "#E4F5E9"
  success-text: "#1E7D4F"
  success-dot: "#2FA36B"
  warning-tint: "#FFF0C9"
  warning-text: "#7A4B00"
  warning-dot: "#E09B1A"
  danger-tint: "#FCEDE9"
  danger-text: "#B43325"
  danger-dot: "#E0533F"
  danger-deep: "#962A1E"
  info-tint: "#DCF3EC"
  info-text: "#005A4C"
  info-dot: "#0E8A72"
  neutral-tint: "#EEF1EC"
  neutral-text: "#475A55"
  neutral-dot: "#6B8078"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: "2.5rem"
    letterSpacing: "-0.02em"
  h1:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: "2.125rem"
    letterSpacing: "-0.01em"
  h2:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: "1.75rem"
  title:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: "1.5rem"
  button:
    fontFamily: "Bricolage Grotesque Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  body:
    fontFamily: "Inter Variable, Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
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
rounded:
  sm: "8px"
  md: "14px"
  lg: "20px"
  xl: "32px"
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
    backgroundColor: "{colors.bugambilia-action}"
    textColor: "{colors.on-action}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.bugambilia-deep}"
  button-primary-personal:
    backgroundColor: "{colors.turquesa-action}"
    textColor: "{colors.on-action}"
  button-primary-personal-hover:
    backgroundColor: "{colors.turquesa-deep}"
  button-primary-admin:
    backgroundColor: "{colors.pino}"
    textColor: "{colors.on-action}"
  button-primary-admin-hover:
    backgroundColor: "{colors.pino-deep}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.sand-subtle}"
  button-tonal:
    backgroundColor: "{colors.sand-muted}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
  button-tonal-hover:
    backgroundColor: "{colors.hairline}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.turquesa-action}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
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
  button-destructive-hover:
    backgroundColor: "{colors.danger-deep}"
  button-disabled:
    backgroundColor: "{colors.sand-muted}"
    textColor: "{colors.icon-slate}"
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
    backgroundColor: "{colors.sand-subtle}"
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
  visita-heroe:
    backgroundColor: "{colors.mango}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  en-camino:
    backgroundColor: "{colors.bugambilia-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px"
  en-camino-icono:
    backgroundColor: "{colors.bugambilia-action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.pill}"
    size: "40px"
  en-camino-barra:
    backgroundColor: "{colors.bugambilia-tint-strong}"
    rounded: "{rounded.pill}"
    height: "6px"
  eta-carril:
    backgroundColor: "{colors.sand-muted}"
    rounded: "{rounded.md}"
    padding: "3px"
  eta-opcion-elegida:
    backgroundColor: "{colors.turquesa-action}"
    textColor: "{colors.on-action}"
    typography: "{typography.body-sm}"
    rounded: "9px"
    height: "44px"
  acceso:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "16px 8px"
  acceso-icono:
    backgroundColor: "{colors.bugambilia-tint}"
    textColor: "{colors.bugambilia-action}"
    rounded: "{rounded.md}"
    size: "40px"
  vacuna-icono:
    backgroundColor: "{colors.sand-muted}"
    textColor: "{colors.icon-slate}"
    rounded: "{rounded.pill}"
    size: "36px"
  fila:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    padding: "12px 16px"
    height: "64px"
  fila-hover:
    backgroundColor: "{colors.sand-subtle}"
  avatar-persona:
    backgroundColor: "{colors.menta-tint-strong}"
    textColor: "{colors.pino}"
    rounded: "{rounded.pill}"
    size: "44px"
  topbar:
    backgroundColor: "{colors.pino-deep}"
    textColor: "{colors.on-action}"
    height: "56px"
  nav-tab-activa:
    textColor: "{colors.bugambilia-deep}"
    typography: "{typography.caption}"
    height: "64px"
  nav-tab-activa-icono:
    backgroundColor: "{colors.bugambilia-tint}"
    textColor: "{colors.bugambilia-action}"
    rounded: "{rounded.pill}"
    width: "56px"
    height: "30px"
  nav-lateral:
    backgroundColor: "{colors.pino-deep}"
    textColor: "{colors.on-chrome-muted}"
    width: "240px"
  nav-lateral-item:
    textColor: "{colors.on-chrome-muted}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  nav-lateral-item-hover:
    backgroundColor: "{colors.chrome-raised}"
  nav-lateral-item-activo:
    backgroundColor: "{colors.bugambilia-action}"
    textColor: "{colors.on-action}"
  nav-lateral-item-activo-admin:
    backgroundColor: "{colors.mango}"
    textColor: "{colors.pino-deep}"
  tabs:
    backgroundColor: "{colors.sand-muted}"
    rounded: "{rounded.md}"
    padding: "3px"
  tabs-tab-seleccionada:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.bugambilia-deep}"
    typography: "{typography.body-sm}"
    height: "38px"
  seleccion-dia-hora:
    backgroundColor: "{colors.bugambilia-action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.md}"
  opcion-seleccionada:
    backgroundColor: "{colors.bugambilia-tint}"
    rounded: "{rounded.md}"
    height: "64px"
  tabla-encabezado:
    backgroundColor: "{colors.menta-tint}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.caption}"
    padding: "10px 16px"
  tabla-fila-activa:
    backgroundColor: "{colors.menta-tint}"
  kbd:
    backgroundColor: "{colors.sand-subtle}"
    textColor: "{colors.ink-secondary}"
    rounded: "6px"
    padding: "0 4px"
    height: "24px"
  nota:
    backgroundColor: "{colors.menta-tint}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "12px"
  dialog:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
    width: "min(520px, 100vw - 32px)"
  toast:
    backgroundColor: "{colors.pino-deep}"
    textColor: "{colors.on-action}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  auth-portada:
    backgroundColor: "{colors.pino-deep}"
    textColor: "{colors.on-action}"
  auth-panel-movil:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "32px 24px"
---

# Design System: PETCARE 360°

> Contrato para personas y agentes de IA, derivado del código publicado en `apps/web/src`.
> Los valores normativos están en el front matter de arriba y en `apps/web/src/styles/tokens.css`;
> deben coincidir. En componentes se consumen los tokens semánticos (`--pc-color-*`, `--pc-text-*`,
> `--pc-radius-*`, `--pc-shadow-*`, `--pc-space-*`), nunca hex ni px a mano. Los componentes de
> arriba muestran el tinte del Cliente; Personal y Administrador reasignan el primario por rol.

## Overview

**Creative North Star: "La puerta de colores"**

El servicio consiste en que alguien toca a la puerta. La identidad sale de ahí: colores de fachada
colombiana, saturados y en bloques grandes, y el arco de puerta como forma propia (fotos de la portada y
números de los pasos). Verde pino sostiene la estructura, mango pone la energía, bugambilia pide la
acción del Cliente, sobre un lienzo mantequilla con superficies blancas. El color se usa en bloques
llenos y contados; en las pantallas de trabajo (Personal y Administrador) manda la legibilidad.

La jerarquía la hacen el tamaño, el peso y el aire. Bricolage Grotesque (700-800) da voz a títulos,
botones y marca; Inter Variable con cifras tabulares lleva el cuerpo. Los botones son píldoras. El mango
nunca es texto sobre claro: es fondo (con tinta encima, 8.94:1) o acento sobre pino (6.81:1).

### Portada pública (`apps/web/src/landing/`)
Solo para quien no tiene sesión (la app instalada va directo a /acceso); chunk propio. Bandas llenas:
héroe mango, servicios en lista con precios sobre lienzo, pasos sobre pino, ejemplo de historial,
planes sobre mango, cierre bugambilia. Fotografías CC0 locales (fuentes en `landing/img/FUENTES.txt`).
Precios y planes repiten `apps/api/db/seed.sql`: actualizar ambos a la vez. Sin testimonios ni cifras.

**Key Characteristics:**
- Estructura pino (#0B3B32; Administrador #072C25) con lienzo mantequilla #FFF7E8 y superficies blancas.
- Un color de acción por rol: bugambilia #C01F5E (Cliente), turquesa #00705F (Personal), pino #0B3B32 (Administrador).
- Enlaces y foco en turquesa en los tres roles; estados siempre como par tinte + texto con punto o ícono.
- Bricolage Grotesque en títulos y botones; Inter Variable autoalojada en el cuerpo, `tabular-nums` en toda cifra.
- Móvil primero con barra superior pino y pestañas inferiores blancas; en escritorio, columna lateral pino de 240 px.

## Colors

Colores de fachada: pino de estructura, bugambilia, turquesa y mango como tonos de rol y de acento, neutros arena sobre un lienzo mantequilla; tema claro único.

### Primary (acción por rol)
- **Bugambilia de acción** (#C01F5E): primario del Cliente: botón primario, día y hora elegidos, pasos hechos, ítem activo de la barra lateral, línea del peso, barra «en camino». Blanco encima 4.76:1.
- **Bugambilia profundo** (#9C164A): hover del primario del Cliente y texto sobre tinte bugambilia (etiqueta de la visita, pestaña activa, «faltan N min»). 5.21:1 sobre #FDE7EF.
- **Tinte bugambilia** (#FDE7EF) y **tinte bugambilia fuerte** (#F9CBDB): fondo de la tarjeta héroe, de la opción elegida, del aviso «en camino», de la columna de fecha y de la cápsula de la pestaña activa; el fuerte es su filete, su hover y la pista del avance. Texto encima del fuerte solo en tinta.
- **Turquesa de acción** (#00705F): primario del Personal y color de todos los enlaces (5.73:1 con blanco, 5.33:1 sobre el lienzo). Hover y texto en tinte: **turquesa profundo** (#005A4C); tintes #DCF3EC y #BFE8DC.
- **Pino** (#0B3B32): primario del Administrador (11.53:1 con blanco); hover pino profundo; tintes menta #E9F4EC y #CFE8D8 (pino encima 10.11:1).

### Secondary (estructura y marca)
- **Pino profundo** (#0B3B32): barra superior móvil, barra lateral, panel del acceso, aviso flotante. Blanco 13.21:1; texto tenue #BFD8CF 8.94:1. **Pino elevado** (#16523F): hover de ítems y filete interior de la estructura.
- **Acentos sobre pino**: bugambilia claro #FF9DBD (6.49:1), turquesa claro #6FE0C6 (6.77:1) y mango #FFB01F. Los íconos de la barra lateral sin elegir toman el acento del rol.
- **Bugambilia de marca** (#FFB01F): isotipo, huellas e ilustración; nunca texto.
- **Turquesa** (#0E8A72): anillo de foco (3.82:1 sobre el lienzo) y punto del estado info.
- **Mango** (#FFB01F): ítem activo y acento del Administrador sobre pino, ícono del tercer acceso, estrellas de calificación. Nunca texto sobre blanco; en tinte se escribe con #7A4B00 sobre #FFF0C9.

### Neutral
- **Lienzo** (#FFF7E8): fondo de la app, mantequilla muy claro. Tinta encima 15.0:1.
- **Superficie** (#FFFFFF): tarjetas, listas, tablas, barra de pestañas, diálogos, campos.
- **Arena sutil** (#FFFAEF): hover de fila, campo deshabilitado, casillas, `<kbd>`.
- **Arena tonal** (#FBEFD8): botón tonal y secundario dentro de superficies, carril del control segmentado y del selector de llegada, ícono de vacuna, esqueleto.
- **Filete** (#F1E1C2): separadores entre filas y bordes de barras. **Borde de control** (#E3CDA4): botón secundario sobre el lienzo, resumen de filtros, `<kbd>`.
- **Borde fuerte** (#8A7656): borde que identifica un campo y estrellas vacías (4.18:1 sobre blanco).
- **Menta** (#E9F4EC): superficie fría para notas, encabezado de tabla y pie del acceso.
- **Tinta** (#12231E), **tinta secundaria** (#2D4640, 9.57:1 sobre blanco), **tinta tenue** (#4A605A, 6.21:1 sobre el lienzo; el texto más claro permitido).
- **Pizarra de ícono** (#6B8078): solo íconos, placeholders y texto de botón deshabilitado (3.46:1 sobre el lienzo, no apto para texto).

### Estados
- **Éxito** texto #1E7D4F sobre #E4F5E9 (4.52:1), punto #2FA36B.
- **Aviso** texto #7A4B00 sobre #FFF0C9 (5.79:1), punto #E09B1A.
- **Peligro** texto #B43325 sobre #FCEDE9 (5.39:1), punto #E0533F.
- **Info** texto #005A4C sobre #DCF3EC (6.23:1), punto #0E8A72. Es turquesa en los tres roles.
- **Neutro** texto #475A55 sobre #EEF1EC (6.27:1), punto #6B8078; el chip neutro va en blanco con contorno interior de filete.
- Estados de cita: Programada = info, Confirmada = éxito, Realizada = neutro, Cancelada = peligro, No atendida = aviso.
- Estados de vacuna: Vencida = peligro, Por vencer = aviso, Al día = éxito, Sin refuerzo = neutro.
- **Mascotas por especie** (avatar): perro bugambilia (#C01F5E sobre #FDE7EF), gato turquesa (#00705F sobre #DCF3EC), otras mango (#7A4B00 sobre #FFF0C9).
- **Aviso flotante**: fondo pino profundo, texto blanco, ícono menta #8FD6B4 (7.83:1).

### Named Rules
**La regla del color por rol.** Cada rol tiene un solo color de acción, asignado en `tokens.css` por `.pc-app[data-rol]`: bugambilia para el Cliente, turquesa para el Personal, pino para el Administrador. Los componentes leen `--pc-color-primary*` y nunca nombran el tono de un rol.

**La regla de la estructura pino.** Pino profundo es la estructura (barra superior, barra lateral, panel de acceso, aviso flotante); no se usa como fondo de tarjetas de contenido. Sobre él, texto blanco o #BFD8CF y acentos claros de la familia.

**La regla del par de estado.** Todo estado se pinta como tinte claro + texto oscuro del mismo tono (≥ 4.5:1), acompañado de un punto de 6 px o un ícono de 14 px; el tono saturado («dot») nunca lleva texto.

## Typography

**Títulos:** Bricolage Grotesque (`@fontsource/poppins` 500/600/700, autoalojada) para títulos, botones, el logotipo y los puntos del acceso. Redondeada y amable, le da a la marca su voz.
**Cuerpo:** Inter Variable (`@fontsource-variable/inter`, autoalojada, compatible con CSP `'self'`) con respaldo `Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`, rasgos `cv11` y `ss01`. Lleva texto, metadatos, chips, tablas y cifras.

### Hierarchy
- **Display** (Bricolage Grotesque 700, 30/36, −0.02em): precio del plan, lema del acceso (26–38 px fluido). La cifra del peso usa Display a 40 px (32 px en la versión compacta).
- **H1** (Bricolage Grotesque 600, 24/32, −0.01em): título de pantalla («Hola, Laura»), título del acceso, cifras del resumen del Administrador, comprobante.
- **H2** (Bricolage Grotesque 600, 20/28): título de diálogo, título de la tarjeta héroe, número del día en el selector, precios en línea.
- **Title** (Bricolage Grotesque 600, 17/24): título de sección, de tarjeta, de la visita y del paso; «va en camino»; día de la línea de tiempo.
- **Button** (Bricolage Grotesque 600, 15/20): etiquetas de botón.
- **Body** (Inter 400, 16/24): texto corrido y campos (16 px evita el zoom de iOS); en 600 para el título de fila y el nombre de vacuna.
- **Body-sm** (Inter 400, 14/20): metadatos, celdas de tabla, enlaces de sección, ítems de la barra lateral, opciones de llegada (600).
- **Label** (Inter 500, 13/18): ayudas y errores de campo, texto de accesos, fechas de vacuna, contexto de cifras.
- **Caption** (Inter 500, 12/16): chips (en 600), etiquetas de la barra de pestañas, encabezados de tabla, sufijos «a. m.», extremos del gráfico de peso.

### Named Rules
**La regla de la cifra tabular.** Toda hora, fecha, precio, peso, minuto o cantidad lleva `font-variant-numeric: tabular-nums`; la hora se compone como número + sufijo pequeño («9:30» + «a. m.») y no se parte.

**La regla de la frase normal.** Títulos, botones y etiquetas en sentence case. La única palabra en mayúsculas es el logotipo «PETCARE 360°» (Bricolage Grotesque 600, 15–17 px, +0.03em).

## Layout

Rejilla de 4 px (`space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 24 · `space-6` 32 · `space-7` 40 · `space-8` 48 · `space-10` 64). Dentro de un componente 8/12; entre bloques de una sección 12/16; entre secciones de pantalla 24 en móvil y 32 desde 1024 px.

- **Margen lateral (`--pc-gutter`)**: 16 px; 24 px desde 600 px; 32 px desde 1024 px.
- **Contenido**: ancho máximo 1120 px centrado; formularios a 40rem; columna lateral de detalle a 20rem.
- **Móvil**: una columna; barra superior pino de 56 px con la marca y salir; barra de pestañas blanca fija de 64 px; el contenido reserva su alto más 32 px abajo.
- **Escritorio (≥ 1024 px)**: rejilla `240px | 1fr`. La barra lateral pino ocupa todo el alto, con marca arriba y la persona (avatar en el acento del rol) y «Cerrar sesión» al fondo tras un filete pino elevado.
- **Detalle a dos columnas** (`.pc-detalle`, `.pc-inicio`, `.pc-mascota-cuerpo`): una columna en móvil; en escritorio principal fluida + lateral de 20rem fija al desplazar.
- **Salud**: Vacunas y Peso lado a lado desde 720 px (1.15fr | 1fr); Tratamientos debajo a todo el ancho.
- **Accesos rápidos**: tres mosaicos en fila en móvil; en el lateral de escritorio, filas compactas dentro de una sola tarjeta con filetes.
- **Acceso**: en móvil, franja pino con lema y huellas y un panel blanco que sube 24 px con esquinas superiores de 24 px; en escritorio, panel pino 5fr con lema, ilustración y tres puntos, y tarjeta blanca de 440 px sobre el lienzo 6fr.
- **Barra de acción** y **tarjeta de atención**: fijas sobre la barra de pestañas en móvil; en línea o en la columna lateral en escritorio.

## Elevation & Depth

Profundidad de dos niveles más un nivel de interfaz superpuesta, con sombras tintadas de cálido. Las superficies no llevan borde: la sombra doble las separa del lienzo.

**Shadow Vocabulary**
- **Tarjeta** (`0 1px 2px rgba(22,34,46,.05), 0 4px 16px rgba(60,40,25,.07)`): tarjetas, listas, tablas, accesos, visita, vacío, esqueleto, resumen, tarjeta de acceso en escritorio.
- **Elevada** (`0 2px 4px rgba(22,34,46,.06), 0 12px 32px rgba(60,40,25,.14)`): hover de tarjetas que navegan, diálogos, aviso flotante, enlace «Saltar al contenido».
- **Héroe** (`0 0 0 1px #F9CBDB` + tarjeta): la tarjeta de próxima visita del Cliente suma un contorno bugambilia de 1 px a la sombra.
- **Barra** (sin sombra: `border-top` 1 px filete): barra de pestañas y barra de acción en móvil.
- **Foco**: no es sombra; `outline` de 2 px turquesa #0E8A72 con 2 px de separación; sobre pino, #6FE0C6.

### Named Rules
**La regla de la sombra que se gana.** Solo lleva sombra lo que es una superficie (tarjeta, lista, tabla, diálogo); dentro de ella se separa con filetes de 1 px o con cajas arena o menta sin sombra, nunca con otra tarjeta sombreada anidada.

## Shapes

- **sm 8 px**: botones pequeños, enlaces con área de toque, pastilla de próxima cita de mascota, ícono de acceso compacto.
- **md 12 px**: botones, campos, alertas, notas, días y horas, opciones, control segmentado, selector de llegada, aviso «en camino», datos de tratamiento, ítems de la barra lateral, aviso flotante.
- **lg 16 px**: tarjetas, listas, tablas, visita, accesos, diálogos, tarjeta de acceso.
- **xl 24 px**: esquinas superiores del panel del acceso en móvil.
- **pill 999 px**: chips de estado, cápsula del ícono activo, etiqueta «Siguiente», pistas de barras y del avance «en camino», contador de filtros.
- **Círculo**: avatares (44 px; 32 sm; 64 lg), botón solo-ícono de 44 px, ícono «en camino» (40 px), ícono de vacuna (36 px), puntos del progreso (24 px), de la línea de tiempo (12 px) y del gráfico de peso.

Bordes: 1 px como norma; 2 px solo en el plan recomendado (borde de acción completo), en los puntos del progreso y en el borde inferior de `<kbd>`. Íconos: una sola familia, `lucide-react`, trazo 2, 14–24 px según contexto; el isotipo de la marca es un SVG propio.

## Components

### Buttons
Rectángulos de esquina 12 px, alto mínimo 44 px, Bricolage Grotesque 600 a 15 px, gap 8 px entre ícono y texto; presión `scale(.98)` en 120 ms.
- **Primario** (`.pc-btn--primary`; `--rol` es alias): color de acción del rol, texto blanco; hover en su tono profundo.
- **Secundario**: blanco con borde #E3CDA4 sobre el lienzo (hover arena sutil y borde fuerte); dentro de una superficie blanca pasa a relleno tonal #FBEFD8 sin borde (hover #F1E1C2).
- **Tonal**: relleno #FBEFD8 sin borde, para acciones secundarias dentro de tarjetas.
- **Ghost**: texto turquesa de enlace; hover con el tinte del rol y su tono profundo.
- **Peligro**: blanco, texto #B43325, borde rojo claro; hover con tinte rojo. Para «Cancelar visita» o «Dar de baja» antes de confirmar.
- **Destructivo**: relleno #B43325, texto blanco, hover #962A1E; solo dentro del diálogo de confirmación.
- **Deshabilitado**: arena tonal explícita con texto pizarra y filete, no solo opacidad. **Cargando**: conserva el color, `aria-busy`, giro de 18 px.
- **Pequeño** (`--sm`): 36 px, esquina 8 px, 14 px 600. **Bloque** (`--bloque`): ancho completo en móvil; en escritorio ancho automático con mínimo 12rem, salvo dentro de tarjetas, diálogos y acceso.
- **Solo ícono** (`.pc-icon-btn`): círculo de 44 px, transparente, hover arena tonal; sobre pino, ícono #BFD8CF y hover pino elevado. Siempre con `aria-label`.

### Inputs & Forms
- **Campo** (`.pc-campo__control`): blanco, borde 1 px #8A7656, esquina 12 px, alto 48 px, padding 12/14, 16 px. Hover: borde tinta tenue. Foco: contorno turquesa 2 px + borde turquesa. Error: borde rojo y contorno rojo al enfocar. Deshabilitado: arena sutil y tinta tenue.
- Etiqueta siempre visible arriba (14 px 600); «(opcional)» en 400 tenue; ayuda y error en 13 px debajo, el error con ícono de 16 px.
- **Campo numérico de peso** (Personal, registro de atención): «Peso (kg)», opcional, `type="number"` con `step="0.01"`, `inputMode="decimal"`, ayuda «Ej.: 12,5»; valida > 0, ≤ 200 y dos decimales, y al fallar devuelve el foco al campo con el error escrito.
- **Select** con chevron propio; **textarea** desde 112 px; **casilla** (`.pc-check`) en caja arena sutil con filete y casilla de 24 px en el color de acción.
- Formularios a 40rem; pares de campos a dos columnas desde 560 px.

### Chips
Cápsula de 24 px de alto, 12 px 600, padding 2/10/2/8, tabulares. Llevan un punto de 6 px en el tono del estado, o un ícono de 14 px en su lugar. Variantes: info, éxito, aviso, peligro y neutro (blanco con contorno interior de filete). Sobre un fondo teñido (parada «siguiente») el chip info pasa a blanco.

### Cards & Containers
- **Tarjeta** (`.pc-card` = `.pc-tarjeta`): blanca, esquina 16, sombra de tarjeta, padding 16 (20 desde 600 px), columna flex con gap 12; un botón final o `__pie` baja al fondo.
- **Lista con filetes** (`.pc-lista` > `.pc-fila`): una superficie con filas separadas por filete; fila de al menos 64 px, título 16/600, meta 14 tenue con íconos pizarra; hover arena sutil.
- **Columna de fecha** (`.pc-cita-fecha`): 3.5rem en tinte del rol, día de la semana en su tono profundo, número en Title 700 y mes en caption.
- **Datos** (`.pc-datos--filas`): etiqueta a la izquierda, valor a la derecha (500, tabular) entre filetes; se apilan bajo 400 px.
- **Nota** (`.pc-nota`): caja menta #E9F4EC, esquina 12, 14 px en tinta secundaria.
- **Avatar**: personas con iniciales pino sobre menta fuerte; mascotas con el tono de su especie.

### Accesos rápidos
Mosaicos blancos de esquina 16 con sombra de tarjeta, ícono de 20 px en un cuadro de 40 px y texto label 600. Cada mosaico toma un tono de la familia, en ciclo de cuatro: bugambilia sobre tinte bugambilia, turquesa sobre tinte turquesa, mango sobre pino, verde sobre tinte verde. Hover: sombra elevada; presión `scale(.98)`.

### Navigation
- **Barra superior (móvil)**: pino profundo de 56 px, isotipo bugambilia + «PETCARE 360°» en blanco, botón salir a la derecha.
- **Barra de pestañas (móvil)**: blanca con filete superior, hasta 5 destinos de 64 px; ícono de 24 px y etiqueta de 12 px en tinta tenue. Activa: texto en el tono profundo del rol 600 y cápsula de 56 × 30 px en el tinte del rol detrás del ícono, `aria-current="page"`.
- **Barra lateral (escritorio)**: pino, ítems de 44 px con ícono de 20 px en el acento claro del rol y texto 14/500 #BFD8CF; hover pino elevado; activo como píldora llena del color del rol (bugambilia o turquesa con texto blanco; mango con texto pino en el Administrador).
- **Encabezado de pantalla**: H1 + subtítulo 14 tenue; acciones a la derecha; «Volver» como enlace turquesa de 44 px.
- **Cabecera de sección**: título Title y, a la derecha, «Ver todas» como enlace turquesa 14/600 con área de 44 px.
- **Control segmentado** (`Pestanas`, patrón ARIA Tabs): carril arena tonal con contorno de filete, 3 px de relleno y esquina 12; pestaña elegida blanca con sombra mínima y texto en el tono profundo del rol.

### Selección (agendar)
- **Día**: 60 × 72 px, filete, número en H2 tabular; elegido lleno en el color de acción con texto blanco. Fila desplazable con *snap*.
- **Hora**: 44 px, 14/600 tabular, en rejilla de ≥ 5.75rem; elegida llena; ocupada tachada sobre arena.
- **Opción** (`.pc-opcion`): fila de 64 px con filete y esquina 12; elegida con borde de acción y tinte del rol.
- **Paso**: número en círculo de 24 px sobre tinte + título Title.

### Progreso y línea de tiempo
- **Progreso de la cita**: puntos de 24 px unidos por tramos de 2 px; hecho y actual llenos en el color de acción (el actual con anillo de 3 px del tinte fuerte); cancelado y alerta con su par de estado.
- **Línea de tiempo**: columna de fecha (día en Title, mes o «mes año» en caption), riel de 2 px y punto de 12 px con anillo del tono de estado. Los tratamientos usan el tono éxito.

### Salud de la mascota
- **Vacunas** (`.pc-vacunas`): tarjeta que abre con una frase de resumen en 14/600 coloreada por urgencia («1 vacuna vencida, 1 por vencer», «Vacunas al día»); filas con filete superior: ícono de jeringa en círculo arena de 36 px, nombre 16/600, fechas en label tenue («Aplicada el…», «Refuerzo:…») y el chip de estado a la derecha. Si la tarjeta mide menos de 26rem (consulta de contenedor), el chip baja bajo las fechas.
- **Peso** (`.pc-peso`): la cifra manda (Display a 40 px tabular + «kg» en Title secundario), el cambio en 600 («+0,4 kg desde el 14 jun»), y debajo una curva SVG: línea de 2 px en el color de acción, puntos huecos blancos con trazo de acción y el último lleno; extremos (primer y último registro) en caption tabular bajo la curva.
- **Tratamientos**: línea de tiempo; cada evento lleva título, descripción, servicio y profesional, y una caja arena sutil de esquina 12 con datos etiquetados (Medicamentos, Recomendaciones, Peso) a dos columnas desde 720 px.
- **Versión compacta** (atención del Personal): peso a 32 px en una columna de 12rem junto a vacunas, y la última atención en una línea con ícono.

### Feedback
- **Alerta**: caja con esquina 12 y par de estado, ícono a la izquierda; la de error recibe el foco al enviar.
- **Vacío**: superficie con ícono de 24 px en cuadro de 48 px en el tinte del rol, título 16/600 y una frase de 40ch; dentro de tarjeta pierde la sombra.
- **Cargando**: esqueleto con la forma de la lista, latido de opacidad (estático con movimiento reducido).
- **Diálogo**: `<dialog>` nativo, hasta 520 px, esquina 16, sombra elevada, velo tinta al 50 %, cuerpo con padding 24 y acciones a la derecha (a lo ancho bajo 560 px). En «Reprogramar cita», el resumen «Nuevo horario» y las dos acciones van en un pie fijo al borde inferior del diálogo (`.pc-reprogramar__pie`, filete superior) y lo enfocado no queda debajo.
- **Aviso flotante**: cápsula pino profundo con texto blanco 14/500 e ícono menta, centrado bajo la barra superior en móvil y tableta (nunca sobre una barra de acciones); en escritorio, abajo y centrado en el área de contenido.

### Signature: tarjeta de próxima visita (Cliente)
La pieza que abre el Inicio del Cliente: bloque lleno en mango #FFB01F con texto en tinta y dos huellas de un mango más claro en la esquina, padding 24 desde 600 px; sin visitas, el estado vacío usa el mismo bloque. Cabecera con el chip de estado, servicio en H2, el cuándo en 14/500 tabular, un filete de tinta al 20 % y debajo quién (avatar de iniciales + nombre + oficio) y dónde (ícono en tinta + dirección), cerrando con «Ver detalles». Toda la tarjeta es el enlace; al pasar sube a la sombra elevada. En escritorio la acción va a la derecha del título y quién/dónde se reparten en dos columnas.

### Signature: «va en camino» (Cliente)
Cuando el profesional avisa, la visita muestra un bloque vivo (`EstadoEnCamino`): caja de esquina 12 en el tinte del rol (blanca con sombra de tarjeta dentro de la tarjeta héroe), ícono de auto en un círculo de 40 px del color de acción con un pulso suave (anillo que crece a 1.45× y se desvanece, 2.4 s; desactivado con movimiento reducido), «Diana va en camino» en Title, «Llega hacia las 9:12 a. m.» en 14/500, «N min» en Title del tono profundo a la derecha, y debajo un `<progress>` nativo de 6 px en cápsula (pista tinte fuerte, avance en el color de acción) que se recalcula cada 30 s. El texto vive en `role="status"`; la barra lleva `aria-valuetext` («Faltan unos 8 minutos»). Pasada la hora estimada dice «Está por llegar».

### Signature: ruta del día (Personal)
Lista con filetes donde la hora manda: 22/28 700 tabular en una columna de 4.5rem. La parada siguiente se tiñe entera de turquesa claro y lleva la etiqueta «Siguiente» en cápsula llena; las cerradas pasan a tinta tenue. Las acciones de la visita se alinean bajo el título.

### Signature: «Voy en camino» (Personal)
En la parada siguiente, mientras no haya avisado, «Voy en camino» es el botón primario y «Atender» baja a secundario. Al pulsarlo aparece la pregunta «¿En cuánto llegas a la casa de Firulais?» con un control segmentado de radios nativos (10 · 15 · 20 · 30 · 45 min; carril arena de 3 px, opción elegida llena en turquesa con texto blanco, 44 px de alto, flechas del teclado) y los botones «Enviar aviso» y «Cancelar». Enviado, queda una caja blanca con contorno de filete: ícono de auto en el color de acción, «En camino, llegas hacia las **9:12 a. m.**» en `role="status"` y «Actualizar hora» secundario. El aviso flotante confirma «Avisamos que llegas hacia las…». En el detalle de la visita la misma elección se abre en un `Dialogo` «Voy en camino».

### Signature: barra de la visita (Personal)
Una sola acción, la que toca ahora: «Confirmar visita», «Marcar realizada» (desde la hora de inicio), «Voy en camino» (visita confirmada de hoy, sin aviso) o el registro de la atención. Sin acción, una línea de texto en su lugar («Podrás marcarla como realizada desde…» o «En camino, llegas hacia las…»). En una visita confirmada acompaña un botón cuadrado de 44 px «Más opciones» (tres puntos) que abre un `Dialogo` con las demás, cada una desactivada con su motivo si aún no se puede; de ahí a otra ventana se cierra primero ese diálogo y el foco vuelve a su botón. En móvil es barra fija sobre las pestañas de 96 px como mucho: sin título visible, sin texto de guía y sin repetir las condiciones médicas, que van arriba en la ficha. En la ficha de quien va a la casa, fecha y hora, dirección, «Cómo llegar» y «Llamar» van antes de la línea de avance.

### Signature: atajos de teclado (Administrador)
Las tablas del Administrador (Panel, Citas, Catálogo, Personal) se recorren sin ratón: j/↓ y k/↑ mueven la fila activa (tinte del rol, el mismo de la fila en edición; queda visible bajo el encabezado fijo), Enter u o la abren, / lleva al filtro o al buscador (abre «Filtrar» si está plegado), Esc sale del filtro o cierra la edición, g + p/c/a/e va a Panel, Citas, Catálogo o Personal, y ? abre la ayuda. Los atajos no actúan con modificadores, en campos editables ni con un diálogo abierto. La ayuda es un `Dialogo` «Atajos de teclado» con dos grupos («En las tablas», «Ir a»): filas con filete, la acción a la izquierda y las teclas a la derecha («o» entre alternativas). El botón ghost pequeño «Atajos de teclado» (ícono Keyboard, `aria-keyshortcuts`) solo se ve desde 1024 px.
- **Tecla** (`.pc-kbd`): `<kbd>` de 24 px de alto y mínimo 24 de ancho, Inter 600 12 px tabular en tinta secundaria, fondo arena sutil, borde #E3CDA4 de 1 px con 2 px abajo, esquina 6 px.

### Signature: acceso de marca
Pantallas de acceso y registro: panel pino profundo con el isotipo y «PETCARE 360°», el lema en Display Bricolage Grotesque blanco («El cuidado de tu mascota llega a tu puerta.»), una bajada en #BFD8CF y, en escritorio, la ilustración de la casa con huellas mango y arco bugambilia, y tres puntos con íconos en bugambilia, turquesa y mango claros sobre cuadros pino elevado. La tarjeta del formulario lleva el título en pino y cierra con un pie menta («¿Aún no tienes cuenta? Crea tu cuenta»). En móvil la franja pino lleva dos huellas decorativas y el panel blanco sube sobre ella con esquinas de 24 px; la variante compacta oculta lema y bajada.

### Atención por pasos y fórmula (turno 5, `atencion.css` y `formulas.css`)
- **Diálogo largo** (`Dialogo completo`): 44rem en escritorio; bajo 760 px ocupa toda la pantalla, sin animación de entrada.
- **Pasos** (`.pc-pasos-atencion`): fila de cápsulas de 44 px que en el celular se desplaza; desde 760 px la ventana mide hasta 48rem y las cápsulas pasan de línea en vez de dejar barra. La actual lleva borde de 2 px y negrita (no depende del color) y `aria-current="step"`. Se puede saltar a cualquiera y la fila se desplaza hasta el actual. Lo que se agrega (medicamento, etapa o examen) recibe el foco.
- **Pie fijo** (`.pc-atencion-pie`): «Atrás», «Siguiente» y la acción principal («Guardar tratamiento», «Revisar y emitir» o «Emitir fórmula»), siempre a la vista; si falta la firma o la tarjeta, «Guardar tratamiento» queda además como secundario; al dar error se va al paso y el campo recibe el foco.
- **Borrador:** se avisa con «Recuperamos tu borrador» y «Descartar borrador».
- **Fórmula en la visita:** región «Fórmula» con número, fecha, profesional, chip «Vigente» o «Anulada», «Descargar PDF» y «Anular» solo a quien puede.

## Motion

- **Rápida** 120 ms: hover, presión de botones (`scale(.98)`), tarjetas (`scale(.99)`), cambios de color, opciones de llegada.
- **Base** 200 ms: entrada de pantalla (opacidad + 4 px), diálogo (opacidad + 8 px + `scale(.98)`), aviso, panel de edición, flecha de filtros, avance de la barra «en camino».
- **Curva**: `cubic-bezier(.2, .8, .2, 1)` para todo, salvo el pulso «en camino» (`cubic-bezier(.16, 1, .3, 1)`, 2.4 s, infinito), el único movimiento continuo además del giro de carga y el latido del esqueleto.
- Solo se animan `opacity`, `transform`, `background-color`, `border-color`, `color`, `box-shadow` y el ancho del avance nativo.
- `prefers-reduced-motion: reduce`: duraciones a ~0, una sola iteración, sin desplazamiento suave; el pulso y el esqueleto quedan fijos.

## Accessibility

Objetivo WCAG 2.2 AA. Pares verificados:

| Par | Ratio |
|---|---|
| Tinta #12231E / lienzo #FFF7E8 | 15.0:1 |
| Tinta tenue #4A605A / lienzo · blanco | 6.21 · 6.68:1 |
| Tinta secundaria #2D4640 / blanco | 9.57:1 |
| Blanco / bugambilia de acción #C01F5E | 4.76:1 |
| Bugambilia profundo #9C164A / tinte bugambilia #FDE7EF | 5.21:1 |
| Blanco / turquesa de acción #00705F | 5.73:1 |
| Turquesa de acción / lienzo (enlaces) | 5.33:1 |
| Turquesa profundo #005A4C / tinte #DCF3EC (info) | 6.23:1 |
| Blanco / pino #0B3B32 | 11.53:1 |
| Pino / menta #E9F4EC · menta fuerte #CFE8D8 | 10.11 · 8.9:1 |
| Blanco · #BFD8CF / pino profundo #0B3B32 | 13.21 · 8.94:1 |
| Bugambilia claro #FF9DBD · turquesa claro #6FE0C6 / pino profundo | 6.49 · 6.77:1 |
| Mango #FFB01F / chrome del Administrador #072C25 (no texto pequeño) | 8.03:1 |
| Éxito #1E7D4F / #E4F5E9 | 4.52:1 |
| Aviso #7A4B00 / #FFF0C9 | 5.79:1 |
| Peligro #B43325 / #FCEDE9 | 5.39:1 |
| Neutro #475A55 / #EEF1EC | 6.27:1 |
| Menta #8FD6B4 / pino profundo (aviso) | 7.83:1 |
| Borde fuerte #8A7656 / blanco (no texto) | 4.18:1 |
| Foco #0E8A72 / lienzo (no texto) | 3.82:1 |
| Pizarra de ícono #6B8078 / blanco (no texto) | 3.71:1 |

Reglas observadas en el código:
- Foco visible en todo: `outline` 2 px #0E8A72 con 2 px de separación (−2 px dentro de filas y barras; #6FE0C6 sobre pino); nunca se quita sin reemplazo.
- Objetivos táctiles de 44 px en móvil (`--pc-touch-min`); en escritorio los controles compactos bajan a 36–40 px.
- HTML nativo primero (`button`, `a`, `dialog`, `details`, `fieldset`, `progress`, radios); ARIA Tabs en el control segmentado; `aria-current` en navegación; `aria-pressed` en día, hora y opción; `role="status"` en los avisos «en camino».
- Enlace «Saltar al contenido»; un H1 por pantalla.
- El color nunca va solo: chips con punto o ícono y texto; resumen de vacunas escrito; estrellas con radios accesibles; barras del panel con la cifra y el porcentaje escritos; avance con `aria-valuetext`.
- Sin estilos en línea (CSP `style-src 'self'`): longitudes de barras como `rect` SVG, avance como `<progress>`, decoraciones como `data:` URI en CSS.

## Role surfaces

### Cliente (bugambilia)
Teléfono, en casa. Densidad aireada. Inicio: saludo en H1, tarjeta héroe de próxima visita (con el bloque «va en camino» cuando aplica), tres accesos de colores (Programar cita, Mis mascotas, Planes), mascotas con su próxima cita en una pastilla de tinte bugambilia y la lista «Después» con columna de fecha. Ficha de mascota: encabezado con último peso y alergias y cuatro pestañas; «Resumen» abre con la próxima vacuna o control y las próximas visitas, luego lo que toma y las alergias (Peso y Ficha en la columna lateral en escritorio), y «Dar de baja», dentro de «Más opciones», es lo último de la pantalla, fuera de las columnas. Agendar en tres pasos numerados; un paso terminado queda en una fila (título, lo elegido y «Cambiar», con el foco en el paso siguiente). La tira de días marca «Festivo» antes de tocarlo y las horas van agrupadas en «Mañana» y «Tarde»; al cambiar de día las anteriores se ven atenuadas hasta que llegan las nuevas, sin saltos. Desde el segundo paso, una barra inferior lleva servicio, fecha, valor y continuar. En escritorio el resumen vive en la columna lateral fija y la barra solo aparece para confirmar, pegada al borde inferior para verse sin desplazarse. La reserva nunca propone un festivo como primer día. Planes en rejilla con el precio en Display y el recomendado con borde bugambilia completo.

### Personal (turquesa)
Teléfono en la calle, una mano. Densidad media. Agenda del día con selector de días y la ruta (hora grande, parada siguiente teñida de turquesa), con «Voy en camino» y la elección de llegada en la parada siguiente. En el detalle de atención, la salud compacta de la mascota y la barra de la visita (una acción y «Más opciones»), fija sobre las pestañas en móvil; el registro de atención incluye el peso en kg.

### Administrador (pino + mango)
Escritorio. Densidad alta. Estructura más profunda (#072C25) con ítem activo mango. Panel con una franja de resumen (cuatro cifras en H1 tabular separadas por filetes, 2 × 2 en móvil), tabla de visitas de hoy y barras de reparto (pista de 6 px, valor y porcentaje escritos). Citas con barra de filtros (plegable con `details` en móvil). Catálogo y Personal con tabla + panel lateral de edición de 24rem fijo, sin modales; la fila en edición y la fila activa del teclado se tiñen de menta. Atajos de teclado en todas las tablas.

## Do's and Don'ts

### Do:
- **Do** consumir solo tokens semánticos (`--pc-color-*`, `--pc-text-*`, `--pc-radius-*`, `--pc-shadow-*`, `--pc-space-*`) en componentes; los primitivos de marca viven en `tokens.css`.
- **Do** usar `--pc-color-primary` para la acción principal, la selección y lo «hecho»; el rol decide si es bugambilia #C01F5E, turquesa #00705F o pino #0B3B32.
- **Do** usar turquesa #00705F para enlaces y #0E8A72 para el foco, igual en los tres roles.
- **Do** enmarcar la app con la estructura pino profundo #0B3B32 y poner las superficies blancas (esquina 16, sombra de tarjeta) sobre el lienzo #FFF7E8, separando su contenido con filetes de 1 px #F1E1C2.
- **Do** pintar cada estado con su par tinte/texto y un punto o ícono, siguiendo el mapeo de estados de cita y de vacuna.
- **Do** escribir títulos, botones y la marca en Bricolage Grotesque y todo lo demás en Inter, con `tabular-nums` en horas, fechas, pesos y minutos («9:00 a. m.», «12,5 kg», «8 min»).
- **Do** dar a cada pantalla sus estados vacío, cargando y error con la forma del contenido real.
- **Do** escribir botones con verbo + objeto en sentence case («Programar cita», «Voy en camino», «Enviar aviso»).
- **Do** mostrar el atajo de teclado con `.pc-kbd` y registrarlo en el diálogo «Atajos de teclado».

### Don't:
- **Don't** nombrar el tono de un rol en un componente (bugambilia, turquesa u mango a mano); se lee el primario semántico que asigna `data-rol`.
- **Don't** usar el mango #FFB01F ni el bugambilia de marca #FFB01F como texto sobre blanco o lienzo; el mango vive sobre pino o como ícono.
- **Don't** usar texto más claro que #4A605A, ni #6B8078 para texto informativo.
- **Don't** usar degradados, barras de color a un lado de tarjetas o filas, ni anillos interiores para marcar «recomendado» o «siguiente»: se usa borde completo o tinte completo.
- **Don't** anidar tarjetas sombreadas dentro de tarjetas; dentro de una superficie se separa con filetes o cajas sin sombra.
- **Don't** poner texto sobre el tono «dot» de un estado.
- **Don't** escribir etiquetas en MAYÚSCULAS sostenidas ni añadir etiquetas pequeñas encima de los títulos; el único texto en mayúsculas es el logotipo.
- **Don't** usar emoji como ícono, ni otra familia que no sea lucide en trazo 2 (salvo el isotipo propio).
- **Don't** escribir estilos en línea: la CSP los bloquea.

## Responsive

| Ancho | Cambios |
|---|---|
| < 400 | Datos clave-valor se apilan; la caja «en camino» enviada apila texto y botón |
| < 560 | La meta de la fila no se parte (la última pieza se corta con elipsis); chip de estado bajo el título; acciones del diálogo a lo ancho |
| ≥ 560 | Pares de campos a dos columnas, opciones a dos, chip de estado a la derecha de la fila; botones de ruta y de llegada con ancho propio |
| ≥ 600 | Margen 24 px, tarjetas con padding 20, tarjeta héroe con padding 24 |
| < 720 | Tablas ocultan columnas secundarias y las resumen en segunda línea; editar queda solo-ícono |
| ≥ 720 | Vacunas y Peso lado a lado; datos de tratamiento a dos columnas; salud compacta a dos columnas |
| ≥ 900 | Resumen del panel en una fila de cuatro |
| ≥ 1024 | Barra lateral pino de 240 px, margen 32 px, detalle a dos columnas, barra de acción en línea, acceso a dos paneles, botón «Atajos de teclado» visible |

Se reducen columnas, no se reordenan filas (salvo el resumen del plan, que sube antes de las elecciones en móvil). Todo lo fijo abajo respeta `safe-area-inset-bottom`.

## Agent Prompt Guide

### Quick Color Reference
Estructura `#0B3B32` · Lienzo `#FFF7E8` · Superficie `#FFFFFF` · Filete `#F1E1C2` · Tinta `#12231E` · Secundaria `#2D4640` · Tenue `#4A605A` · Ícono `#6B8078` · Borde de campo `#8A7656` · Cliente `#C01F5E/#9C164A/#FDE7EF` · Personal `#00705F/#005A4C/#DCF3EC` · Administrador `#0B3B32/#0B3B32/#E9F4EC` + mango `#FFB01F` · Enlace `#00705F` · Foco `#0E8A72` · Éxito `#1E7D4F/#E4F5E9` · Aviso `#7A4B00/#FFF0C9` · Peligro `#B43325/#FCEDE9` · Info `#005A4C/#DCF3EC`.

### Example Component Prompts
- «Añade una fila de cita del Administrador dentro de `.pc-tabla`: enlace estirado `.pc-tabla__enlace`, hora tabular, `ChipEstado` en su columna, y conéctala a `useAtajosTabla` con `{...nav.fila(i)}` para que j/k y Enter funcionen.»
- «Muestra la vacuna con `.pc-vacuna`: ícono Syringe de 18 px en el círculo arena, nombre 16/600, fechas en `.pc-vacuna__meta` y `Chip` con el tono de `TONO_VACUNA`.»
- «Crea el vacío de Mascotas con `Vacio`: ícono PawPrint en el cuadro de tinte del rol, una frase y un botón primario "Registrar mascota".»

### Iteration Guide
1. Parte de las clases de `app.css` (índice al inicio del archivo), `cliente.css`, `personal.css`, `operacion.css` y `salud.css` antes de crear una nueva.
2. Lee valores de `tokens.css`; si falta uno, añádelo allí y aquí antes de usarlo. Si un color depende del rol, añádelo a los bloques `.pc-app[data-rol]`.
3. Revisa a 390 px y a 1280 px, en los tres roles, con teclado y con movimiento reducido.
4. Verifica el contraste de cualquier par nuevo y añádelo a la tabla.
5. Ante un vacío en este documento, pregunta; no inventes.

## Known Gaps
- Modo oscuro: no existe; el tema es claro único (`color-scheme: light`).
- Valores fuera de tokens en el código: bordes del botón peligro (#F0C4BC, hover #E39A8E), anillos de la línea de tiempo (#C8E8D5, #F8E2B0, #F5D0CA), esquina de pestaña y de opción de llegada (9 px), esquina de `<kbd>` (6 px), sombra de la pestaña elegida, tipografía de la hora de ruta (22/28 700) y de la cifra del peso (40 y 32 px), curva y duración del pulso «en camino», y el chevron del select con trazo #4B5563. Deben pasar a tokens antes de reutilizarse.
- La barra fija de atención del Personal conserva una sombra en tinta fría (`rgba(17,24,39,.06)`) de la paleta anterior.
- El bloque «en camino» dentro de la tarjeta héroe lleva sombra de tarjeta sobre una tarjeta sombreada, contra la regla de la sombra que se gana; no se replica.
- La cabecera de la tarjeta de próxima visita lleva una etiqueta pequeña («Próxima visita») junto al chip; no es un patrón del sistema y no se replica en otras tarjetas.
- `--pc-gold-50` y `--pc-amber-50` comparten valor (#FFF0C9), igual que `--pc-gold-text` y `--pc-amber-700` (#7A4B00): el tinte de la mascota «otra» se confunde con el estado aviso.
- Notificaciones push y mapa de rutas: fuera del alcance de esta versión; «en camino» es un estimado elegido por el profesional, no seguimiento GPS.
