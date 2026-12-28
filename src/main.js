import { FIXED_DT, LOBBY } from './config.js';
import { createBoat, forwardSpeed, stepBoat } from './boat.js';
import { CameraController } from './fishing/CameraController.js';
import { createFishingMode } from './fishing/FishingMode.js';
import { createInput } from './input.js';
import { createSound } from './audio/sound.js';
import { createMenu } from './menu.js';
import { createLogbook } from './profile/logbook.js';
import { createProfile } from './profile/profile.js';
import { createTouchControls } from './touch.js';
import { openContext } from './visual/context.js';
import { createPresentation } from './visual/index.js';
import { createWildlife } from './wildlife/index.js';

const MAX_FRAME = 0.1; // s: tras una pausa larga no intenta recuperar todo el tiempo

const rig = new CameraController();
const boat = createBoat();
const previous = createBoat();
const pose = { x: 0, z: 0, heading: 0 };
const IDLE = Object.freeze({ throttle: 0, steer: 0, brake: false });
const sound = createSound(document.getElementById('music'));
let storage = null;
try { storage = localStorage; } catch { /* navegación privada: el perfil no se guarda */ }
const profile = createProfile(storage);
const logbook = createLogbook({
  panel: document.getElementById('logbook'),
  openers: [document.getElementById('awards'), document.getElementById('menu-awards')],
  profile,
});

/** Apunta el pez en el perfil y devuelve la línea que se añade a su ficha. */
function onCatch(fish) {
  const { first, record, caught, total } = profile.record(fish);
  logbook.refresh();
  if (first) sound.award();
  if (first && caught === total) return `¡Leyenda de Golfito! Las ${total} especies`;
  if (first) return `Logro nuevo: ${caught} de ${total} especies`;
  return record ? 'Tu récord de esta especie' : '';
}

const menu = createMenu({
  panel: document.getElementById('menu'),
  play: document.getElementById('play'),
  onPlay() {
    rig.leaveMenu();
    sound.start();
  },
});

let fishing = null;
const input = createInput({
  onReset() {
    Object.assign(boat, createBoat());
    Object.assign(previous, boat);
    fishing?.cancel(); // aún cargando: no hay pesca que cancelar
    rig.snap(boat);
  },
});

/** Anuncia el paso de la carga y deja que se pinte antes de seguir. */
function stage(text) {
  window.gameStage?.(text);
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 150); // en segundo plano no hay fotogramas
  });
}

// Dentro de una función y no con await suelto en el módulo: Safari no avisa de los errores
// que ocurren ahí (bugs.webkit.org 258662) y la carga parecía atascada.
async function run() {
  await stage('los gráficos');
  const { canvas, gl } = await openContext(document.getElementById('game'));
  await stage('la escena');
  const view = createPresentation({
    canvas,
    gl,
    qualityPanel: document.getElementById('quality'),
    lobby: LOBBY,
    camera: rig.camera,
  });
  await stage('la caña');
  fishing = createFishingMode({
    canvas,
    hud: {
      help: document.getElementById('help'),
      tension: document.getElementById('tension'),
      notice: document.getElementById('notice'),
    },
    rig,
    view,
    sound,
    onCatch,
  });
  const wildlife = createWildlife({ view, lobby: LOBBY, memory: profile.wild, sound, announce: fishing.announce });
  const touch = createTouchControls(document.getElementById('touch'), {
    onFish: fishing.toggle,
    onActive: fishing.useTouchHelp,
  });
  const intent = { throttle: 0, steer: 0, brake: false };
  rig.snap(boat);
  await view.prepare(stage);

  const stats = document.getElementById('stats');
  let statsTime = 0;
  let statsFrames = 0;
  function updateStats(elapsed) {
    statsTime += elapsed;
    statsFrames++;
    if (statsTime < 0.25) return;
    const speed = forwardSpeed(boat);
    const fps = Math.round(statsFrames / statsTime);
    stats.textContent = `${fps} FPS\n${(Math.abs(speed) < 0.05 ? 0 : speed).toFixed(1)} m/s`;
    statsTime = 0;
    statsFrames = 0;
  }

  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.max(0, (now - last) / 1000);
    const dt = Math.min(elapsed, MAX_FRAME);
    last = now;

    touch.setFishing(rig.firstPerson);
    const control = menu.open || logbook.open ? IDLE : fishing.control(touch.merge(input, intent));

    // Física a paso fijo: se comporta igual a 30, 60 o 144 Hz.
    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      Object.assign(previous, boat);
      stepBoat(boat, control, LOBBY, FIXED_DT);
      accumulator -= FIXED_DT;
    }

    // Interpolar entre los dos últimos pasos elimina el micro-tirón visual.
    const t = accumulator / FIXED_DT;
    pose.x = previous.x + (boat.x - previous.x) * t;
    pose.z = previous.z + (boat.z - previous.z) * t;
    pose.heading = previous.heading + (boat.heading - previous.heading) * t;

    wildlife.update(dt, { time: view.time, playing: !menu.open, raining: view.raining, boat: pose, camera: rig.camera });
    view.render(pose, boat, control, dt, elapsed, (hull) => fishing.update(hull, pose, dt));
    sound.ambience(forwardSpeed(boat), view.raining, wildlife.menace);
    // iOS puede parar la gráfica sin avisar: se seguiría «dibujando» sobre una pantalla vacía.
    if (window.gameFrames === 5) {
      if (view.visible()) {
        window.gameReady = true;
        menu.ready();
      } else window.gameFailed?.('gráficos cortados sin aviso');
    }
    updateStats(elapsed);
    window.gameFrames = (window.gameFrames ?? 0) + 1; // index.html vigila que avance
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
run().catch((error) => setTimeout(() => { throw error; })); // llega a index.html como un error normal
