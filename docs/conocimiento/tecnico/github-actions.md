---
id: tecnico-github-actions
titulo: ¿Qué corre en GitHub Actions y cómo lo reactivo si se apaga?
audiencia: [tecnico]
visibilidad: interna
temas: [GitHub Actions, CI, recordatorios, keep-alive, 60 días, workflows desactivados]
errores: []
fuentes:
  - .github/workflows/ci.yml
  - .github/workflows/recordatorios.yml
  - .github/workflows/supabase-keepalive.yml
revisado: 2026-12-30
---

## ¿Qué workflows hay?
| Workflow | Cuándo | Secretos | Si no corre |
|---|---|---|---|
| Recordatorios (`recordatorios.yml`) | Cada 30 min, 7:00 a. m. a 9:00 p. m. de Bogotá | `API_URL`, `CRON_SECRET` | No salen recordatorios de citas ni de salud, no corre la [conciliación de devoluciones](./conciliacion-devoluciones.md) ni el mantenimiento de «Necesito ayuda» |
| Supabase keep-alive (`supabase-keepalive.yml`) | Cada 3 días | `SUPABASE_KEEPALIVE_URL`, `SUPABASE_CA_CERT` | Supabase puede pausar el proyecto |
| CI (`ci.yml`) | En cada PR y cambio a `main`, y los lunes | Ninguno de producción | El CI semanal no detecta pruebas que caducan; los PR siguen probándose |

`API_URL` termina en `/api/v1`. `CRON_SECRET` es el mismo de la API.

El registro de Recordatorios muestra solo cifras, nunca la respuesta de la API: el repositorio y sus registros son públicos. Cuándo sale en rojo: [fallas](./fallas.md).

## ¿Qué límites tiene?
En un repositorio público, los ejecutores estándar son gratuitos ([facturación](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Las ejecuciones programadas pueden retrasarse o perderse con carga alta y solo corren en la rama por defecto ([eventos](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)). Consultado el 30-12-2026.

## ¿Qué pasa a los 60 días sin actividad?
En un repositorio público, GitHub **desactiva los workflows programados** cuando pasan 60 días sin actividad en el repositorio ([documentación](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows), 30-12-2026). Aquí se detendrían los recordatorios, la conciliación, el keep-alive de Supabase y el CI semanal. No des por hecho que las propias ejecuciones programadas cuenten como actividad.

## ¿Cómo lo detecto?
1. En la pestaña **Actions**, cada workflow desactivado muestra un aviso y el botón **Enable workflow**.
2. Con la CLI: `gh workflow list --all` muestra el estado de cada uno.
3. La fecha de la última ejecución: más de un día sin Recordatorios, o más de 4 días sin keep-alive, es una falla.

Si el repositorio va a estar quieto, anota en el calendario revisarlo **antes de los 60 días** (por ejemplo, cada 45).

## ¿Cómo lo reactivo?
1. **Actions**, elige el workflow en la columna izquierda y pulsa **Enable workflow**. Repite con cada uno.
2. O por CLI:
   ```bash
   gh workflow enable recordatorios.yml
   gh workflow enable supabase-keepalive.yml
   gh workflow enable ci.yml
   ```
3. Lanza a mano Recordatorios y keep-alive (**Run workflow**) y comprueba que salen en verde.
4. Comprueba que Supabase no esté pausado ([`supabase.md`](./supabase.md)).

**Avisar:** al propietario; a la administración si hubo visitas sin recordatorio.

## ¿Qué hago si falla el CI?
Abre la ejecución y mira qué trabajo falló (`api`, `web` o `e2e`). Un PR no se integra con el CI en rojo. Si falla el de los lunes sin cambios, suele ser algo que depende de la fecha o de un servicio externo.
