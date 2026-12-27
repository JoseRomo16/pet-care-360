# Sistema de interfaz de la app interna

Áreas cubiertas: Cliente, Personal, Administrador, acceso y perfil (la portada tiene su propio sistema en
`PORTADA_EDITORIAL.md`). Los tokens viven en `apps/web/src/styles/tokens.css`; esta guía solo fija **qué
componente usar para cada necesidad** para que las pantallas se sientan de una pieza.

## Dónde está cada cosa

| Archivo | Contenido |
|---|---|
| `src/components/ui.tsx` | Base: `Boton`, `Campo`/`Selector`/`AreaTexto`, `Alerta`, `Chip`/`ChipEstado`, `Avatar`, `Datos`, `LineaTiempo`, `Encabezado`, `Seccion`, `Cargando`, `Vacio`, `ErrorCarga`, `Consulta`, `Pestanas`, `Dialogo`, `AvisoProvider` |
| `src/components/kit.tsx` | Añadidos de esta revisión: `Confirmar`, `Tabla` + `CeldaFila` |
| `src/components/tooltip.tsx` | `Tooltip` y `BotonIcono` (botón de ícono con pista) |
| `src/components/MenuCuenta.tsx` | Menú de cuenta de la barra superior móvil (patrón «menu button») |
| `src/styles/kit.css` | Estilos de lo anterior (solo tokens; modo oscuro incluido) |

## Qué usar

| Necesidad | Componente |
|---|---|
| Acción | `Boton` (`primary`, `secondary`, `ghost`, `peligro`, `destructive`; `cargando` bloquea y anuncia) |
| Acción solo con ícono | `BotonIcono` (nombre accesible obligatorio + tooltip) |
| Pregunta antes de algo irreversible | `Confirmar` (nunca `window.confirm`) |
| Confirmar que algo salió bien/mal | `useAviso()` → `avisar('Cita cancelada')`, `avisar('No se pudo…', 'error')` |
| Datos tabulares | `Tabla` + `CeldaFila` (la primera celda es `th scope="row"`) |
| Cargando | `Consulta … esqueleto="lista, tarjetas, tabla o detalle"`: el esqueleto imita la forma final |
| Vacío / error | `Vacio` (con acción) / `ErrorCarga` (con «Reintentar» solo si el fallo es transitorio) |
| Secciones de una pantalla | `Encabezado` (título, descripción, acciones, volver) + `Seccion` |
| Cuenta, apariencia y salir (móvil) | `MenuCuenta` |

## Decisiones

- **Sin dependencias nuevas.** Tooltip y menú de cuenta están escritos a mano (≈60 y ≈90 líneas, patrones WAI-ARIA).
  Se probó Base UI (`@base-ui/react`, **MIT**, ya presente por la portada) para ambos y se descartó: sus chunks de
  menú/tooltip + floating-ui sumaban ~35 kB gzip y, al compartir módulos con el diálogo de la portada, engordaban
  también ese diálogo y subían Base UI al chunk de arranque. Como el menú siempre cuelga de la esquina de la barra
  y la pista solo necesita ir bajo su botón, no hacía falta motor de posicionamiento. Base UI queda solo en la portada.
- `Dialogo` sigue siendo el `<dialog>` nativo (foco atrapado y Escape gratis, sin JS extra).
- **Avisos**: máximo 3 apilados; se cierran solos (errores a los 8 s), se pausan con puntero o foco y tienen botón
  «Cerrar aviso». La región es `aria-live="polite"` y los errores usan `role="alert"`.
- **Barra inferior de administración**: 5 destinos en móvil. «Perfil» pasa al menú de cuenta (con 6 las etiquetas no
  caben a 390 px); en escritorio sigue en la barra lateral.
- **Tablas**: ya no hay tablas con `thead` copiado a mano; las cuatro de administración pasan por `Tabla`. La tabla
  oculta de pesos de Salud (solo lectores de pantalla) se mantiene.

## Accesibilidad que se conserva

`:focus-visible` global, contraste AA en claro y oscuro, objetivos táctiles de 44 px con puntero grueso,
`prefers-reduced-motion` (esqueletos y avisos sin animación), teclado completo (j/k en tablas, flechas en menús y
pestañas, Escape en diálogos, menú y tooltip).
