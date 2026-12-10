# Skills de diseño para Claude Code — PETCARE 360°

Skills de apoyo al diseño UI/UX del proyecto. Se auditaron tres skills de terceros
(seguridad, licencia, instalación) antes de integrarlas. Resumen de la decisión:

| Skill | Decisión | Motivo |
|-------|----------|--------|
| **ui-ux-pro-max** | ✅ Vendorizada aquí (`./ui-ux-pro-max/`) | MIT, ~3.5 MB, Python + datos locales, **sin hooks, sin red, sin telemetría** |
| **taste-skill** | ↗️ Instalar por método oficial | 40 MB de assets + hook `Stop` que auto-ejecuta Node en cada parada |
| **impeccable** | ↗️ Instalar por método oficial | Motor Rust descargado, **telemetría activada por defecto**, hook en cada escritura |

> Las dos que no se vendorizaron traen runtime pesado o comportamiento automático; es más
> seguro y mantenible instalarlas explícitamente por máquina (actualizables) que
> comprometer binarios/hooks en el repositorio.

## 1. ui-ux-pro-max (incluida en el repo)

Inteligencia de diseño UI/UX (estilos, paletas, pares tipográficos, guías UX, stacks
React/Next/Tailwind/shadcn). Queda disponible con **alcance de proyecto**: al abrir Claude
Code en este repo, la skill se detecta en `.claude/skills/ui-ux-pro-max/`.
Licencia MIT (ver `ui-ux-pro-max/LICENSE`). Se omitió `scripts/tests/`.

Fuente: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill

## 2. taste-skill (instalar por máquina)

Dirección artística y "anti-slop" para frontends; valida el resultado en un navegador real.
Requiere Node 22+ y Chromium.

```bash
# opción A: gestor de skills
npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
# opción B: plugin de Claude Code
/plugin marketplace add Leonxlnx/taste-skill
/plugin install taste-skill@taste-skill
```

Nota de seguridad: declara un hook `Stop` que ejecuta Node al terminar cada turno y lanza
Chrome/ffmpeg; descarga iconos/fotos de CDNs públicos al pedirlos. Sin telemetría ni claves.

## 3. impeccable (instalar por máquina)

Auditoría visual y detector determinista de "AI slop"/accesibilidad (comandos `/impeccable
polish|audit|critique|…`). Motor en Rust.

```bash
# instalar sin hooks y sin telemetría (recomendado para privacidad)
DO_NOT_TRACK=1 npx impeccable install --no-hooks
# o el plugin
/plugin marketplace add pbakaus/impeccable
```

Nota de seguridad: **telemetría activada por defecto** (desactívala con
`npx impeccable telemetry off` o `DO_NOT_TRACK=1`); descarga un binario del motor desde
GitHub Releases en el primer uso (verificado por sha256); hook `postToolUse` en cada
escritura si no se usa `--no-hooks`. Licencia Apache-2.0.

## Instalación global (opcional)

Para tener cualquiera de estas skills en todos tus proyectos, colócala bajo
`~/.claude/skills/<nombre>/` (alcance de usuario) en lugar de `.claude/skills/` del repo.

---

El detalle de la auditoría está en `docs/INFORME_SKILLS_DISENO.md`.
