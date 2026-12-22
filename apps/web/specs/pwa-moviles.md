# PWA y móviles reales — guía de prueba

Qué se verificó sin teléfono (emulación de Chromium + Lighthouse) y qué **solo** se puede comprobar en un aparato.
La instalación y el service worker exigen **HTTPS o `localhost`**: por `http://192.168.x.x` la app funciona (diseño, teclado, cámara)
pero no se instala.

## 1. Cómo llevar la app a tu teléfono

`npm run preview:lan` (en `apps/web`) compila con `VITE_API_URL=/api/v1`, sirve `dist/` con **las mismas cabeceras y CSP de `vercel.json`**
y reenvía `/api/*` a la API local (`http://localhost:3000`). Así app y API salen por un solo puerto: sin CORS y con un único túnel.
Requisitos: la API corriendo (`npm run dev` en `apps/api`) y el teléfono en la misma red Wi-Fi.
Opciones: `-- --port 4176`, `-- --no-build`, `-- --api http://localhost:3000`.

### Opción A — Túnel HTTPS con cloudflared (gratis, sin cuenta) · sirve para iPhone y Android
1. Instala: `winget install --id Cloudflare.cloudflared` (reabre la terminal).
2. Terminal 1: `cd apps/web` → `npm run preview:lan`.
3. Terminal 2: `cloudflared tunnel --url http://localhost:4173`.
4. Copia la URL `https://<algo>.trycloudflare.com` que imprime y ábrela en el teléfono. Es HTTPS real: se puede instalar y el service worker funciona.
5. La URL cambia en cada ejecución; cierra el túnel (Ctrl+C) al terminar: cualquiera con el enlace puede abrir tu API de desarrollo (datos demo).

### Opción B — Reenvío de puertos de Chrome (solo Android + USB, gratis)
1. En el Android: Ajustes › Acerca del teléfono › toca 7 veces «Número de compilación»; luego Opciones de desarrollador › **Depuración por USB**.
2. Conecta por USB y acepta la huella RSA. En Chrome del PC abre `chrome://inspect/#devices`, marca **Discover USB devices**.
3. **Port forwarding…** › agrega `4173` → `localhost:4173` › **Enable port forwarding**.
4. En Chrome del teléfono abre `http://localhost:4173`. Para el teléfono eso es «localhost» = contexto seguro: instalable y con service worker. Puedes inspeccionar la app desde `chrome://inspect` (consola, Application › Manifest / Service Workers).

### Opción C — Solo diseño por Wi-Fi
`http://<IP-de-tu-PC>:4173` (la IP aparece al iniciar el script). Abre el puerto 4173 en el Firewall de Windows si pregunta. Sin instalación ni offline.

## 2. Lista de prueba en el teléfono

Marca cada punto. «Aquí» = ya probado en emulación (ver §3); sigue siendo necesario confirmar en el aparato.

### Android (Chrome)
- [ ] **Instalar**: en `Perfil › Instalar la app` aparece «Instalar app» → diálogo del sistema → ícono en el cajón de apps con el logo (no recortado: ícono maskable).
- [ ] La app abre **sin barra del navegador**; la barra de estado es verde pino; el arranque muestra el ícono sobre verde (sin destello blanco).
- [ ] Mantén pulsado el ícono: aparecen *Agendar cita, Mis citas, Mis mascotas, Agenda del día*. Un cliente tocando «Agenda del día» termina en su propio inicio (el rol decide).
- [ ] **Sin conexión**: modo avión → abre la app. Carga el esqueleto, aparece «Sin conexión…» y **no** se ven datos personales guardados (diseño: la API nunca se cachea). Al volver internet los datos cargan solos.
- [ ] Sesión vencida sin conexión: la app abre en «Inicia sesión» (no en blanco).
- [ ] **Actualización**: tras publicar una versión nueva, abre y cierra la app una vez; debe aparecer «Nueva versión disponible… Actualizar». «Más tarde» la oculta; «Actualizar» recarga.
- [ ] **Foto de perfil**: `Perfil › Subir foto` ofrece *Cámara* y *Galería*; toma una foto, recórtala, guarda.
- [ ] **Teclado**: en Registro y Perfil, al enfocar un campo inferior no queda tapado y la barra de pestañas se oculta mientras escribes; el botón «Crear cuenta» se alcanza.
- [ ] Teclados correctos: celular → numérico/teléfono; correo → con `@`; documento → numérico; **sin zoom** al enfocar campos.
- [ ] **Modo oscuro sigue al sistema** (Perfil › Apariencia = Sistema): cambia el tema del teléfono con la app abierta; la barra de estado cambia de tono.
- [ ] **Rotación**: gira a horizontal; sin scroll lateral, pestañas bajas visibles, contenido legible.
- [ ] Deslizar hacia abajo desde arriba (tirar para recargar) **no** recarga la app instalada en mitad de un formulario.
- [ ] Notificaciones: **no** se piden permisos (la app no usa push todavía).

### iPhone (Safari)
- [ ] iOS **no tiene** `beforeinstallprompt`: en Perfil aparecen los pasos manuales. Compartir › **Añadir a pantalla de inicio** › Añadir. (Desde iOS 16.4 también funciona desde Chrome/Edge para iOS, menú Compartir.)
- [ ] Ícono correcto en la pantalla de inicio (`apple-touch-icon` 180 px) con el nombre «PetCare 360».
- [ ] Abre sin barras de Safari; barra de estado **negra** (decisión: es la única opción legible con tema claro y oscuro sin pintar bajo la barra).
- [ ] Al abrir, hay un instante en blanco/crema: iOS no usa el splash del manifiesto y no se generaron imágenes `apple-touch-startup-image`. Es lo esperado.
- [ ] Barra de pestañas no queda bajo la **barra de inicio** (indicador de gestos) en iPhone sin botón.
- [ ] Horizontal en iPhone con muesca: contenido no queda bajo la muesca.
- [ ] Foto de perfil: la hoja ofrece *Tomar foto*, *Fototeca*; una foto HEIC se convierte a JPEG (el `accept` se limita a JPG/PNG/WebP).
- [ ] Sin conexión y modo oscuro igual que en Android. iOS borra los datos de sitios web tras ~7 días sin uso **si no está instalada**; instalada, no.
- [ ] Las **web push** solo existen en iOS 16.4+ con la app instalada: no aplica todavía.

## 3. Qué se verificó aquí y qué no

| Verificado (Chromium emulado, build de producción con la CSP de `vercel.json`) | Resultado |
|---|---|
| Lighthouse 11 PWA (móvil) sobre `localhost:4176` | **Categoría PWA 100**: manifiesto instalable, splash, barra de color (`themed-omnibox`), ícono maskable, viewport, ancho de contenido |
| Manifiesto: id, start_url `/?origen=pwa`, scope, standalone, `display_override`, íconos 192/512/maskable, categorías, shortcuts (4), capturas narrow+wide; todos los archivos responden 200 con el tipo correcto | OK |
| Service worker: solo shell (36 entradas, ~764 KiB: JS por ruta, CSS, HTML, íconos y fuentes latinas); **0 entradas de `/api/` en Cache Storage** | OK |
| Sin conexión con sesión: carga el shell, aviso «Sin conexión», datos en esqueleto | OK |
| Token vencido sin conexión → «Inicia sesión» | OK |
| Actualización: nueva versión queda en espera → aviso → «Actualizar» activa y recarga | OK (probado cambiando `sw.js`) |
| CSP: 0 violaciones; sin scripts inline (`registerSW.js`, `tema-init.js` son archivos) | OK |
| Instalación: evento simulado → «Instalar app» llama a `prompt()`; sugerencia del inicio se silencia 30 días; iOS ve los pasos manuales; modo standalone oculta todo; `/` standalone → inicio del rol o `/acceso` | OK |
| Dispositivos (iPhone SE 375×667, iPhone 15 393×852, Pixel 7 412×915, Android 360×640, tablet 768×1024, iPhone horizontal 852×393): sin scroll horizontal, campos ≥16 px, atributos `type/inputmode/autocomplete`, objetivos táctiles ≥44 px (salvo enlaces dentro de frases y el «Saltar al contenido», visible solo con teclado) | OK tras los arreglos |
| Red 4G lenta + CPU 4× (Pixel 7): registro en frío 4,6 s hasta formulario, recarga con SW 0,5 s, login → inicio 2,2 s, navegar a Agendar 0,3 s | medido |

**No verificable sin teléfono**: el diálogo real de instalación y la apariencia del ícono en el lanzador; el comportamiento real del teclado en pantalla (solo se emulan los eventos de `visualViewport`); la barra de estado negra y el comportamiento de arranque en iOS (Safari/WebKit no estaba disponible: todo se emuló con Chromium); la cámara; actualización tras un despliegue real; modo oscuro del sistema y la barra de estado.

## 4. Decisiones y límites

- **Colores del manifiesto**: no admite variantes clara/oscura. `theme_color` y `background_color` = `#0B3B32` (verde de marca): coincide con la barra superior en ambos temas y con el fondo del ícono, así el arranque en Android no destella en blanco en modo oscuro. La barra del navegador sí cambia de tono en tiempo real (`<meta name="theme-color">` lo ajusta `tema-init.js`).
- **Actualización**: `registerType: 'prompt'`. La versión nueva espera y la app avisa; **nunca recarga sola**, para no perder un formulario a medias. Si nadie pulsa, se activa al cerrar todas las pestañas/la app. (Antes decía `autoUpdate`, pero con el script de registro externo la versión nueva se quedaba esperando sin avisar a nadie.)
- **Nada de datos personales sin conexión**: el service worker no tiene rutas de API; el shell se sirve desde caché, los datos siempre vienen de la red.
- **Sin página `offline.html`**: `navigateFallback` ya entrega el shell completo de la app sin conexión (mejor que una página estática, y el login/rutas funcionan); el aviso «Sin conexión» lo pinta la propia app.
- **iOS**: sin `beforeinstallprompt` ni splash propio; instalación manual; `status-bar-style=black`.
- Extensión posible: iconos de atajos de 96 px propios, imágenes de arranque iOS, push (requiere backend).
