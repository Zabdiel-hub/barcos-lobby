// Botones de arriba a la derecha: calidad de imagen y pantalla completa.
// El mapa, los logros y la música los manejan sus propios módulos.
import { setIcon } from './icons.js';

export function createToolbar({ settings, quality, full, isTouch }) {
  setIcon(settings, 'quality', 'Calidad de imagen (1, 2, 3)');
  function show(on) {
    quality.hidden = !on;
    settings.setAttribute('aria-expanded', String(on));
  }
  settings.addEventListener('click', () => {
    settings.blur(); // que Espacio siga siendo el freno
    show(quality.hidden);
  });
  quality.addEventListener('click', () => show(false));
  addEventListener('pointerdown', (e) => {
    if (!quality.hidden && !quality.contains(e.target) && !settings.contains(e.target)) show(false);
  }, true);

  if (!document.fullscreenEnabled) return; // iPhone no lo permite: allí no se muestra
  setIcon(full, 'full', 'Pantalla completa');
  full.hidden = false;
  full.addEventListener('click', async () => {
    full.blur();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        if (isTouch()) await screen.orientation?.lock?.('landscape');
      }
    } catch { /* sin permiso o sin giro automático: se juega igual */ }
  });
}
