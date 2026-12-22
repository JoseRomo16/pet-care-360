/* Fija el tema antes del primer pintado (sin parpadeo). Archivo externo: compatible con CSP script-src 'self'.
   Misma lógica que src/lib/tema.ts (clave y colores de la barra del navegador). */
(function () {
  var d = document.documentElement;
  var pref = 'sistema';
  try { var g = localStorage.getItem('pc-tema'); if (g === 'claro' || g === 'oscuro' || g === 'sistema') pref = g; } catch {}
  var oscuro = pref === 'oscuro' || (pref === 'sistema' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  d.setAttribute('data-tema', oscuro ? 'oscuro' : 'claro');
  d.style.colorScheme = oscuro ? 'dark' : 'light';
  var m = document.querySelector('meta[name="theme-color"]:not([media])');
  if (m) m.setAttribute('content', oscuro ? '#0F2B24' : '#0B3B32');
})();
