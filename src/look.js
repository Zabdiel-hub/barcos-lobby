// Mirar alrededor mientras se navega: arrastrar con el ratón o con un dedo gira la cámara.
// Solo cambia la vista; el timón y la física no se enteran.
export const DRIVE_LOOK = {
  turn: 4.2,        // rad que gira arrastrando todo el lado corto de la pantalla
  tilt: 2.0,        // rad, lo mismo en vertical
  low: -0.36,       // rad: cámara casi a ras de agua, mirando hacia los cerros
  high: 0.65,       // rad: cámara alta
  lag: 14,          // 1/s: suavidad del giro
  wait: 2.5,        // s sin tocar, navegando, antes de volver detrás del barco
  back: 1.6,        // 1/s: rapidez con la que vuelve
  moving: 0.4,      // m/s: con el barco más lento, la vista se queda donde está
};

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createLook(settings = DRIVE_LOOK) {
  const target = { yaw: 0, pitch: 0 };
  let idle = 0;
  let calm = 0; // s de giro lento tras aim()
  const look = {
    yaw: 0,   // + = hacia la izquierda, como el rumbo
    pitch: 0, // + = cámara más alta
    held: false,
    /** dx, dy: arrastre como fracción del lado corto de la pantalla. */
    drag(dx, dy) {
      calm = 0;
      target.yaw -= dx * settings.turn;
      target.pitch = clamp(target.pitch + dy * settings.tilt, settings.low, settings.high);
      idle = 0;
    },
    /** Gira despacio hasta un punto de vista; el jugador puede seguir arrastrando. */
    aim(yaw, pitch) {
      look.yaw -= Math.round(look.yaw / TAU) * TAU;
      target.yaw = yaw;
      target.pitch = clamp(pitch, settings.low, settings.high);
      idle = 0;
      calm = 2;
    },
    reset() {
      look.yaw = look.pitch = target.yaw = target.pitch = idle = calm = 0;
      look.held = false;
    },
    /** recenter: vuelve ya, sin esperar (al ponerse a pescar). */
    update(dt, speed, recenter = false) {
      idle = look.held ? 0 : idle + dt;
      if (recenter || (idle > settings.wait && Math.abs(speed) > settings.moving)) {
        const turns = Math.round(target.yaw / TAU) * TAU; // vuelve por el lado más corto
        target.yaw -= turns;
        look.yaw -= turns;
        const keep = Math.exp(-(recenter ? 5 : settings.back) * dt);
        target.yaw *= keep;
        target.pitch *= keep;
      }
      calm = Math.max(0, calm - dt);
      const k = 1 - Math.exp(-(calm > 0 ? 3 : settings.lag) * dt);
      look.yaw += (target.yaw - look.yaw) * k;
      look.pitch += (target.pitch - look.pitch) * k;
    },
  };
  return look;
}

/** Une el arrastre sobre el juego con la vista. El dedo de la palanca no cuenta: es otro elemento. */
export function bindLook(canvas, look, enabled) {
  let pointer = null;
  let x = 0;
  let y = 0;
  function stop() {
    pointer = null;
    look.held = false;
    canvas.classList.remove('looking');
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (pointer !== null || !enabled()) return;
    pointer = e.pointerId;
    x = e.clientX;
    y = e.clientY;
    look.held = true;
    canvas.classList.add('looking');
    try { canvas.setPointerCapture(pointer); } catch { /* el dedo ya se levantó */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    if (!enabled()) { stop(); return; }
    const size = Math.min(innerWidth, innerHeight);
    look.drag((e.clientX - x) / size, (e.clientY - y) / size);
    x = e.clientX;
    y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => { if (e.pointerId === pointer) stop(); });
  }
  addEventListener('blur', stop);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // también vale el botón derecho
}
