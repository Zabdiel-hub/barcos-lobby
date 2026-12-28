import { FIXED_DT, LOBBY } from './config.js';
import { createBoat, forwardSpeed, stepBoat } from './boat.js';
import { CameraController } from './fishing/CameraController.js';
import { createFishingMode } from './fishing/FishingMode.js';
import { createInput } from './input.js';
import { createSound } from './audio/sound.js';
import { bindLook } from './look.js';
import { createMenu } from './menu.js';
import { createLogbook } from './profile/logbook.js';
import { createProfile } from './profile/profile.js';
import { createTouchControls } from './touch.js';
import { openContext } from './visual/context.js';
import { createPresentation } from './visual/index.js';
import { OPEN_WATER, createLobbyArea } from './world/area.js';
import { propRegistry } from './world/golfito_props.js';
import { buildGolfitoWorld, loadGolfito } from './world/golfito_world.js';
import { createWildlife } from './wildlife/index.js';

const MAX_FRAME = 0.1; // s: tras una pausa larga no intenta recuperar todo el tiempo

const rig = new CameraController();
const boat = createBoat();
const previous = createBoat();
const pose = { x: 0, z: 0, heading: 0, speed: 0 };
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
  openExpansions(true);
  if (first) sound.award();
  if (first && caught === total) return `¡Leyenda de Golfito! Las ${total} especies`;
  if (first) return `Logro nuevo: ${caught} de ${total} especies`;
  return record ? 'Tu récord de esta especie' : '';
}

// ?lobby: el recinto de pruebas de 20x20 m · ?todo: todas las expansiones abiertas.
const query = new URLSearchParams(location.search);
let world = null;
/** Abre las expansiones que ya se han ganado. */
function openExpansions(tell) {
  for (const exp of world?.expansions ?? []) {
    if (world.isOpen(exp.id) || (!query.has('todo') && profile.caught < exp.unlock_species)) continue;
    world.setExpansionUnlocked(exp.id, true);
    if (tell) news = `Zona nueva abierta\n${exp.name}`;
  }
}
let news = '';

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
  const golfito = query.has('lobby') ? null : await stage('el mapa de Golfito').then(loadGolfito);
  const lobby = golfito ? OPEN_WATER : LOBBY; // en la bahía no hay paredes: las orillas las pone el mapa
  await stage('la escena');
  const view = createPresentation({
    canvas,
    gl,
    qualityPanel: document.getElementById('quality'),
    lobby,
    camera: rig.camera,
    buildWorld: golfito && ((scene, options) => buildGolfitoWorld(scene, golfito.map, propRegistry, { ...options, relief: golfito.relief })),
  });
  if (golfito) {
    world = Object.assign(view.world, { expansions: golfito.map.expansions });
    openExpansions(false);
    rig.ground = world.ground;
    rig.blocked = world.area.blocked;
    await stage('la costa');
    world.detail(boat.x, boat.z, true);
  }
  const area = world?.area ?? createLobbyArea(LOBBY);
  const waters = {
    // En la bahía el señuelo tiene que caer en agua; en el lobby puede pasar del borde.
    fishable: world ? (x, z) => area.clearance(x, z) > -0.1 : (x, z, margin) => area.clearance(x, z) > -margin,
    speciesAt: world?.speciesAt,
    patience: world?.patience,
  };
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
    waters,
    onCatch,
  });
  const wildlife = createWildlife({ view, area, open: Boolean(world), memory: profile.wild, sound, announce: fishing.announce });
  const touch = createTouchControls(document.getElementById('touch'), {
    onFish: fishing.toggle,
    onActive: fishing.useTouchHelp,
  });
  bindLook(canvas, rig.look, () => !menu.open && !logbook.open && !rig.firstPerson);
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

  // Nombre del lugar al llegar, y aviso junto a una barrera.
  let place = null;
  let placeTime = 0;
  let warned = null;
  let boil = 0;
  function lookAround(dt) {
    if (!world || menu.open) return;
    placeTime -= dt;
    if (news && placeTime <= 0 && !rig.firstPerson) {
      fishing.announce(news, 4);
      news = '';
      placeTime = 4;
      return;
    }
    const line = area.lineNear(boat.x, boat.z, 2.2);
    if (line && line !== warned) {
      fishing.announce(line.text, 3.5);
      placeTime = 3.5;
    }
    warned = line;
    const here = world.zoneAt(boat.x, boat.z) ?? world.landmarkAt(boat.x, boat.z);
    if (here && here !== place && placeTime <= 0) {
      fishing.announce(here.species ? `${here.name}\nAquí hay peces` : here.name, 2.6);
      place = here;
      placeTime = 4;
    }
    // Los peces de un banco se dejan ver en la superficie.
    boil -= dt;
    if (here?.species && boil <= 0) {
      boil = 0.7 + Math.random() * 2.2;
      const a = Math.random() * 6.283;
      const d = 2.5 + Math.random() * 6;
      const x = boat.x + Math.cos(a) * d;
      const z = boat.z + Math.sin(a) * d;
      if (area.clearance(x, z) > 0.3) view.splash(x, z, 0.12 + Math.random() * 0.14);
    }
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
      stepBoat(boat, control, lobby, FIXED_DT);
      area.collide(boat, FIXED_DT);
      accumulator -= FIXED_DT;
    }

    // Interpolar entre los dos últimos pasos elimina el micro-tirón visual.
    const t = accumulator / FIXED_DT;
    pose.x = previous.x + (boat.x - previous.x) * t;
    pose.z = previous.z + (boat.z - previous.z) * t;
    pose.heading = previous.heading + (boat.heading - previous.heading) * t;
    pose.speed = forwardSpeed(boat);

    wildlife.update(dt, { time: view.time, playing: !menu.open, raining: view.raining, boat: pose, camera: rig.camera });
    view.render(pose, boat, control, dt, elapsed, (hull) => fishing.update(hull, pose, dt), menu.open);
    lookAround(dt);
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
