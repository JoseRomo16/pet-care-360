# Soporte

**Para quién:** quien atiende consultas de clientes y profesionales. **Visibilidad:** `interna`. **Etapa que los escribe:** D3 (`docs/mesa-de-ayuda`).
**Estado:** sin artículos todavía. Reglas de escritura: [`../README.md`](../README.md). Términos: [`../glosario.md`](../glosario.md).

## Lo que tendrá
- **Catálogo de errores:** cada código de la API (todos los del contrato [`api-contract.md`](../../../apps/api/specs/api-contract.md)): qué ve la persona, por qué pasa y qué hacer. Se arma a partir del contrato; D5 comprobará que no falte ninguno.
- **20 casos frecuentes:** síntoma → causa probable → qué decirle a la persona → qué revisar → cuándo escalar. Ejemplos de temas: no llega el correo de activación, no hay horarios, el pago quedó pendiente, devolución que no aparece, cita «No atendida» que la persona discute, profesional avisó que no puede, una consulta de datos personales con plazo.
- **Escalamiento:** qué resuelve el primer nivel, qué pasa a la administración y qué pasa al propietario o al soporte técnico (carpeta [`../tecnico/`](../tecnico/README.md)); y qué **nunca** se resuelve por chat o correo (datos de otra persona, diagnóstico de una mascota, decisiones de dinero fuera de las reglas, asuntos legales).
- **Cómo responder:** tono, qué datos no pedir por escrito (contraseñas, números completos de tarjeta) y la regla de los correos automáticos ([`09-notificaciones.md`](../../../apps/api/specs/features/09-notificaciones.md#responder-a-los-correos-regla-%C3%BAnica)).

## Fuentes principales
`apps/api/specs/api-contract.md`, `apps/api/specs/features/`, `docs/qa/RONDA_A.md` (casos reales ya encontrados).
