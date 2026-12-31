# Feature 13 — «Clientes» (administración)

Hasta ahora solo se llegaba a un cliente desde una de sus citas. Esta sección deja **buscar a una persona y ver en un solo lugar lo que hace falta
para atender un reclamo**: contacto, mascotas, citas, pagos, devoluciones, planes y solicitudes de ayuda. Sin migración ni dependencias nuevas.

## Alcance
- **Solo Administrador** (`requireRole('Administrador')`): Cliente y Personal reciben 403; sin sesión, 401.
- **Solo lectura.** No se suspende, edita ni borra a nadie desde aquí. Los atajos llevan a pantallas que ya existían.
- Solo cuentas con rol `Cliente`. El id de un administrador, de un profesional o uno que no existe responde **404** (no se distingue el caso).

## Lista — `GET /clientes`
| Parámetro | Valores | Por defecto |
|---|---|---|
| `q` | hasta 80 caracteres | — |
| `cuenta` | `activa` · `por_activar` (correo sin verificar) · `inactiva` | todas |
| `plan` | `vigente` | con o sin plan |
| `page`, `limit` | `limit` de 1 a 100 | 1 y 20 |

- `q` busca en nombre completo, correo, documento, celular y **nombre de mascota** (de cualquier estado). No distingue mayúsculas; en nombres tampoco tildes
  («gomez» encuentra a «Gómez»). Un documento o celular se puede escribir con puntos, espacios, guiones o `+57`.
- `%`, `_` y `\` se buscan tal cual: se escapan, no son comodines. El texto viaja siempre como parámetro.
- «Plan vigente» es la regla de «Mis planes» (`estado_efectivo = 'Vigente'`: a tiempo, con usos y pagado en el modo activo). Usa los fragmentos de
  `suscripciones/uso.js`; no hay una segunda definición.
- Orden: alfabético y, a igual nombre, por id (la paginación no repite ni pierde filas).
- El **documento sale enmascarado** (`••••1234`; nunca más de la mitad). Completo, solo en la ficha.

## Ficha — `GET /clientes/:id`
- **Persona:** nombres, documento, correo, celular, dirección, ciudad, fecha de registro, `cuenta` y `correo_verificado`.
- **Mascotas:** solo nombre, especie, raza, edad (`edad_meses`; `null` sin fecha de nacimiento o si es futura) y estado.
- **Planes:** los mismos que ve la persona (`listarDeUsuario`), con vigencia y usos por servicio.
- **Citas:** `proximas` (de hoy en adelante y sin cerrar, incluidas las «Pendiente de pago») y `ultimas` (todo lo demás). 10 de cada una y su total.
- **Pagos** (20 más recientes) y **devoluciones** (20, las pendientes primero), **solo del modo de pago activo** (`pago.es_prueba`), como en Finanzas;
  `modo_prueba` dice cuál es. `vencido`: un pago sin terminar cuyo plazo ya pasó.
- **Ayuda:** las 10 primeras solicitudes, en el orden que ve la persona, con sus plazos y **sin** el texto de la conversación.
- Número fijo de consultas, sin importar cuántas mascotas, planes o citas tenga la persona.

## Privacidad y seguridad
- **Nada clínico:** ni tratamientos, diagnósticos, medicamentos, peso ni condiciones médicas. Tampoco las indicaciones de las citas.
- Nunca salen contraseña, tokens, versión de sesión, identificador de Google, pasarela ni id de transacción. Las columnas se nombran una a una.
- Abrir una ficha registra `security.ficha_cliente_abierta` con `{ id_admin, id_cliente }`: solo identificadores. Un 404 no lo registra.
- Las respuestas llevan `Cache-Control: no-store`. Los logs de la API no guardan la búsqueda (`rutaParaLog` quita la query).

## Pantallas
- `/admin/clientes`: tabla desde 1024 px y tarjetas por debajo. Busca 350 ms después de dejar de escribir. Búsqueda, filtros y página quedan en la URL.
- `/admin/clientes/:id`: primero «Por resolver con esta persona» (ayuda sin responder y devoluciones pendientes), luego contacto, mascotas, citas, pagos,
  devoluciones, planes y ayuda. «Volver a clientes» conserva la búsqueda.
- **Atajos:** «Agendar» abre «Nueva cita» con la mascota ya elegida (viaja en el estado de navegación, no en la URL); cada cita, devolución
  (`/admin/devoluciones?id=`) y solicitud se abre desde su renglón. El nombre del cliente enlaza a su ficha en la cita, la devolución y la solicitud.
- **Celular:** la barra inferior sigue con 5 destinos. A Clientes, Devoluciones y Solicitudes de ayuda se llega desde el **menú de cuenta** (visible en
  todas las pantallas); a Clientes, además, con un botón en el Panel.

## Escenarios de aceptación
- Buscar «100%_x» encuentra a quien tiene ese texto y no a «100abx».
- Un plan vencido, agotado o pagado en el otro modo no cuenta como vigente.
- Al cambiar de modo, pagos, devoluciones y planes del otro modo desaparecen; las citas no.
- La ficha de una persona nunca trae datos de otra. Una cuenta inactiva o sin activar también se puede consultar.

Pruebas: `apps/api/tests/clientes_admin.test.js` y `apps/web/e2e/clientes-admin.spec.ts`.
