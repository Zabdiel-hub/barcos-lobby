// Mandos táctiles: palanca, freno, pescar y pantalla completa. Producen la misma
// intención que el teclado (src/input.js), así que la física no distingue de dónde viene.
const RADIUS = 48;     // px que recorre la palanca
const DEAD_ZONE = 0.14;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const shape = (v) => (Math.abs(v) < DEAD_ZONE ? 0 : (v - Math.sign(v) * DEAD_ZONE) / (1 - DEAD_ZONE));

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;

export function createTouchControls(panel, { onFish, onActive }) {
  const state = { throttle: 0, steer: 0, brake: false };
  const make = (tag, className, text = '') => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    panel.append(element);
    return element;
  };
  const stick = make('div', 'stick');
  const knob = document.createElement('i');
  stick.append(knob);
  const brake = make('button', 'brake', 'Freno');
  const fish = make('button', 'fish', 'Pescar');

  let active = false;
  function activate() {
    if (active) return;
    active = true;
    document.body.classList.add('touch');
    onActive();
  }
  if (isTouchDevice()) activate();
  // Portátiles con pantalla táctil: aparecen con el primer toque.
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') activate(); }, true);

  let finger = null;
  function move(e) {
    const box = stick.getBoundingClientRect();
    let x = (e.clientX - box.left - box.width / 2) / RADIUS;
    let y = (e.clientY - box.top - box.height / 2) / RADIUS;
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    knob.style.transform = `translate(${x * RADIUS}px, ${y * RADIUS}px)`;
    state.steer = clamp(-shape(x) * 1.15, -1, 1); // + = izquierda, como el teclado
    state.throttle = clamp(-shape(y) * 1.15, -1, 1);
  }
  function center() {
    finger = null;
    knob.style.transform = '';
    state.steer = state.throttle = 0;
  }
  stick.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    finger = e.pointerId;
    stick.setPointerCapture(finger);
    move(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === finger) move(e); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, (e) => { if (e.pointerId === finger) center(); });
  }

  const hold = (on) => () => {
    state.brake = on;
    brake.classList.toggle('on', on);
  };
  brake.addEventListener('pointerdown', (e) => {
    brake.setPointerCapture(e.pointerId);
    hold(true)();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) brake.addEventListener(type, hold(false));
  fish.addEventListener('click', () => {
    fish.blur();
    onFish();
  });
  addEventListener('blur', () => {
    center();
    hold(false)();
  });
  panel.addEventListener('contextmenu', (e) => e.preventDefault()); // pulsación larga

  if (document.fullscreenEnabled) { // iPhone no lo permite: allí no se muestra
    make('button', 'full', 'Pantalla completa').addEventListener('click', async (e) => {
      e.currentTarget.blur();
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
          await screen.orientation?.lock?.('landscape');
        }
      } catch { /* sin permiso o sin giro automático: se juega igual */ }
    });
  }

  let fishing = false;
  return {
    get active() { return active; },
    /** Suma teclado y táctil en `out`. */
    merge(keyboard, out) {
      out.throttle = clamp(keyboard.throttle + state.throttle, -1, 1);
      out.steer = clamp(keyboard.steer + state.steer, -1, 1);
      out.brake = keyboard.brake || state.brake;
      return out;
    },
    /** Pescando solo queda el botón para volver al timón. */
    setFishing(on) {
      if (on === fishing) return;
      fishing = on;
      panel.classList.toggle('fishing', on);
      fish.textContent = on ? 'Timón' : 'Pescar';
      center();
      hold(false)();
    },
  };
}
