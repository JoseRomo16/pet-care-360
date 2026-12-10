# Informe de auditoría — skills de diseño de terceros

**Fecha:** 2026-12-10 · **Alcance:** evaluar tres skills de Claude Code para integrarlas
al entorno de desarrollo de PETCARE 360°, antes de incorporarlas. Clonadas y revisadas en
solo lectura (nada se ejecutó).

## Resumen y decisión

| Skill | Runtime | Licencia | Riesgo | Decisión |
|-------|---------|----------|--------|----------|
| **ui-ux-pro-max** v2.15.0 | Markdown + Python sobre datos CSV/JSON locales (~3.5 MB) | MIT | Bajo/ninguno: sin hooks, sin red, sin subprocesos, sin telemetría | **Vendorizada** en `.claude/skills/ui-ux-pro-max/` |
| **taste-skill** 2.5.1 | Markdown + Node.js (Node 22+, Chromium; ffmpeg opc.) ~40 MB | MIT | Medio: hook `Stop` auto-ejecuta Node; lanza Chrome/ffmpeg; red a CDNs | **Instalar oficial** por máquina |
| **impeccable** v4.13.7 | Motor Rust compilado + Markdown + lanzador (~111 MB repo) | Apache-2.0 | Alto: telemetría ON por defecto, descarga de binario en 1.er uso, hook en cada escritura | **Instalar oficial** por máquina |

## Detalle

### ui-ux-pro-max — vendorizada ✅
Base de datos consultable de estilos, paletas, pares tipográficos, guías UX y stacks
(React/Next/Tailwind/shadcn, etc.). Encaja con el frontend que viene. Scripts en Python
puro que solo leen datos locales; `urllib` se usa únicamente para *parsear* (no conecta).
Sin hooks, sin telemetría. MIT redistribuible. Se vendorizó el subconjunto mínimo
(`SKILL.md` + `references/` + `data/` + `scripts/`, sin `scripts/tests/`), ~3.5 MB,
conservando `LICENSE`. Verificación posterior al copiado: sin librerías de red importadas,
sin `subprocess`/`os.system`.

### taste-skill — instalar por método oficial ↗️
Dirección artística "anti-slop" que construye y valida frontends en un navegador real.
No se vendorizó por: (1) ~40 MB de assets empaquetados que inflarían el repo; (2) un hook
`Stop` declarado en su `SKILL.md` que ejecuta Node (`gate.mjs`) automáticamente al final de
cada turno; (3) lanza Chrome headless/ffmpeg vía subprocesos y descarga iconos/fotos de CDNs
(jsDelivr, Wikimedia, Google Fonts). Sin telemetría ni claves. MIT. Mejor instalarla
explícitamente (`npx skills …` o plugin) para que sea actualizable y con consentimiento.

### impeccable — instalar por método oficial ↗️
Auditor/"polisher" de UI con un detector determinista de 62 reglas sobre HTML/CSS/JSX/
Vue/Svelte. No se vendorizó por: (1) el motor es un **binario Rust** per-OS/arch que se
descarga de GitHub Releases en el primer uso (con verificación sha256) — no es un archivo
único comprometible en git y el subconjunto Markdown solo deja una "guía degradada" sin el
detector; (2) **telemetría activada por defecto** (registra qué direcciones visuales se
muestran/eligen contra `impeccable.style`; desactivable con `DO_NOT_TRACK=1` o
`telemetry off`); (3) hook `postToolUse` que corre el motor en **cada escritura de archivo**
salvo `--no-hooks`. Apache-2.0 (requiere conservar `LICENSE` + `NOTICE.md`). Recomendado
instalar con `DO_NOT_TRACK=1 npx impeccable install --no-hooks`.

## Comandos de instalación

Ver `.claude/skills/README.md`. En corto:
- taste-skill: `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`
- impeccable: `DO_NOT_TRACK=1 npx impeccable install --no-hooks`

## Nota

Esta auditoría se hizo sobre el código real clonado de cada repositorio, no sobre su
documentación de marketing. Las skills de terceros ejecutan código en el entorno de
desarrollo; por eso la recomendación prioriza instalación explícita y consentida sobre
comprometer runtime automático en el repositorio.
