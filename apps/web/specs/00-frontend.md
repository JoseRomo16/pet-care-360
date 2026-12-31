# Spec — App web PETCARE 360° (PWA, tres roles)

Fuente del *qué*: `Manual_Usuario_PetCare360.pdf` (pantallas 00–24) y los casos de uso
CU-01…CU-07 del documento maestro. Fuente visual: `DESIGN.md` (tokens obligatorios).
Contrato de datos: `apps/api/specs/api-contract.md`.

## Principios

- Una sola PWA instalable; el inicio de sesión decide la experiencia por rol.
- Móvil primero (375 px), escritorio a partir de 1024 px. Navegación ≤ 3 niveles (RNF-02).
- WCAG 2.2 AA: foco visible, objetivos ≥ 44 px, el color nunca es el único indicador,
  `prefers-reduced-motion` respetado.
- Cada pantalla define sus estados **cargando / vacío / error** (manual, pantalla 16).
- Textos en segunda persona, verbos claros; los botones dicen lo que hacen y la
  confirmación repite el mismo verbo («Confirmar cita» → «Cita confirmada»).

## Sesión

- `POST /auth/login` devuelve `{ usuario, token }`. El token se guarda en
  `localStorage` (la PWA debe sobrevivir al cierre de la app); la CSP `script-src 'self'`
  mitiga XSS. Al expirar el token (`exp` del JWT) o ante un 401, se cierra la sesión y
  se vuelve a «Acceso».
- Rutas protegidas por rol; un rol que entra a una ruta ajena es redirigido a su inicio.

## Pantallas por rol

| Ruta | Rol | Manual | API |
|---|---|---|---|
| `/acceso` | todos | 04 Acceso | `POST /auth/login` |
| `/registro` | Cliente | 04 Registro | `POST /auth/register` (consentimiento Ley 1581 y «Declaro ser mayor de 18 años» obligatorios; documentos CC, CE, PAS) |
| `/registro/google` | Cliente | 04 Registro | `POST /auth/google/registro` (paso «Completa tus datos») |
| `/activar?token=` | Cliente | 04 Registro | `POST /auth/activar` (con clic explícito) |
| `/recuperar`, `/restablecer` | todos | 05 | `POST /auth/forgot-password`, `/reset-password` |
| `/cliente` | Cliente | 06 Inicio | `GET /citas`, `GET /mascotas`, `GET /mascotas/vacunas-pendientes` (tarjeta «Vacuna vencida»; QA P2‑8) |
| `/cliente/mascotas`, `/nueva`, `/:id`, `/:id/editar` | Cliente | 07, 11 | `/mascotas`, `GET /citas?id_mascota` |
| `/cliente/planes`, `/:id` | Cliente | 08, 09 | `GET /planes`, `POST /pagos/checkout`, `GET /pagos` |
| `/cliente/pagos/:referencia` | Cliente | Resultado | `GET /pagos/:ref` (sondeo mientras Pendiente) |
| `/cliente/citas`, `/:id` | Cliente | 11, 12 | `GET /citas`, `GET /citas/:id`, calificar, cancelar |
| `/cliente/agendar` | Cliente | 10, 15 | `GET /servicios`, `GET /planes`, `GET /suscripciones`, `GET /citas/disponibilidad`, `POST /citas` (con plan) o `POST /pagos/checkout-cita` (pago individual) |
| `/{rol}/perfil` | todos | 13 | `GET/PATCH /auth/me`, `/perfil/*` (foto, contraseña, preferencias, datos) |

> Contraseñas: `Campo type="password"` incluye el botón «Mostrar/Ocultar contraseña» (`aria-pressed`, 44 px) y, con `requisitos`, la lista en vivo (`aria-live="polite"`, icono + «cumplido/pendiente»); reglas espejo de la API en `lib/contrasena.ts`. Un 401 `SESION_REVOCADA` cierra la sesión y `Acceso` muestra un aviso neutro. `/activar?modo=crear` es la activación de un profesional invitado (elige su contraseña).
| `/personal` | Personal | 17 Agenda | `GET /citas?fecha` |
| `/personal/citas/:id` | Personal | 17–18 | `GET /citas/:id`, `PATCH estado`, `POST tratamiento` |
| `/personal/historial` | Personal | — | `GET /citas/historial?page` (QA P3‑9: visitas atendidas, promedio y comentarios; sin datos del cliente) |
| `/admin` | Admin | Panel | `GET /citas`, `/planes`, `/personal` |
| `/admin/citas` | Admin | — | `GET /citas` con filtros |
| `/admin/clientes` | Admin | — | `GET /clientes`; tabla desde 1024 px, tarjetas por debajo. Búsqueda, filtros y página en la URL |
| `/admin/clientes/:id` | Admin | — | `GET /clientes/:id`; solo lectura, sin datos clínicos (spec 13 de la API) |
| `/admin/finanzas` | Admin | — | `GET /finanzas/resumen`, `/finanzas/movimientos`, `/finanzas/movimientos.csv`, `/finanzas/planes`, `/finanzas/profesionales[/:id]`, `/finanzas/liquidaciones` (`POST` registra un pago). Pestañas Resumen · Movimientos · Planes vendidos · Profesionales (tabla comparativa y, con `prof` en la URL, el detalle de uno con «Registrar pago» e historial; alertas de profesionales sin porcentaje y de visitas sin cobro; «Sin definir» cuando no hay porcentaje, nunca $0); la pestaña, el periodo (`periodo`, `desde`, `hasta`) y los filtros viven en la URL |
| `/admin/devoluciones` | Admin | — | `GET /devoluciones`, `/devoluciones/resumen`, `PATCH /devoluciones/:id/devuelta`, `POST /devoluciones/:id/reintentar` |
| `/admin/catalogo` | Admin | 19 | `/planes`, `/servicios` (`?todos=true`) |
| `/admin/personal` | Admin | 20 | `/personal` |

### Reglas de interacción relevantes

- **Agendar (CU-02):** mascota → servicio → día (próximos 14 días) → hora libre → dirección
  (precargada con la del perfil) → «Confirmar cita». El profesional lo asigna el sistema y
  se muestra antes de confirmar. Horarios ocupados se ven tachados y no son seleccionables.
- **Contratar plan (CU-01):** plan → mascota → medio de pago → «Pagar» → pasarela
  (Wompi: redirección a su checkout; simulada en desarrollo: botones aprobar/rechazar) → `/cliente/pagos/:ref`:
  Pendiente (sondeo cada 4 s, aviso PSE), Aprobado (comprobante), Rechazado/vencido (reintentar). La web
  nunca da por aprobado un pago por el retorno: lo confirma la API. Historial de pagos en Planes.
- **Reprogramar:** botón «Reprogramar» junto a «Cancelar» en el detalle de cita (cliente y admin) solo si está
  Programada/Confirmada. Abre un diálogo con el mismo selector de día y hora de Agendar (`SelectorHorario`,
  compartido), muestra el cambio y exige «Confirmar nuevo horario». Invalida citas y disponibilidad; los errores de la
  API (horario ocupado, menos de 2 h, etc.) se muestran en el diálogo. Una Confirmada vuelve a Programada.
- **Cancelar (CU-06):** solo Programada/Confirmada, con confirmación explícita.
- **Calificar (CU-07):** solo Realizada y una vez; 1–5 estrellas accesibles por teclado.
- **Atención (Personal, CU-03):** Confirmar → «Marcar como realizada» → formulario de
  tratamiento. Se ofrece «No atendida» para ausencias. Muestra teléfono del propietario.
- **Catálogo (Admin):** pestañas Planes/Servicios, crear, editar y activar/desactivar.
- **Personal (Admin):** buscar, crear (con cuenta opcional), cambiar estado.

## Fuera de este incremento

Notificaciones push (pantalla 14), asignación de rutas (pantalla 21, RF-10 baja
prioridad) y pasarela de pago real: no tienen backend todavía.

## Acceso con Google y activación

- `VITE_GOOGLE_CLIENT_ID`: sin él no se muestra «Continuar con Google» ni se carga el script
  de Google. La CSP de `vercel.json` permite solo `https://accounts.google.com/gsi/`.
- Tras registrarse se muestra «Revisa tu correo» (reenviar enlace; fuera de producción,
  enlace de prueba). Login sin activar ofrece reenviar.
- Estilos en `styles/acceso.css`.


## Legal y consentimientos
Ver `apps/api/specs/features/09-legal-consentimientos.md`. Rutas públicas `/privacidad` y `/terminos`; casillas separadas y sin
marcar en el registro (términos + datos) y en la primera mascota (datos de salud); pantalla bloqueante de reaceptación por rol;
«Mis autorizaciones» en el perfil. Estilos en `styles/legal.css` (solo variables de tokens). Los datos de la empresa se
completan únicamente en `src/legal/responsable.ts`.

## Salud y pulido (QA PR D)
- **Vacuna vencida (P2‑8)**: `Inicio` muestra una `Alerta` por mascota con la vacuna y la fecha; «Agendar vacunación» va a `/cliente/agendar?mascota=ID&servicio=ID` (el servicio es el primero activo y atendible cuyo nombre contiene «vacun»; Agendar lo preselecciona).
- **Vacuna de una lista (P2‑9)**: en `FormTratamiento`, si el servicio es de vacunación, `CampoVacuna` reemplaza el texto libre: las vacunas ya aplicadas a la mascota (del historial) y las comunes por especie (`lib/vacunas.ts`), más «Otra». Se guarda en `tipo_tratamiento`.
- **Activación (P3‑1)**: `Activacion` inicia sesión con el `correo` que devuelve la API y la contraseña escrita; si falla, deja el aviso de siempre.
- **Agendar (P3‑4)**: precio fijo y «Incluido en tu plan · te quedan N usos» por servicio (`planParaServicio`).
- **Profesional**: ítem «Historial» en el menú; página `personal/Historial.tsx` con resumen, lista y paginación.

## Plan o pago individual (Agendar y Planes)
- **Agendar, paso «Pago y confirmación»:** con mascota+servicio+día elegidos se muestra `<fieldset>` de radios: «Usar mi plan {nombre} — te quedan N de M {servicio}, vence {fecha}»
  (seleccionado por defecto, solo si el plan está Vigente, incluye el servicio, tiene usos y la fecha cae en su vigencia) y siempre «Pagar solo esta atención — {precio}».
  Si hay plan pero no sirve se explica en texto (venció el …, ya usaste las N …, no incluye …, vence el … elige un día anterior) con enlace a Planes; sin plan, invitación con el
  plan más barato que incluye el servicio y lo que cuesta cada uso (`equivale_a`). Plan → `POST /citas` con `id_suscripcion`; pago → `POST /pagos/checkout-cita` → Wompi o
  `/cliente/pagos/:ref` (sondeo cada 4 s, nota PSE, botones simulados en desarrollo, «Ver mi cita»).
- **Planes:** cada tarjeta muestra «Ahorras $X (Y %) frente a pagar cada servicio por separado» y, por servicio, «Cada uso equivale a …» (datos de la API). «Tus planes»: chip
  Vigente/Agotado/Vencido, usos por servicio, vencimiento; Agotado/Vencido ofrece «Comprar {plan} otra vez», «Elegir otro plan» y «Pagar una atención por separado».
- **Detalle de cita (cliente):** «Cubierta por tu plan» / «Pago de la atención», estado de la devolución; el diálogo de cancelar anuncia qué pasa (uso devuelto, o «Te devolveremos …» /
  «Procesaremos tu devolución …»). **Admin → Devoluciones:** cola con «Reintentar anulación» y «Marcar como devuelta» (nota obligatoria); el Panel muestra las pendientes.

## Visita segura (QA PR A)
- **Atención (Personal)**: alerta de salud (`AlertaSalud`) arriba de los botones del aside (barra fija en móvil) y dentro del formulario de tratamiento; `FichaCita` la muestra a quien ve al cliente. «Marcar realizada» y «No atendida» se habilitan con `realizable_desde` / `no_atendida_desde` de la API (`useAhora`, sin calcular la regla); «No atendida» pide llamar al cliente y una nota obligatoria.
- **Agenda (Personal)**: tira de 14 días (+ayer) con marca de visitas, listas «Por confirmar» y «Próximas».
- **Agendar**: la alerta de error vive fuera del paso 3; los errores del plan solo invalidan `suscripciones`; «Indicaciones» tiene contador (255) y muestra el error en el campo sin perder lo escrito. Avisos de límite de cancelación y de «alguien debe recibir al profesional» desde `GET /citas/politicas`.
- **Cliente (detalle de cita)**: usa `cancelable_hasta`/`reprogramable_hasta`; con la ventana cerrada reemplaza los botones por «Puedes cancelar o reprogramar hasta …» y una vía de ayuda. El plazo muestra solo la hora si vence hoy (en Colombia); si no, «mañana, …» o «el sábado 2 de enero, …», sea cual sea el día de la cita. **Administrador**: cancela con motivo obligatorio, registra «Profesional no asistió», corrige/autoriza excepción con razón y amplía la vigencia del plan.
- **Términos** (nueva versión `2026-12-27`, fecha propia por documento): inasistencia y cancelación según el informe 6.2/6.3; **pendiente de revisión legal**.

## Ayuda (`/ayuda`, pública)
Explica cómo cancelar/reprogramar (hasta 2 h antes), qué pasa si nadie abre (15 min de espera, sin devolución) y cómo se devuelve el dinero. El bloque de contacto lee `landing/contacto.ts` y muestra solo los canales configurados; sin ninguno dice «Responde al correo de tu cita» (no se inventan datos). Enlaces: menú de cuenta, pie legal, detalle de cita y de pago del cliente, y los Términos.
