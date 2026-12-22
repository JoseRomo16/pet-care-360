# 09 · Legal y consentimientos (Ley 1581 de 2012, Decreto 1377 de 2013)

Estado: implementado. Los textos legales son BORRADORES: requieren revisión de un abogado antes del lanzamiento.

## Modelo
Tabla `consentimiento` (migración 009): registro de eventos, solo se agregan filas. Campos: `id_usuario`, `tipo`
(`terminos` | `datos_personales` | `datos_mascota`), `version`, `aceptado` (TRUE otorga / FALSE retira), `origen`
(`registro`, `google`, `reaceptacion`, `mascota`, `perfil`, `previo`), `fecha`. Estado actual = fila más reciente por tipo.
No se guarda IP ni agente de usuario: la prueba es cuenta autenticada + tipo + versión + fecha.
Versiones vigentes: `src/modules/consentimientos/versiones.js` (debe coincidir con `VERSION_LEGAL` en el front).
La migración documenta a quienes ya tenían `autoriza_datos` con la versión `previa` (no vigente → deben aceptar en el próximo ingreso).

## Decisiones
- **Registro** (normal y Google): `acepta_terminos` y `autoriza_datos` son obligatorios y separados; se registran los dos tipos.
- **Datos de salud de la mascota**: se piden al registrar la **primera mascota**, no en el registro. Motivo: finalidad
  específica, informada en contexto (consentimiento más válido), no obliga a quien solo explora ni alarga el registro, y quien
  nunca registra una mascota no autoriza nada que no use. La API lo exige: `POST /mascotas` → 403 `CONSENTIMIENTO_REQUERIDO`.
- **Reaceptación**: si falta un obligatorio en su versión vigente, la web muestra una pantalla bloqueante simple (todos los roles).
  La API no bloquea el resto de endpoints por esto (solo `POST /mascotas`).
- Retirable desde el perfil: solo `datos_mascota` (bloquea mascotas nuevas; los datos ya guardados se suprimen por solicitud).
  Términos y autorización de datos solo se revocan cerrando la cuenta (canal de la política).

## API (requiere sesión)
- `GET /consentimientos` → `{ consentimientos: [{tipo, version_vigente, aceptado, version_aceptada, fecha, vigente}], pendientes: [] }`
- `POST /consentimientos` `{ tipos: [...], origen: 'reaceptacion'|'mascota'|'perfil' }` → 201 + estado
- `DELETE /consentimientos/:tipo` (solo `datos_mascota`; otro → 400) → estado
- `GET /perfil/mis-datos` incluye `consentimientos` (historial completo).
- `POST /auth/register` y `/auth/google/registro`: nuevo campo obligatorio `acepta_terminos`.

## Web
Rutas públicas `/privacidad` y `/terminos` (datos de la empresa en `src/legal/responsable.ts`, con marcadores «POR COMPLETAR»),
`EnlacesLegales` (pie de pantallas de acceso y Perfil), casillas en `components/Consentimientos.tsx`, gate `ExigirConsentimiento`
en `App.tsx`, «Mis autorizaciones» en Perfil.
