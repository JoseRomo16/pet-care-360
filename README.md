<div align="center">

# PETCARE 360°

**El cuidado de tu mascota, a la puerta de tu casa.**

Plataforma web instalable (PWA) para agendar, pagar y llevar el historial de visitas
veterinarias y de estética para mascotas a domicilio, con tres roles: Cliente, Personal y Administrador.

[![CI](https://github.com/JoseRomo16/pet-care-360/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JoseRomo16/pet-care-360/actions/workflows/ci.yml)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-instalable-5A0FC8)

<img src="docs/img/landing.webp" alt="Portada pública de PETCARE 360°: «El veterinario toca a tu puerta», con la foto de un perro y tarjetas de ejemplo de reserva e historial" width="860">

</div>

---

## Contenido

1. [Qué es y para quién](#qué-es-y-para-quién)
2. [Capturas](#capturas)
3. [Estado del proyecto](#estado-del-proyecto)
4. [Arquitectura e infraestructura](#arquitectura-e-infraestructura)
5. [Flujos principales](#flujos-principales)
6. [Roles y permisos](#roles-y-permisos)
7. [Stack tecnológico](#stack-tecnológico)
8. [Estructura del repositorio](#estructura-del-repositorio)
9. [Seguridad](#seguridad)
10. [Accesibilidad y rendimiento](#accesibilidad-y-rendimiento)
11. [Pruebas y CI](#pruebas-y-ci)
12. [Puesta en marcha local](#puesta-en-marcha-local)
13. [Variables de entorno](#variables-de-entorno)
14. [API: resumen de endpoints](#api-resumen-de-endpoints)
15. [Documentación](#documentación)
16. [Cómo se trabaja en el proyecto](#cómo-se-trabaja-en-el-proyecto)
17. [Créditos y licencias de terceros](#créditos-y-licencias-de-terceros)

---

## Qué es y para quién

PETCARE 360° lleva el cuidado de la mascota a la puerta de la casa: el propietario agenda, el
profesional llega a una hora acordada y cada visita deja un registro de lo que se hizo. La visita
es el centro del producto (no una clínica ni un catálogo de productos).

| Rol | Quién es | Qué hace en la app |
|---|---|---|
| **Cliente** | Propietario de una mascota, desde el teléfono | Registra mascotas, agenda visitas, contrata planes o paga cada atención, ve el historial de salud, reprograma, cancela y califica |
| **Personal** | Médico veterinario, estilista u otro profesional en ruta | Ve su agenda del día, confirma visitas, avisa «voy en camino», las marca realizadas o no atendidas y registra el tratamiento |
| **Administrador** | Quien opera el negocio, desde escritorio | Panel del día, todas las citas, catálogo (servicios y planes), equipo de profesionales, calificaciones y devoluciones |

**Contexto de operación** (de [`PRODUCT.md`](./PRODUCT.md)): Colombia, español (es-CO), zona horaria
`America/Bogota`, precios en COP sin decimales, jornada de atención de 08:00 a 18:00 en franjas de
30 minutos, y el sistema asigna el profesional menos cargado entre los elegibles. **Por ahora solo se atiende en Pasto** (`CIUDADES_COBERTURA`);
las visitas se reservan con **2 horas de anticipación** y entre dos visitas del mismo profesional hay **30 minutos de traslado**.
No agenda en festivos de Colombia. El registro pide autorización de tratamiento de datos (Ley 1581 de 2012) y
declaración de mayoría de edad.

> Los datos que ve en las capturas y en el entorno local son de demostración. No hay clientes,
> métricas ni testimonios reales en este repositorio.

## Capturas

Capturadas con Playwright sobre el entorno local con los datos de demostración del seed.

| | |
|---|---|
| <img src="docs/img/cliente-agendar.webp" alt="Pantalla Programar cita del cliente: mascota, servicio y selección de día y hora con horarios libres" width="430"><br>**Cliente · Agendar**: mascota, servicio, día y horarios libres reales | <img src="docs/img/cliente-planes.webp" alt="Pantalla Planes del cliente: plan vigente con usos restantes y tarjetas de planes con ahorro frente a pagar por separado" width="430"><br>**Cliente · Planes**: usos restantes y ahorro frente a pagar por separado |
| <img src="docs/img/admin-panel.webp" alt="Panel del administrador: visitas por atender, profesionales disponibles, citas por estado y servicios más pedidos" width="430"><br>**Administrador · Panel**: operación del día, citas por estado y servicios más pedidos | <img src="docs/img/personal-agenda.webp" alt="Agenda del profesional: selector de días y dos visitas confirmadas con botones Cómo llegar y Atender" width="430"><br>**Personal · Agenda**: visitas del día, «Cómo llegar» y «Atender» |
| <img src="docs/img/admin-panel-oscuro.webp" alt="Panel del administrador en modo oscuro" width="430"><br>**Modo oscuro** (preferencia guardada o del sistema) | <img src="docs/img/landing-planes.webp" alt="Sección Planes de la portada pública: Por visita, Plan Básico y Plan Integral recomendado, con selector por periodo o anual" width="430"><br>**Portada pública · Planes**: precios leídos de la API, con selector anual |

## Estado del proyecto

Leyenda: **Hecho** = implementado en el código, con spec y pruebas · **Parcial** = implementado con una condición pendiente · **Pendiente** = sin implementar.

| Área | Estado | Notas |
|---|---|---|
| Registro, inicio de sesión y recuperación de contraseña | Hecho | Registro con consentimientos; límites de intentos |
| Activación de cuenta por correo | Hecho | Enlace de un solo uso; sin activar no se puede entrar |
| «Continuar con Google» | Hecho | Requiere `GOOGLE_CLIENT_ID`; sin él el botón no se muestra |
| Sesiones revocables | Hecho | Cambiar o restablecer la contraseña cierra las demás sesiones |
| Perfil, foto y preferencias de avisos | Hecho | Copia de los datos propios (`/perfil/mis-datos`) |
| Consentimientos versionados (Ley 1581) | Hecho | Textos legales en **borrador**: requieren revisión de un abogado |
| Mascotas e historial de salud | Hecho | Tratamientos, curva de peso y estado de vacunas |
| Catálogo de servicios y planes | Hecho | Gestión del administrador; portada con precios reales vía API |
| Planes y suscripciones | Hecho | Control de usos, vigencia, cambio de plan y planes anuales (−15 %) |
| Citas y agenda | Hecho | Horarios libres reales, asignación por carga, festivos de Colombia; solo Pasto, 2 h de anticipación y 30 min de traslado (QA PR B) |
| Aviso «en camino» | Hecho | Llegada estimada declarada por el profesional (sin GPS) |
| Reprogramación | Hecho | Hasta 2 h antes (configurable) |
| Calificaciones | Hecho | Una por cita realizada; vista de calificaciones para el administrador |
| Pagos con Wompi y pasarela simulada | Parcial | Probado con la pasarela simulada y en el sandbox de Wompi (28 y 30 de diciembre de 2026); **falta una compra real** |
| Devoluciones | Parcial | Cola para el administrador; la anulación automática (solo tarjetas) se probó en el sandbox; **falta comprobarla con una compra real** |
| Correos y recordatorios | Hecho | Citas (24 h y 2 h), controles y vacunas; idempotentes; cron en GitHub Actions |
| PWA instalable | Hecho | El caché guarda solo la aplicación, nunca datos de la API |
| Modo oscuro | Hecho | Claro, oscuro o el del sistema |
| Accesibilidad (WCAG 2.2 AA) | Hecho | Objetivo de diseño verificado con pruebas y revisiones; falta validar con lector de pantalla y teléfono reales |
| Equipo de profesionales | Hecho | El administrador crea al profesional y le envía la activación por correo; avisos «no puedo atenderla» y reasignación de la visita; porcentaje de pago por profesional |
| Finanzas del administrador (ingresos y pago a profesionales) | Hecho (integradas #27 y #28) | Plan en [`PLAN_FINANZAS.md`](./PLAN_FINANZAS.md). **Ingresos**: resumen, movimientos, CSV y planes vendidos. **Profesionales**: valor producido por visita, porcentaje de pago, saldo por pagar y registro de pagos (`/admin/finanzas`). Los pagos del sandbox se marcan «de prueba» y no suman como ingresos. Los gastos quedan para una segunda etapa |
| «Necesito ayuda» | Hecho (integrado #30; la migración 021 y los permisos ya están aplicados) | Clientes y profesionales escriben una solicitud desde la app y el administrador la responde en una bandeja; las consultas y reclamos de datos personales llevan plazo. El borrado por retención está **apagado** hasta que el abogado responda. Spec: [`apps/api/specs/features/11-ayuda.md`](./apps/api/specs/features/11-ayuda.md) |
| Revisión de calidad (QA) | Hecha | Informe en [`INFORME_QA_PETCARE.md`](./INFORME_QA_PETCARE.md); los PR A (visita segura, inasistencias, cancelaciones), B (solo Pasto, 2 h de anticipación y traslado), C (roles conectados) y D (salud y pulido) están integrados. Seguimiento en [`PROGRESO.md`](./PROGRESO.md) |

### Hoja de ruta

- **Documentación ordenada para clientes, profesionales, administración y soporte** (y, después, un asistente con IA): la secuencia D1 a D5 está en [`docs/PLAN_DOCUMENTACION.md`](./docs/PLAN_DOCUMENTACION.md).
- **Finanzas, etapa 2**: los gastos del negocio (los ingresos y el pago a profesionales ya están; ver [`PLAN_FINANZAS.md`](./PLAN_FINANZAS.md)).
- **Rendimiento de la portada**: el LCP en móvil simulado ronda 5 s por el CSS global y el JS de arranque; la mejora propuesta está en [`docs/PORTADA_EDITORIAL.md`](./docs/PORTADA_EDITORIAL.md).
- Fuera de alcance por ahora: notificaciones push, rutas optimizadas y app móvil nativa.

### Qué falta para producción

Todo lo siguiente está documentado en el repositorio como pendiente; no es una lista exhaustiva de riesgos.

- **Datos legales y de contacto de la empresa**: `apps/web/src/legal/responsable.ts` conserva marcadores «POR COMPLETAR», y el pie legal de los correos usa variables `EMPRESA_*` sin valores por defecto.
- **Revisión legal** de los términos y la política de privacidad (hoy son borradores).
- **Compra real**: la compra, el webhook y las devoluciones ya se probaron en el sandbox de Wompi (28 y 30 de diciembre de 2026); falta una compra de bajo valor en producción y su devolución. Las tarifas las fija Wompi; consúltelas antes de cobrar.
- **Migraciones en la base remota**: las 001 a 021 están aplicadas en Supabase (el propietario las aplica a mano y vuelve a ejecutar `db/security/02_supabase_app_role.sql` después de cada una). La API avisa sola, en el registro y en `/health`, si queda alguna sin aplicar (solo lee; no aplica nada).
- **Catálogo y personal de producción**: el propietario ya cargó el catálogo oficial desde el panel (servicios, planes y anuales) y desactivó los registros de prueba del catálogo. Falta reemplazar a los dos profesionales de prueba por los reales antes de abrir al público.
- **«Necesito ayuda»**: la retención (borrado de solicitudes antiguas) está apagada; no se configuran `AYUDA_RETENCION_MESES` ni `AYUDA_RETENCION_DATOS_MESES` hasta que el abogado responda (preguntas en [`docs/legal/PROPUESTA_POLITICA_AYUDA.md`](./docs/legal/PROPUESTA_POLITICA_AYUDA.md)).
- **Copias de seguridad**: ya se hacen a diario, cifradas, en un repositorio privado aparte (el plan gratuito de Supabase no las hace). Falta el aviso externo por si dejan de correr, y hay que ensayar la restauración cada tres meses ([procedimiento](./docs/conocimiento/tecnico/copias-y-recuperacion.md)).
- **Fotos propias del servicio**: las de la portada son imágenes de referencia CC0.
- **Verificación manual**: lector de pantalla, navegación con teclado y rendimiento en un teléfono real.

## Arquitectura e infraestructura

### Contexto del sistema

Una sola aplicación web (React) sirve a los tres roles y habla con una API REST (Express) que es la
única con acceso a PostgreSQL. Los servicios externos se aíslan detrás de la API.

```mermaid
flowchart LR
    subgraph Usuarios["Usuarios"]
        CLI["Cliente"]
        PER["Personal"]
        ADM["Administrador"]
    end

    subgraph Web["Navegador"]
        PWA["PWA React 19 + Vite<br/>(Cliente, Personal, Admin y portada)"]
    end

    subgraph Backend["Backend"]
        API["API REST Express 4<br/>/api/v1"]
        DB[("PostgreSQL 16")]
    end

    subgraph Externos["Servicios externos"]
        WOMPI["Wompi<br/>(pagos)"]
        GOOGLE["Google Identity Services<br/>(inicio de sesión)"]
        SMTP["SMTP: Brevo en producción<br/>Mailpit en local"]
        GHA["GitHub Actions<br/>(cron de recordatorios)"]
    end

    CLI --> PWA
    PER --> PWA
    ADM --> PWA
    PWA -->|"HTTPS + JWT"| API
    API -->|"SQL parametrizado"| DB
    API -->|"checkout y consulta"| WOMPI
    WOMPI -->|"webhook firmado"| API
    PWA -->|"botón de Google"| GOOGLE
    API -->|"verifica el ID token"| GOOGLE
    API -->|"correos"| SMTP
    GHA -->|"POST /internal/recordatorios<br/>con CRON_SECRET"| API
```

### Infraestructura de despliegue

Topología documentada en [`DEPLOYMENT.md`](./DEPLOYMENT.md), pensada para costo $0. Vercel quedó
abandonado; el despliegue actual es Render + Supabase. **Render publica solo, al integrar en `main`**
(la API y la web; se comprobó al integrar los PR #29 y #30). Es un ajuste del panel de Render, no del
repositorio (no hay `render.yaml`). Lo que Render **no** hace es aplicar migraciones: eso lo hace el
propietario en Supabase **antes** de integrar un PR que traiga una.

```mermaid
flowchart TB
    USR["Navegador (PWA)"]

    subgraph Render["Render (plan gratuito)"]
        WEB["Static Site petcare-web<br/>apps/web · rewrite /* a /index.html<br/>CSP y cabeceras en el panel"]
        APIR["Web Service petcare-api<br/>apps/api · Node · health /api/v1/health<br/>se duerme a los 15 min"]
    end

    subgraph Supabase["Supabase (plan gratuito)"]
        POOL["Pooler de transacciones :6543 (API)<br/>Pooler de sesión :5432 (migraciones)"]
        PG[("PostgreSQL 16<br/>RLS deny-all en todas las tablas<br/>rol petcare_app")]
    end

    BREVO["Brevo SMTP<br/>puerto 2525"]
    WOMPI["Wompi<br/>sandbox y producción"]
    GOOGLE["Google OAuth<br/>(Identity Services)"]

    subgraph GH["GitHub Actions"]
        CI["CI: api, web, e2e"]
        REC["Recordatorios<br/>cada 30 min, 07:00 a 20:59 Bogotá"]
        KEEP["Keep-alive de Supabase<br/>SELECT 1 cada 3 días"]
    end

    USR -->|"HTTPS"| WEB
    USR -->|"HTTPS + CORS lista blanca"| APIR
    APIR -->|"SSL verificado con la CA de Supabase"| POOL
    POOL --> PG
    APIR --> BREVO
    APIR <-->|"checkout / webhook firmado"| WOMPI
    USR -.->|"botón de inicio de sesión"| GOOGLE
    APIR -.->|"verifica ID token"| GOOGLE
    REC -->|"POST /internal/recordatorios"| APIR
    KEEP -->|"rol petcare_keepalive"| POOL
```

#### Límites del plan gratuito y mitigación

| Límite | Efecto | Mitigación |
|---|---|---|
| Render Free (API): se duerme tras 15 min sin tráfico | La primera petición tarda ~30–60 s | La portada avisa que la API está arrancando y usa el último catálogo guardado en el navegador |
| Render Free: 750 h/mes compartidas entre servicios Free | Un cron nocturno las gastaría | El cron de recordatorios solo corre de 07:00 a 20:59 (Bogotá); los sitios estáticos no consumen horas |
| Render Free bloquea el puerto SMTP 587 | El envío de correos se queda sin respuesta | Brevo por el puerto **2525** |
| Supabase Free: se pausa tras 1 semana sin actividad | La base deja de responder | Workflow *keep-alive* (`SELECT 1` cada 3 días) |
| Supabase Free: sin copias de seguridad automáticas; 500 MB | Pérdida de datos si falla | Copia diaria propia y cifrada (`pg_dump` por el pooler de sesión); entre una y otra se puede perder hasta un día |
| GitHub Actions desactiva workflows programados tras 60 días sin actividad | Dejan de salir recordatorios y el keep-alive | Reactivarlos en la pestaña Actions o hacer un commit |
| El cron de GitHub no es exacto | Puede retrasarse o saltarse un disparo | Ventanas de recordatorio tolerantes y proceso idempotente (`notificacion_enviada`) |
| Brevo gratis tiene tope diario de envíos | Correos pospuestos | Sin mitigación automática |
| Rate limiting en memoria (una instancia) | Se reinicia al dormirse la API | Protección parcial |

### Entorno local

```mermaid
flowchart LR
    DEV["Navegador<br/>localhost:5173"]
    VITE["Vite dev server<br/>apps/web · :5173"]
    APIL["API Express<br/>apps/api · :3000<br/>npm run dev"]

    subgraph Docker["Docker Compose (apps/api)"]
        PGL[("PostgreSQL 16<br/>petcare360-db · :5432")]
        MP["Mailpit<br/>petcare360-mailpit<br/>SMTP :1025 · interfaz :8025"]
    end

    DEV --> VITE
    DEV -->|"VITE_API_URL=http://localhost:3000/api/v1"| APIL
    APIL --> PGL
    APIL -->|"SMTP_HOST=localhost SMTP_PORT=1025"| MP
```

Las pruebas E2E levantan su propia pila aislada (API en :3100, web en :5273 y la base `petcare360_e2e`), así que no interfieren con el desarrollo.

### Modelo de datos

Resumen con las tablas del dominio y las técnicas más relevantes (campos clave, no todos). El esquema
vive en [`apps/api/db/migrations`](./apps/api/db/migrations) (001 a 021) y su referencia en
[`apps/api/specs/data-model.md`](./apps/api/specs/data-model.md).

```mermaid
erDiagram
    USUARIO ||--o{ MASCOTA : "es dueño de"
    USUARIO ||--o| PERSONAL : "cuenta de acceso"
    USUARIO ||--o{ CONSENTIMIENTO : "otorga o retira"
    USUARIO ||--o{ NOTIFICACION_ENVIADA : "recibe"
    EMPRESA ||--o{ PERSONAL : "emplea"
    PLAN ||--o{ PLAN_SERVICIO : "incluye"
    SERVICIO ||--o{ PLAN_SERVICIO : "forma parte de"
    MASCOTA ||--o{ SUSCRIPCION : "contrata"
    PLAN ||--o{ SUSCRIPCION : "se contrata como"
    MASCOTA ||--o{ CITA : "recibe"
    SERVICIO ||--o{ CITA : "se presta en"
    PERSONAL ||--o{ CITA : "atiende"
    SUSCRIPCION |o--o{ CITA : "cubre"
    SUSCRIPCION |o--o{ PAGO : "se paga con"
    CITA |o--o{ PAGO : "se paga con"
    PAGO ||..o{ PAGO_EVENTO : "se enlaza por referencia"
    PAGO ||--o| DEVOLUCION : "puede devolverse"
    CITA ||--o| TRATAMIENTO : "registra"
    CITA ||--o| CALIFICACION : "recibe"
    USUARIO ||--o{ SOPORTE_SOLICITUD : "pide ayuda"
    SOPORTE_SOLICITUD ||--o{ SOPORTE_MENSAJE : "tiene"
    PERSONAL ||--o{ LIQUIDACION : "recibe pagos"
    CITA ||--o| PRODUCCION : "produce para el profesional"
    LIQUIDACION |o--o{ PRODUCCION : "salda"

    USUARIO {
        int id_usuario PK
        string correo UK
        string numero_documento UK
        string rol "Cliente, Personal o Administrador"
        string estado
        boolean correo_verificado
        int sesion_version
    }
    PERSONAL {
        int id_personal PK
        int id_usuario FK
        string cargo
        string estado
    }
    MASCOTA {
        int id_mascota PK
        int id_usuario FK
        string especie
        string estado
        numeric peso_kg
    }
    SERVICIO {
        int id_servicio PK
        string nombre
        numeric precio_base
        int duracion_min
        boolean requiere_veterinario
    }
    PLAN {
        int id_plan PK
        string nombre
        numeric precio
        int vigencia_dias
        string periodo "Periodo o Anual"
    }
    PLAN_SERVICIO {
        int id_plan PK
        int id_servicio PK
        int cantidad_incluida
    }
    SUSCRIPCION {
        int id_suscripcion PK
        int id_mascota FK
        int id_plan FK
        date fecha_fin
        string estado
    }
    CITA {
        int id_cita PK
        int id_mascota FK
        int id_servicio FK
        int id_personal FK
        int id_suscripcion FK
        date fecha
        time hora_inicio
        string estado
    }
    PAGO {
        int id_pago PK
        int id_suscripcion FK
        int id_cita FK
        string referencia
        numeric valor
        string estado
    }
    PAGO_EVENTO {
        int id_evento PK
        string proveedor
        string referencia
        string checksum UK
    }
    DEVOLUCION {
        int id_devolucion PK
        int id_pago FK
        numeric monto
        string estado
        string metodo "pasarela o manual"
    }
    TRATAMIENTO {
        int id_tratamiento PK
        int id_cita FK
        string tipo_tratamiento
        date proximo_control
        numeric peso_kg
    }
    CALIFICACION {
        int id_calificacion PK
        int id_cita FK
        int puntaje
    }
    CONSENTIMIENTO {
        int id_consentimiento PK
        int id_usuario FK
        string tipo
        string version
        boolean aceptado
    }
    NOTIFICACION_ENVIADA {
        int id_notificacion PK
        int id_usuario FK
        string tipo
        int id_entidad
    }
    EMPRESA {
        int id_empresa PK
        string razon_social
    }
    SOPORTE_SOLICITUD {
        int id_solicitud PK
        int id_usuario FK "ON DELETE RESTRICT"
        string categoria
        string estado
        date fecha_limite "solo datos personales"
    }
    SOPORTE_MENSAJE {
        int id_mensaje PK
        int id_solicitud FK
        string autor "persona o equipo"
    }
    LIQUIDACION {
        int id_liquidacion PK
        int id_personal FK
        numeric total
        boolean es_prueba
    }
    PRODUCCION {
        int id_cita PK
        int id_personal FK
        numeric monto_profesional
        int id_liquidacion FK
    }
```

Tablas técnicas que no se dibujan arriba: `password_reset` y `activacion_cuenta` (solo guardan el hash
del token), `usuario_foto`, `usuario_preferencias`, `ruta`, `suscripcion_valor` (lo que valía cada servicio de un plan al
comprarlo) y `schema_migrations` (qué migraciones se aplicaron). El mapa completo, migración por migración, está en
[`data-model.md`](./apps/api/specs/data-model.md). Todas las tablas tienen RLS activado sin políticas
(migración 004).

### Pipeline de CI/CD

```mermaid
flowchart LR
    DEVR["Rama + commits"] --> PR["Pull request a main"]
    PR --> CI

    subgraph CI["GitHub Actions · workflow CI"]
        direction TB
        A["Job api<br/>npm ci · npm audit --omit=dev (high)<br/>npm test contra PostgreSQL 16"]
        W["Job web<br/>npm ci · oxlint · tsc + vite build"]
        E["Job e2e<br/>Playwright + Chromium<br/>PostgreSQL 16 + Mailpit"]
    end

    CI -->|"todo en verde"| MERGE["Merge a main"]
    CI -->|"algo falla"| FIX["Corregir en la misma rama"]
    FIX --> PR
    MERGE --> CI2["CI otra vez sobre main (push)"]
    MERGE --> RDR["Render publica la API y la web"]
```

La publicación en Render es automática al integrar en `main`, pero se configura en el panel de cada servicio (el
repositorio no incluye `render.yaml`); ver [`DEPLOYMENT.md`](./DEPLOYMENT.md). Además del CI existen dos workflows
programados: *Recordatorios* y *Supabase keep-alive*.

## Flujos principales

### Registro y activación por correo

```mermaid
sequenceDiagram
    autonumber
    actor U as Persona
    participant W as Web (PWA)
    participant A as API
    participant D as PostgreSQL
    participant M as SMTP

    U->>W: Completa el registro y acepta términos y datos
    W->>A: POST /auth/register
    A->>D: Crea usuario sin activar + consentimientos + token (solo hash)
    A->>M: Correo con enlace de activación
    A-->>W: 201 requiere_activacion
    U->>W: Abre el enlace /activar?token=...
    W->>A: POST /auth/activar (token y contraseña)
    A->>D: Consume el token y marca correo_verificado
    A-->>W: 200 cuenta activada
    U->>W: Inicia sesión
    W->>A: POST /auth/login
    A-->>W: usuario y JWT
    Note over A,D: Sin activar, el login responde 403 CUENTA_NO_ACTIVADA
```

### Compra con Wompi (plan o cita individual)

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant W as Web
    participant A as API
    participant D as PostgreSQL
    participant P as Wompi
    participant M as SMTP

    C->>W: Elige plan o servicio, día y hora
    W->>A: POST /pagos/checkout o /pagos/checkout-cita
    A->>D: Transacción: suscripción o cita "Pendiente de pago" + pago "Pendiente"
    A-->>W: referencia y datos del checkout
    W->>P: Redirige al checkout de Wompi
    C->>P: Paga
    P->>A: POST /pagos/webhook/wompi (evento firmado)
    A->>A: Verifica la firma (401 si no coincide)
    A->>D: Actualiza el pago de forma idempotente
    alt Pago aprobado
        A->>D: Suscripción Activa o cita Programada
        A->>M: Correos de confirmación
    else Rechazado o vencido
        A->>D: Pago Rechazado y cita Cancelada (se libera el horario)
    end
    P-->>W: Redirige a /cliente/pagos/referencia
    W->>A: GET /pagos/referencia
    A-->>W: Estado del pago
```

En desarrollo, `PAGOS_PROVEEDOR=simulada` reemplaza a Wompi con un botón de aprobar o rechazar; en
producción la API se niega a arrancar con la pasarela simulada.

Si el cliente sale de Wompi sin pagar, retoma **el mismo pago** desde «Mis citas → Ir a pagar» o desde el historial de pagos
(`POST /pagos/:referencia/checkout`) hasta su hora límite; no se crea otra cita ni otro pago.

### Cancelación y devolución

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente o equipo
    participant W as Web
    participant A as API
    participant D as PostgreSQL
    participant P as Wompi
    actor AD as Administrador

    C->>W: Cancela la cita (el cliente, hasta 2 h antes; el equipo, con motivo)
    W->>A: PATCH /citas/id/estado (Cancelada)
    A->>D: Cita Cancelada. Con plan, devuelve el uso
    alt Cita pagada individualmente y con derecho a devolución
        A->>D: Crea devolución en la misma transacción (un pago, una devolución)
        alt Pago con tarjeta
            A->>P: Intenta anular la transacción
            P-->>A: Resultado (Procesada o Fallida)
        else Otro medio o la anulación falló
            A->>D: Devolución queda en la cola
        end
        AD->>A: Revisa Admin, Devoluciones y marca "devuelta" con una nota
    else Visita ya iniciada (solo la cancela el administrador)
        A->>D: Devolución "Pendiente manual" para que decida el administrador
    end
    A-->>W: Cita cancelada (y devolución si aplica)
```

### Ciclo de vida de la cita

«En camino» no es un estado: es un aviso (hora de salida y llegada estimada) que vive mientras la
cita está *Confirmada* y se limpia al salir de ese estado.

```mermaid
stateDiagram-v2
    [*] --> Programada : con plan o creada por el administrador
    [*] --> PendientePago : compra individual
    PendientePago --> Programada : pago aprobado
    PendientePago --> Cancelada : pago rechazado o vencido
    Programada --> Confirmada : confirma el profesional o el administrador
    Programada --> Cancelada
    Confirmada --> Programada : reprogramada
    Programada --> Programada : reprogramada
    Confirmada --> Realizada : desde la hora de inicio
    Confirmada --> NoAtendida : tras 15 min de espera, con nota
    Programada --> NoAtendida : solo el administrador (profesional no asistió)
    Confirmada --> Cancelada
    Realizada --> [*] : tratamiento y calificación
    NoAtendida --> [*]
    Cancelada --> [*]

    state "Pendiente de pago" as PendientePago
    state "No atendida" as NoAtendida
```

El cliente solo puede cancelar (desde Programada o Confirmada) y hasta 2 horas antes del inicio; con menos
tiempo no puede cancelar ni reprogramar desde la app y recurre a la ayuda. El resto de transiciones las
hacen el profesional asignado y el administrador.

**Política de cancelación e inasistencia** (QA PR A; configurable por variables, activa por defecto):

| Situación | Dinero / uso del plan |
|---|---|
| Cliente cancela hasta 2 h antes | Se devuelve el dinero o el uso |
| Reprogramar (hasta 2 h antes) | Se conserva el pago o el uso |
| Profesional o administrador cancela antes de la visita (siempre con motivo) | Se devuelve siempre |
| Nadie abre tras 15 min de espera y una llamada («Cliente ausente») | **No** se devuelve dinero y el uso del plan se descuenta |
| El profesional no asistió, o excepción autorizada por el administrador | Se devuelve (una sola vez) |

Los Términos nuevos están pendientes de revisión legal (Ley 1480).

## Roles y permisos

Resumen; el detalle está en [`apps/api/specs`](./apps/api/specs) (constitución, contrato y specs por funcionalidad).

| Capacidad | Cliente | Personal | Administrador |
|---|:---:|:---:|:---:|
| Registrarse, iniciar sesión, editar perfil y foto | Sí | Sí | Sí |
| Ver el catálogo y los planes | Sí | Sí (lectura) | Sí |
| Crear y editar servicios y planes | No | No | Sí |
| Registrar y editar mascotas propias | Sí | No | No |
| Ver el historial de salud de una mascota | Solo las suyas | Solo las que ha atendido o atenderá | Sí |
| Contratar planes y pagar atenciones | Sí | No | No |
| Agendar una cita | Propia, con plan o pagando; solo en ciudades de cobertura y con 2 h de anticipación | No | Para cualquier cliente, sin cobro y sin el mínimo de 2 h (respeta ciudad y traslado) |
| Reprogramar una cita | Propia (≥ 2 h antes; el nuevo horario también con 2 h de anticipación) | No | Sí (sin el mínimo de 2 h) |
| Cancelar una cita | Propia (hasta 2 h antes) | Las asignadas, antes de que empiece y con nota | Sí, con motivo |
| Confirmar, marcar realizada o no atendida | No | Las asignadas | Sí |
| Avisar «voy en camino» | No | Solo las asignadas y de hoy | No |
| Registrar el tratamiento | No | Solo las asignadas y realizadas | Sí |
| Calificar la atención | Sí (cita realizada, una vez) | No | No |
| Ver todas las citas y calificaciones | No | No (solo su agenda) | Sí |
| Gestionar el personal y sus cuentas | No | No | Sí |
| Gestionar devoluciones | No | No | Sí |
| Ver Finanzas (ingresos, producción y pagos a profesionales) | No | No | Sí |
| Escribir una solicitud en «Necesito ayuda» | Sí (las suyas) | Sí (las suyas) | No crea; atiende todas desde la bandeja y es el único que las reabre |

## Stack tecnológico

Versiones leídas de `apps/api/package.json` y `apps/web/package.json` (rangos de dependencias).

| Capa | Tecnología |
|---|---|
| Runtime | Node.js 22 |
| API | Express 4, `pg` (SQL parametrizado, sin ORM), zod 4 (validación), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `nodemailer`, `google-auth-library` |
| Base de datos | PostgreSQL 16, migraciones SQL planas (`npm run db:migrate`) |
| Web | React 19, React Router 8, Vite 8, TypeScript 7, TanStack Query 5, CSS propio con tokens (sin Tailwind) |
| UI | Base UI (diálogos y selectores de la portada), lucide-react, lenis, Paper Shaders |
| PWA | `vite-plugin-pwa` |
| Pruebas | Vitest 5 + Supertest (API), Playwright (E2E), oxlint (lint) |
| Servicios | Wompi (pagos), Google Identity Services, Brevo (SMTP), Mailpit (correo local) |
| Despliegue | Render (web estática y API) + Supabase (PostgreSQL) + GitHub Actions |

## Estructura del repositorio

```text
.
├── apps/
│   ├── api/                      Backend REST (paquete independiente)
│   │   ├── src/
│   │   │   ├── modules/          auth · mascotas · catalogo · suscripciones · pagos · citas
│   │   │   │                     devoluciones · personal · perfil · consentimientos · notificaciones
│   │   │   │                     (routes → controller → service → schema)
│   │   │   ├── middleware/       auth, validación zod, errores, rate limit, HTTPS, log de acceso
│   │   │   ├── mail/             plantillas y envío de correo
│   │   │   ├── config/ utils/    entorno, pool de PostgreSQL, JWT, contraseñas
│   │   │   └── app.js server.js
│   │   ├── db/
│   │   │   ├── migrations/       001 a 017 (SQL plano, aditivas e idempotentes)
│   │   │   ├── security/         roles de mínimo privilegio (local y Supabase)
│   │   │   └── seed.sql          datos de demostración (solo local)
│   │   ├── scripts/              migrate, seed, create-admin, recordatorios
│   │   ├── specs/                constitución, contrato, modelo y specs por funcionalidad
│   │   ├── tests/                pruebas Vitest + Supertest
│   │   └── docker-compose.yml    PostgreSQL 16 y Mailpit
│   └── web/                      Frontend (paquete independiente)
│       ├── src/
│       │   ├── landing/          portada pública (catálogo, planes, reserva previa)
│       │   ├── areas/            AreaCliente · AreaPersonal · AreaAdmin
│       │   ├── pages/            auth, cliente, personal, admin, legal, perfil
│       │   ├── components/ lib/  kit de UI, cliente de la API, tema, PWA
│       │   └── styles/           tokens y hojas por área
│       └── e2e/                  pruebas Playwright
├── docs/                         informes de diseño, sistema de UI, portada y capturas (img/)
├── .github/workflows/            ci.yml · recordatorios.yml · supabase-keepalive.yml
├── DEPLOYMENT.md                 despliegue a producción (Render + Supabase)
├── DESIGN.md                     sistema de diseño (tokens)
└── PRODUCT.md                    producto, usuarios y principios
```

Cada app tiene su propio `package-lock.json` (sin workspaces), de modo que cada servicio se despliega con su *Root Directory*.

## Seguridad

- **Contraseñas** solo como hash bcrypt (`bcryptjs`, coste 10 por defecto); ninguna respuesta devuelve el hash. Una contraseña **nueva** (registro, cambio, restablecer, activación) lleva de **8 a 15 caracteres, una letra y un número**; la regla vive en `apps/api/src/utils/politicaContrasena.js` y la web tiene una copia que una prueba mantiene igual. El inicio de sesión acepta hasta 72 para no dejar fuera cuentas anteriores.
- **JWT** con expiración configurable y **versión de sesión**: cambiar o restablecer la contraseña, o desactivar al usuario, invalida los tokens anteriores.
- **Tokens de un solo uso** (recuperación y activación) guardados solo como hash SHA-256, con caducidad.
- **Autorización por rol y por propiedad** del recurso, siempre en el servidor; los recursos ajenos responden 404.
- **PostgreSQL con RLS «deny-all»** en todas las tablas (la API REST automática de Supabase no ve datos); la API usa un rol de aplicación de mínimo privilegio y SSL verificado con la CA del proveedor.
- **Cabeceras y CSP**: `helmet` en la API (CSP `default-src 'none'`, HSTS); la web declara una CSP estricta (`style-src 'self'`, fuentes autoalojadas).
- **Límites de intentos**: 300 peticiones por 15 min por IP en general, 10 por 15 min en autenticación, 5 por 15 min para reenviar la activación y 10 por 15 min para crear o responder una solicitud de «Necesito ayuda».
- **Validación zod estricta** (rechaza campos desconocidos), cuerpo ≤ 100 KB y SQL siempre parametrizado.
- **Webhook de Wompi** con firma verificada e idempotente.
- **Consentimientos versionados y auditables** (Ley 1581 de 2012), con retiro del consentimiento de datos de la mascota.
- **Producción endurecida**: la API se niega a arrancar con un `JWT_SECRET` débil, CORS con `*` o la pasarela simulada.
- **Secretos fuera del repositorio**: todo va en variables de entorno de Render y secretos de GitHub Actions.

Más detalle en [`apps/api/SECURITY.md`](./apps/api/SECURITY.md) y en la constitución de la API.

## Accesibilidad y rendimiento

- **Accesibilidad**: el objetivo es WCAG 2.2 AA: contraste 4,5:1, foco visible, objetivos táctiles de 44 px, navegación completa por teclado, `prefers-reduced-motion` respetado y el color nunca como único portador de significado. Pendiente: validación con lector de pantalla y dispositivo real.
- **Rendimiento**: la portada carga el catálogo real con respaldo estático, aplaza el WebGL y el scroll con inercia a pantallas anchas y movimiento permitido, y la PWA cachea solo la aplicación. Las mediciones de Lighthouse (con su metodología y los cambios probados uno a uno) están en [`docs/PORTADA_EDITORIAL.md`](./docs/PORTADA_EDITORIAL.md#rendimiento).

## Pruebas y CI

| Suite | Herramienta | Alcance | Cantidad |
|---|---|---|---|
| API | Vitest + Supertest | Aceptación por funcionalidad, seguridad (incluida la RLS de cada tabla), pagos, devoluciones, notificaciones, sesiones, finanzas, «Necesito ayuda» | Los que dé `npx vitest list` en `apps/api` (el número cambia con cada PR: no se repite aquí) |
| E2E | Playwright (Chromium; perfil móvil para registro, cliente y recuperación) | Registro y activación con correo real (Mailpit), sesión por rol, agendar, pagar, «en camino», modo oscuro, recuperación, foto de perfil, finanzas, «Necesito ayuda» | Los que dé `npx playwright test --list` en `apps/web` |

El workflow [`ci.yml`](./.github/workflows/ci.yml) corre en cada pull request y en cada push a `main`:

| Job | Qué hace |
|---|---|
| `docs` | `node .github/scripts/validar-docs.mjs`: encabezados de los artículos, enlaces, códigos de error sin documentar y datos internos en páginas públicas (y sus pruebas) |
| `api` | `npm ci`, `npm audit --omit=dev --audit-level=high` y `npm test` contra PostgreSQL 16 |
| `web` | `npm ci`, `oxlint` y `npm run build` (`tsc -b` + `vite build`) |
| `e2e` | PostgreSQL 16 y Mailpit como servicios, Chromium de Playwright en caché y `npm run e2e`; sube el informe si falla |

`npm test` recrea el esquema de la base y se niega a correr contra bases remotas.

## Puesta en marcha local

Requisitos: Node.js 22 y Docker (para PostgreSQL 16 y Mailpit).

```bash
# 1. Base de datos y buzón de correo de pruebas
cd apps/api
docker compose up -d            # PostgreSQL :5432 y Mailpit (SMTP :1025, interfaz :8025)

# 2. API  →  http://localhost:3000/api/v1
npm ci
cp .env.example .env            # pagos simulados por defecto; ajusta SMTP si quieres ver los correos
npm run db:migrate              # aplica las migraciones 001 a 017
npm run db:seed                 # datos de demostración (solo base local)
npm run dev

# 3. Web  →  http://localhost:5173   (en otra terminal)
cd apps/web
npm ci
cp .env.example .env            # VITE_API_URL=http://localhost:3000/api/v1
npm run dev
```

`npm run db:reset` recrea el esquema y vuelve a cargar los datos de demostración. Para ver los correos
en Mailpit, descomenta en `apps/api/.env` `SMTP_HOST=localhost` y `SMTP_PORT=1025` y abre <http://localhost:8025>;
sin SMTP, en desarrollo los correos se escriben en `apps/api/.mail-outbox/`.

**Cuentas de demostración** (solo desarrollo; las crea el seed y figuran en [`apps/api/README.md`](./apps/api/README.md); no existen en producción):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@petcare360.co` | `Admin123*` |
| Cliente | `cliente@demo.co` | `Cliente123*` |
| Personal (veterinario) | `carlos.vet@vetsur.co` | `Personal123*` |
| Personal (estilista) | `diana.estetica@vetsur.co` | `Personal123*` |

**Pruebas**

```bash
cd apps/api && npm test                 # API (recrea el esquema; solo base local)
cd apps/web && npm run e2e:install      # una vez: descarga Chromium
cd apps/web && npm run e2e              # E2E (levanta su propia pila aislada; requiere Docker)
cd apps/web && npm run lint && npm run build
```

## Variables de entorno

Lista corta de las principales. La referencia completa está en
[`apps/api/.env.example`](./apps/api/.env.example) y [`apps/web/.env.example`](./apps/web/.env.example), y las de producción en [`DEPLOYMENT.md`](./DEPLOYMENT.md).
Nunca se versionan valores secretos.

| Variable | App | Para qué sirve |
|---|---|---|
| `DATABASE_URL` | API | Conexión a PostgreSQL (en producción, con el rol `petcare_app`) |
| `DATABASE_CA_CERT` | API | Certificado CA de la base remota (SSL siempre verificado) |
| `JWT_SECRET`, `JWT_EXPIRES` | API | Firma y vigencia de la sesión (≥ 32 caracteres en producción) |
| `CORS_ORIGIN` | API | Lista blanca de orígenes (nunca `*` en producción) |
| `APP_URL` | API | URL pública de la web: enlaces de los correos y retorno de Wompi |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | API | Correo saliente (Brevo; Mailpit en local) |
| `GOOGLE_CLIENT_ID` | API y web (`VITE_GOOGLE_CLIENT_ID`) | «Continuar con Google» (opcional) |
| `PAGOS_PROVEEDOR` | API | `simulada` (solo desarrollo) o `wompi` |
| `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET` | API | Llaves de Wompi (obligatorias con `wompi`) |
| `CRON_SECRET` | API y GitHub Actions | Protege `POST /internal/recordatorios` |
| `PAGOS_EXPIRA_MIN`, `CITA_CANCELAR_ANTELACION_MIN`, `CITA_REPROGRAMAR_ANTELACION_MIN`, `CITA_NO_ATENDIDA_ESPERA_MIN`, `POLITICA_NO_ATENDIDA_ACTIVA` | API | Reglas de negocio ajustables |
| `CIUDADES_COBERTURA` (defecto `Pasto`), `CITA_ANTELACION_MIN` (`120`), `CITA_TRASLADO_MIN` (`30`) | API | Cobertura por ciudad, anticipación mínima y traslado entre visitas (QA PR B); la web los lee de `GET /api/v1/configuracion` |
| `EMPRESA_RAZON_SOCIAL`, `EMPRESA_NIT`, `EMPRESA_DIRECCION`, `EMPRESA_CORREO_CONTACTO` | API | Pie legal de los correos (opcional) |
| `VITE_API_URL` | Web | URL base de la API, incluido `/api/v1` (el build falla si falta) |

## API: resumen de endpoints

Base: `/api/v1`. Salud: `GET /health` (siempre 200; incluye `migraciones_pendientes`, la cantidad de migraciones sin aplicar: `0` = al día, `null` = no comprobada). El contrato completo, con errores y transiciones, está en
[`apps/api/specs/api-contract.md`](./apps/api/specs/api-contract.md).

| Módulo | Rutas | Quién |
|---|---|---|
| Autenticación | `POST /auth/register`, `/auth/login`, `/auth/activar`, `/auth/reenviar-activacion`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/google`, `/auth/google/registro`; `GET`/`PATCH /auth/me` | Públicas, salvo `/auth/me` |
| Perfil | `GET /perfil`, `GET`/`POST`/`DELETE /perfil/foto`, `PATCH /perfil/preferencias`, `POST /perfil/contrasena`, `GET /perfil/mis-datos` | Sesión (cualquier rol) |
| Consentimientos | `GET`/`POST /consentimientos`, `DELETE /consentimientos/:tipo` | Sesión |
| Configuración | `GET /configuracion` (ciudades de cobertura, anticipación y traslado) | Pública |
| Mascotas | `POST`/`GET /mascotas`, `GET`/`PATCH`/`DELETE /mascotas/:id`, `GET /mascotas/:id/historial`, `GET /mascotas/vacunas-pendientes`, `GET /mascotas/buscar` | Cliente (dueño); historial también Personal y Administrador; `buscar`, Administrador |
| Catálogo | `GET /catalogo/publico`; `GET /planes`, `/planes/:id`, `/servicios`; `POST`/`PATCH /planes`, `/servicios` | Público / sesión / Administrador (escritura) |
| Suscripciones | `GET /suscripciones` | Cliente |
| Pagos | `POST /pagos/checkout`, `/pagos/checkout-cita`, `/pagos/:referencia/checkout` (retomar un pago sin terminar); `GET /pagos`, `/pagos/:referencia`; `POST /pagos/webhook/wompi`; `POST /pagos/:referencia/simular` (solo desarrollo) | Cliente; el webhook es público con firma |
| Citas | `GET /citas/disponibilidad`, `/citas/historial`, `/citas/politicas`; `POST`/`GET /citas`, `GET /citas/:id`; `PATCH /citas/:id/estado`, `/reprogramar`, `/no-atendida`, `/extender-plan`, `/profesional`; `GET /citas/:id/profesionales`; `POST /citas/:id/en-camino`, `/no-puedo`, `/retirar-aviso`, `/tratamiento`, `/calificacion` | Según rol |
| Personal | `GET`/`POST /personal`, `GET /personal/calificaciones`, `PATCH /personal/:id` (también `porcentaje_pago`), `POST /personal/:id/reenviar-activacion`, `/restablecer-contrasena` | Administrador |
| Devoluciones | `GET /devoluciones`, `/devoluciones/resumen`; `PATCH /devoluciones/:id/devuelta`; `POST /devoluciones/:id/reintentar` | Administrador |
| «Necesito ayuda» | `GET /ayuda/resumen`; `GET`/`POST /ayuda/solicitudes`, `GET /ayuda/solicitudes/:id`; `POST /ayuda/solicitudes/:id/mensajes`, `/visto`, `/cerrar`, `/reabrir` | Cliente y Personal (las suyas); el Administrador atiende todas |
| Finanzas | `GET /finanzas/resumen`, `/movimientos`, `/movimientos.csv`, `/planes`, `/profesionales`, `/profesionales/:id`, `/liquidaciones`; `POST /finanzas/liquidaciones` | Administrador |
| Interno | `POST /internal/recordatorios` | Cron, con `CRON_SECRET` |

## Documentación

| Documento | Contenido |
|---|---|
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Despliegue a producción: Supabase, Render, GitHub Actions, Wompi, catálogo oficial y límites del plan gratuito |
| [`PRODUCT.md`](./PRODUCT.md) | Usuarios, propósito, contexto de operación y principios del producto |
| [`DESIGN.md`](./DESIGN.md) | Sistema de diseño (tokens, tipografía, componentes) |
| [`apps/api/README.md`](./apps/api/README.md) | Guía de la API |
| [`apps/api/specs/`](./apps/api/specs) | Constitución, visión general, modelo de datos, contrato REST, plan, tareas y [specs por funcionalidad](./apps/api/specs/features) |
| [`apps/api/SECURITY.md`](./apps/api/SECURITY.md) | Medidas de seguridad y configuración segura |
| [`PROGRESO.md`](./PROGRESO.md) | Estado de cada PR, decisiones del propietario y estado real de producción |
| [`docs/PLAN_DOCUMENTACION.md`](./docs/PLAN_DOCUMENTACION.md) | Secuencia D1 a D5 para ordenar la documentación y preparar un asistente con IA |
| [`docs/conocimiento/`](./docs/conocimiento/README.md) | Base de conocimiento para clientes, profesionales, administración y soporte: cómo se escribe, glosario y carpetas por audiencia |
| [`docs/legal/`](./docs/legal) | Propuesta de política de «Necesito ayuda» para el abogado |
| [`apps/web/e2e/README.md`](./apps/web/e2e/README.md) | Pruebas E2E, aislamiento y cómo ejecutarlas |
| [`docs/UI_SISTEMA.md`](./docs/UI_SISTEMA.md) | Qué componente de la interfaz usar para cada necesidad |
| [`docs/PORTADA_EDITORIAL.md`](./docs/PORTADA_EDITORIAL.md) | Portada pública: identidad, planes, librerías, fotos y rendimiento |
| [`docs/INFORME_SKILLS_DISENO.md`](./docs/INFORME_SKILLS_DISENO.md) | Auditoría de las herramientas de diseño de terceros |

## Cómo se trabaja en el proyecto

- **Spec-driven development**: constitución, spec, plan, tareas y recién entonces el código; ningún endpoint se implementa sin un spec que lo describa.
- **Rama, pull request y CI**: nunca se hace push directo a `main`. Cada cambio va en su rama, se abre un pull request y se integra solo con el CI en verde.
- **Migraciones nuevas, nunca edición destructiva**: cada cambio al esquema es un archivo SQL nuevo, aditivo e idempotente, con RLS activado en toda tabla nueva.
- **Un solo sistema de diseño**: la interfaz usa únicamente tokens de [`DESIGN.md`](./DESIGN.md) y los componentes de [`docs/UI_SISTEMA.md`](./docs/UI_SISTEMA.md).
- Proyecto de origen académico (Gerencia de Proyectos Informáticos, Politécnico Grancolombiano, subgrupo 7), llevado a una implementación real.

## Créditos y licencias de terceros

- **Fotografías de la portada**: CC0 1.0, de rawpixel, Sabri Tuzcu, Matt Bango y Andrew Branch; fuentes y enlaces en [`apps/web/src/landing/img/FUENTES.txt`](./apps/web/src/landing/img/FUENTES.txt). Son imágenes de referencia, no muestran clientes ni personal de PETCARE 360°.
- **Tipografías**: Bricolage Grotesque e Inter, autoalojadas con `@fontsource-variable` (licencia OFL).
- **Base UI** (MIT), **lenis** (MIT) y **Paper Shaders** (Apache-2.0): detalle de decisiones en [`docs/PORTADA_EDITORIAL.md`](./docs/PORTADA_EDITORIAL.md).
- Las capturas de este README muestran datos de demostración.

**Licencia del proyecto**: el repositorio no incluye un archivo `LICENSE`, por lo que no se ha declarado una licencia de uso.
