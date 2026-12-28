// Teclado → intención de control. Usa event.code: no depende del idioma del teclado.
const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const GAME_KEYS = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, 'Space']);

export function createInput({ onReset }) {
  const down = new Set();
  const state = { throttle: 0, steer: 0, brake: false };
  const axis = (pos, neg) => Number(pos.some((k) => down.has(k))) - Number(neg.some((k) => down.has(k)));

  function refresh() {
    state.throttle = axis(FORWARD, BACK);
    state.steer = axis(LEFT, RIGHT);
    state.brake = down.has('Space');
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // no robar atajos del navegador
    if (e.code === 'KeyR' && !e.repeat) onReset();
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault(); // evita el scroll con flechas y espacio
    down.add(e.code);
    refresh();
  });
  addEventListener('keyup', (e) => {
    down.delete(e.code);
    refresh();
  });
  // Al perder el foco no llega keyup: soltar todo para no dejar teclas atascadas.
  addEventListener('blur', () => {
    down.clear();
    refresh();
  });

  return state;
}
