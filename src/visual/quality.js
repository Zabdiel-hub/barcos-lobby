// Selector de calidad (teclas 1/2/3 y botones) y resolución adaptativa.
import { isTouchDevice } from '../touch.js';
import { createScaler } from './scaler.js';
import { DEFAULT_QUALITY, QUALITY, TOUCH_QUALITY } from './settings.js';

const KEY = 'barcos.visual.3'; // subir el número si cambia el coste de los presets
const NAMES = Object.keys(QUALITY);

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

/** onQuality(preset) y onScale(0..1) aplican los cambios. */
export function createQualityControl(panel, { onQuality, onScale }) {
  const saved = load();
  let name = NAMES.includes(saved.quality) ? saved.quality : isTouchDevice() ? TOUCH_QUALITY : DEFAULT_QUALITY;
  const scales = { ...saved.sizes }; // resolución que este equipo ya demostró aguantar
  let ready = false;
  const scaler = createScaler((scale) => {
    scales[name] = Number(scale.toFixed(3));
    onScale(scale);
    refresh();
  });

  const buttons = NAMES.map((label) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => {
      button.blur(); // que Espacio siga siendo el freno
      setQuality(label);
    });
    panel.append(button);
    return button;
  });

  function refresh() {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === name)));
    try {
      localStorage.setItem(KEY, JSON.stringify({ quality: name, sizes: scales }));
    } catch { /* almacenamiento bloqueado: solo no se recuerda */ }
  }
  function setQuality(next) {
    // Volver a pulsar la calidad activa reinicia la resolución aprendida.
    if (ready && next === name) delete scales[next];
    ready = true;
    name = next;
    scaler.reset(scales[name]);
    onScale(scaler.scale);
    onQuality(QUALITY[name]);
    refresh();
  }

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (i >= 0) setQuality(NAMES[i]);
  });

  setQuality(name);

  return {
    /** Ajusta la resolución a lo que aguanta el equipo. */
    sample(elapsed) { if (!document.hidden) scaler.sample(elapsed); },
  };
}
