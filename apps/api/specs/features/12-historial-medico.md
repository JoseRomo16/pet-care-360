# 12 · Historial médico, parte 1: datos anteriores a PetCare

Vacunas, medicamentos, alergias y enfermedades que la mascota ya tenía. Migración `022_historial_datos_anteriores.sql`. Módulo `src/modules/salud`.
La fórmula, los documentos adjuntos y los avisos son entregas posteriores.

## Reglas
1. **Siempre se dice quién lo informó.** `origen` es `cliente` («Informado por ti») o `veterinario` («Registrado por…»). Lo aplicado en PetCare sale con origen `petcare`.
2. **Cada quien corrige lo suyo.** El cliente, lo que informó y mientras no esté verificado; el veterinario, solo lo que agregó él. La administración lee.
3. **Verificar** es solo para vacunas informadas por el cliente. Quedan el nombre del veterinario y la fecha, y desde entonces no se cambia ni se retira.
4. **Retirar no borra:** la fila se conserva (`retirada_en`) y sale en «Descargar mis datos».
5. **`version`:** corregir y verificar exigen la versión que la persona vio. Si cambió, 409 `REGISTRO_CAMBIO`: nadie verifica algo que no vio.
6. **La app no calcula dosis** ni dice que algo sea seguro: guarda el texto que escribió la persona.
7. `mascota.condiciones_medicas` (texto libre) se conserva y se sigue mostrando. No se copia ni se transforma.

## Quién ve qué (`salud/acceso.js`, única definición)
| Quién | Condición | Alcance |
|---|---|---|
| Cliente | Es su mascota | Completo |
| Administrador | Siempre | Completo, solo lectura |
| Médico veterinario | Cita suya `Confirmada`, `Realizada` o `No atendida`, hasta 30 días después de la visita | Completo |
| Otro cargo (estilista…) | La misma condición | Solo alergias y enfermedades |
| Los demás | — | 404 |

El mismo alcance rige `GET /mascotas/:id/historial`: antes bastaba cualquier cita, aunque estuviera cancelada y sin límite de tiempo.
La ficha de la **visita** muestra alergias y enfermedades también con la cita `Programada`, porque son de seguridad (`mascota.condiciones`; `null` = no corresponde mostrarlas, no «no tiene»).

## Fechas
- `fecha_precision`: `exacta`, `mes` (se guarda el día 1) o `desconocida` (sin fecha).
- No se aceptan aplicaciones futuras ni anteriores al nacimiento; con solo el mes, se compara el mes. El refuerzo va después de la aplicación y a 5 años como máximo.
- Un medicamento sin `hasta`, o con `hasta` de hoy en adelante, es «actual».

## Vacunas: una sola lista
`unirVacunas` junta lo aplicado en PetCare y lo informado. De cada vacuna cuenta la aplicación más reciente. El nombre se compara sin tildes, mayúsculas ni «Vacuna (contra la)»; no se adivinan sinónimos.
Con la misma fecha manda PetCare y, después, la verificada. Las que no tienen fecha van aparte (`vacunas_sin_fecha`) y **nunca** salen «Al día».
`vacunas-pendientes` usa el mismo cálculo.

## Límites
60 vacunas, 40 medicamentos y 30 condiciones vigentes por mascota; contando los retirados, cinco veces más. No se repite el mismo dato (409 `YA_REGISTRADO`). Las altas simultáneas se ordenan con un bloqueo de la mascota.

## Escenarios de aceptación
- El cliente registra una vacuna, el veterinario con cita confirmada la verifica y el cliente ya no la cambia.
- Verificar y corregir a la vez: entra una sola y la otra persona se entera.
- Otro cliente, un veterinario sin cita, con la cita cancelada, sin confirmar o de hace más de 30 días → 404.
- El estilista ve las alergias y nada más; no escribe.
- Sin la autorización de datos de la mascota no se agrega ni se corrige, pero sí se retira.
- Una mascota dada de baja no recibe datos nuevos.

## Por confirmar
- **Veterinario:** si una vacuna sin fecha debería poder verificarse, y si los 30 días de acceso bastan.
- **Abogado:** si la autorización vigente de datos de la mascota cubre los medicamentos y las enfermedades que escribe el propietario.
