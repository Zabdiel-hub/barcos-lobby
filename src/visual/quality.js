// Selector de calidad (teclas 1/2/3 y botones) y resolución adaptativa.
import { isTouchDevice } from '../touch.js';
import { DEFAULT_QUALITY, QUALITY, TOUCH_QUALITY } from './settings.js';

const KEY = 'barcos.visual.3'; // subir el número si cambia el coste de los presets
const NAMES = Object.keys(QUALITY);
const SLOW = 1 / 54; // s por fotograma a partir de los que se baja resolución
const MIN_SCALE = 0.55;
const WINDOW = 0.6; // s de medición antes de decidir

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
  const scales = { ...saved.scales }; // resolución que este equipo ya demostró aguantar
  let scale = 1;
  let time = 0;
  let frames = 0;
  let slowWindows = 0;
  let ready = false;
  let grace = 2; // s ignorados tras un cambio: compilar shaders da tirones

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
      localStorage.setItem(KEY, JSON.stringify({ quality: name, scales }));
    } catch { /* almacenamiento bloqueado: solo no se recuerda */ }
  }
  function setQuality(next) {
    // Volver a pulsar la calidad activa reinicia la resolución aprendida.
    if (ready && next === name) delete scales[next];
    ready = true;
    name = next;
    scale = Math.min(1, Math.max(MIN_SCALE, Number(scales[name]) || 1));
    time = frames = slowWindows = 0;
    grace = 2;
    onScale(scale);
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
    /** Baja la resolución si el equipo no llega a 60 FPS de forma sostenida. */
    sample(elapsed) {
      if (document.hidden || elapsed > 0.2) return;
      if (grace > 0) {
        grace -= elapsed;
        return;
      }
      time += elapsed;
      frames++;
      if (time < WINDOW) return;
      const average = time / frames;
      // Dos ventanas lentas seguidas: un tirón suelto (carga, otra app) no cuenta.
      slowWindows = average > SLOW ? slowWindows + 1 : 0;
      if (slowWindows >= 2 && scale > MIN_SCALE) {
        slowWindows = 0;
        // El coste va con el área: la raíz lleva casi directo al tamaño correcto.
        const factor = Math.min(0.93, Math.max(0.7, Math.sqrt(1 / 60 / average)));
        scale = Math.max(MIN_SCALE, scale * factor);
        scales[name] = Number(scale.toFixed(3));
        grace = 0.3;
        onScale(scale);
        refresh();
      }
      time = frames = 0;
    },
  };
}
