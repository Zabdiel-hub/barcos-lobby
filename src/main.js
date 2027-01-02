import { colones, number } from './format.js';
import { FIXED_DT, LOBBY } from './config.js';
import { createBoat, forwardSpeed, stepBoat } from './boat.js';
import { CameraController } from './fishing/CameraController.js';
import { SPECIES } from './fishing/species.js';
import { createFishingMode } from './fishing/FishingMode.js';
import { loadHands } from './fishing/view/hands.js';
import { createInput } from './input.js';
import { createSound } from './audio/sound.js';
import { createChart } from './chart/chart.js';
import { kilometres } from './chart/plane.js';
import { setIcon } from './icons.js';
import { createInventory } from './inventory/index.js';
import { bindLook } from './look.js';
import { createMenu } from './menu.js';
import { coinsFor } from './economy/prices.js';
import { createChooser } from './captain/choose.js';
import { createCaptain } from './captain/index.js';
import { CAPTAINS } from './captain/looks.js';
import { createParty } from './party/index.js';
import { createTogether } from './together/index.js';
import { createPelican } from './pelican/index.js';
import { createBuoyCrew } from './buoys/index.js';
import { createBiologist } from './biologist/index.js';
import { createFilmCrew } from './film/index.js';
import { createLogbook } from './profile/logbook.js';
import { createProfile } from './profile/profile.js';
import { createTrialStorage } from './profile/trial.js';
import { createTutorial } from './tutorial/index.js';
import { createPracticeSea } from './tutorial/sea.js';
import { createToolbar } from './toolbar.js';
import { createWardrobe } from './skins/wardrobe.js';
import { createTouchControls, isTouchDevice } from './touch.js';
import { HEADROOM } from './visual/panga.js';
import { openContext } from './visual/context.js';
import { createPresentation } from './visual/index.js';
import { OPEN_WATER, createLobbyArea } from './world/area.js';
import { propRegistry } from './world/golfito_props.js';
import { buildGolfitoWorld, loadGolfito } from './world/golfito_world.js';
import { createWildlife } from './wildlife/index.js';
import { STORM, createStorm, pickSpot } from './weather/storm.js';

const EASY = SPECIES.filter((s) => ['pompano', 'lookdown', 'corvina'].includes(s.id)); // las del tutorial, mansas
const MAX_FRAME = 0.1; // s: tras una pausa larga no intenta recuperar todo el tiempo

const rig = new CameraController();
const boat = createBoat();
const previous = createBoat();
const pose = { x: 0, z: 0, heading: 0, speed: 0 };
const HELD = Object.freeze({ throttle: 0, steer: 0, brake: true });
const IDLE = Object.freeze({ throttle: 0, steer: 0, brake: false });
const sound = createSound(document.getElementById('music'));
let storage = null;
try { storage = localStorage; } catch { /* navegación privada: el perfil no se guarda */ }
const query = new URLSearchParams(location.search);
if (query.has('prueba')) storage = createTrialStorage();
const openAll = query.has('todo') || query.has('prueba');
const practice = query.has('tutorial'); // en el tutorial no se guarda ni se gasta nada
if (practice) {
  const kept = storage;
  storage = { getItem: (key) => kept?.getItem(key) ?? null, setItem() {} };
}
const profile = createProfile(storage);
const logbook = createLogbook({
  panel: document.getElementById('logbook'),
  openers: [document.getElementById('awards'), document.getElementById('menu-awards')],
  profile,
});

const chooser = createChooser({
  panel: document.getElementById('choose'),
  last: () => profile.captain,
  onPick: (id) => dress(id),
});
let dress = () => {}; // viste al personaje elegido
let rearm = () => {};   // le da al pescador la caña que toque
let repaint = () => {}; // pone al barco la skin que toque
const wardrobe = createWardrobe(isTouchDevice() ? { own: 0.75, others: 0.35 } : {});
const inventory = createInventory({
  panel: document.getElementById('inventory'),
  opener: document.getElementById('bag'),
  profile,
  view: () => view,
  canOpen: () => window.gameReady && canPack(),
  wardrobe,
  onSkin: () => repaint(),
  onRod: () => rearm(),
  coins: () => sound.coins(),
  /** En el bote de todos manda la skin de quien conduce. */
  note: () => (party?.together.running && party.together.driver !== party.me ? 'En el bote compartido se ve la skin de quien conduce: la tuya saldrá cuando cojas el timón.' : ''),
});
let canPack = () => false; // hasta que la partida está lista

let pelican = null;
let party = null; // multijugador
let crew = null;  // equipo de las boyas: la primera misión
let film = null;  // los camarógrafos
let tutorial = null;

/** Apunta el pez en el perfil, lo cobra y devuelve las líneas que se añaden a su ficha. */
function onCatch(fish) {
  if (practice) {
    tutorial.caught();
    return 'Pez de práctica: no se guarda';
  }
  const { first, record, caught, total } = profile.record(fish);
  const double = profile.wallet.bonus > 0;
  const score = party?.caught(fish);
  const pay = `+${colones(profile.wallet.earn(coinsFor(fish)))}${double ? ' (pago doble)' : ''}${score ? `\n${score}` : ''}`;
  sound.coins();
  pelican?.caught(fish);
  logbook.refresh();
  openExpansions(true);
  if (first) sound.award();
  if (first && caught === total) return `${pay}\n¡Leyenda de Golfito! Las ${total} especies`;
  if (first) return `${pay}\nLogro nuevo: ${caught} de ${total} especies`;
  return record ? `${pay}\nTu récord de esta especie` : pay;
}

createToolbar({
  settings: document.getElementById('settings'),
  quality: document.getElementById('quality'),
  full: document.getElementById('full'),
  isTouch: isTouchDevice,
});

// ?lobby: el recinto de pruebas de 20x20 m · ?tutorial: el mismo, con el tutorial · ?todo: todas las expansiones abiertas · ?en=id: empezar en ese lugar o banco.
let world = null;
/** Abre las expansiones que ya se han ganado. */
function openExpansions(tell) {
  for (const exp of world?.expansions ?? []) {
    if (world.isOpen(exp.id) || (!openAll && profile.caught < exp.unlock_species)) continue;
    world.setExpansionUnlocked(exp.id, true);
    if (tell) news = `Zona nueva abierta\n${exp.name}`;
  }
}
/** La misión de los camarógrafos pasa por la isla: su zona se abre aunque falten especies. */
function openIsland(tell = true) {
  const exp = world.expansions.find((e) => e.landmarks.some((l) => l.id === 'isla_pelicano'));
  if (world.isOpen(exp.id)) return;
  world.setExpansionUnlocked(exp.id, true);
  if (tell) news = `Zona nueva abierta\n${exp.name}`;
}
let news = '';
const start = { x: 0, z: 0 };

const menu = createMenu({
  panel: document.getElementById('menu'),
  play: document.getElementById('play'),
  onChoose: () => chooser.open({ action: 'Jugar', about: 'Un jugador', onConfirm: () => menu.start() }),
  onPlay() {
    view.leaveMenu();
    rig.leaveMenu();
    sound.start();
  },
});

let view = null;
let fishing = null;
const input = createInput({
  onReset() {
    if (party?.racing || crew?.anchored || film?.anchored) return; // en carrera no se vuelve de golpe a la salida
    Object.assign(boat, createBoat(), start);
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
  const loadingHands = loadHands();
  loadingHands.catch(() => {}); // si falla, se avisa al llegar a la caña
  await stage('los gráficos');
  const { canvas, gl } = await openContext(document.getElementById('game'));
  const golfito = query.has('lobby') || practice ? null : await stage('el mapa de Golfito').then(loadGolfito);
  const lobby = golfito ? OPEN_WATER : LOBBY; // en la bahía no hay paredes: las orillas las pone el mapa
  await stage('la escena');
  view = createPresentation({
    cover: document.querySelectorAll('#whale img'), // ballena, pelícano y pez vela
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
    if (!['offer', undefined].includes(profile.film.step)) openIsland(false);
    rig.ground = world.ground;
    rig.blocked = world.area.blocked;
    await stage('la costa');
    const wanted = [...world.zones, ...world.landmarks].find((o) => o.id === query.get('en'));
    if (wanted && world.isOpen(wanted.expansion)) {
      let { x, z } = wanted;
      for (let i = 0; i < 60 && world.area.clearance(x, z) < 1.6; i++) { // al agua libre más cercana
        const [nx, nz] = world.area.away(x, z);
        x += nx * 0.4;
        z += nz * 0.4;
      }
      Object.assign(boat, Object.assign(start, { x, z }));
      Object.assign(previous, boat);
    }
    world.detail(boat.x, boat.z, true);
  }
  const area = world?.area ?? createLobbyArea(LOBBY);
  const waters = {
    // En la bahía el señuelo tiene que caer en agua; en el lobby puede pasar del borde.
    fishable: world ? (x, z) => area.clearance(x, z) > -0.1 : (x, z, margin) => area.clearance(x, z) > -margin,
    speciesAt: practice ? () => EASY : (x, z) => (party?.racing ? party.favour(world?.speciesAt(x, z)) : world?.speciesAt(x, z)),
    patience: practice ? () => 0.6 : world?.patience,
    predator: () => wildlife?.threat ?? null,
    night: () => view.shared.uSunPos.value.y < 0,
    mangrove: (x, z) => world?.waterAt(x, z) === 'mangrove',
  };
  let wildlife = null;
  await stage('la caña');
  const hands = await loadingHands;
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
    hands,
    onCatch,
  });
  wildlife = createWildlife({ view, area, habitat: world?.habitat, memory: profile.wild, sound, announce: fishing.announce });
  const storm = createStorm({
    always: query.has('rayos'), // ?lluvia&rayos: para verlos sin esperar
    prepare: () => sound.thunder(),
    spot() {
      const e = rig.camera.matrixWorld.elements;
      return pickSpot({ x: boat.x, z: boat.z, heading: Math.atan2(e[8], e[10]), clearance: area.clearance });
    },
    strike(at) {
      view.strike(at);
      sound.thunder(at.distance / STORM.soundSpeed, 1 - (at.distance - STORM.near) / (STORM.far - STORM.near));
    },
  });
  const touch = createTouchControls(document.getElementById('touch'), {
    onFish: fishing.toggle,
    onActive: fishing.useTouchHelp,
  });
  bindLook(canvas, rig.look, () => !menu.open && !logbook.open && !pelican?.isOpen && !party?.isOpen && !rig.firstPerson);
  pelican = createPelican({
    elements: Object.fromEntries([['panel', 'talkbox'], ['button', 'talk'], ['bubble', 'bubble'], ['purse', 'purse']].map(([key, id]) => [key, document.getElementById(id)])),
    view, camera: rig.camera, profile, world, sound,
    places: Object.fromEntries((golfito?.map.expansions ?? []).flatMap((e) => e.landmarks).map((l) => [l.id, l])),
    canOpen: () => !practice && !menu.open && !logbook.open && !chart?.isOpen && !party?.isOpen && !rig.firstPerson,
    announce: fishing.announce,
  });
  let chart = null; // en la bahía y en el tutorial
  let biologist = null;
  const chartPlace = () => {
    const opener = setIcon(document.getElementById('map'), 'map', 'Mapa (G)');
    opener.hidden = false;
    return { panel: document.getElementById('chart'), opener };
  };
  if (practice) {
    pelican.free = true;
    view.setTime(0.12); // mañana clara
    chart = createChart({
      ...chartPlace(), ...createPracticeSea(area), boat, storage: null, unit: 'm', name: 'Recinto de práctica',
      trail: () => true,
      canOpen: () => !menu.open && !rig.firstPerson,
    });
    chart.discovery.look(0, 0);
    tutorial = createTutorial({ panel: document.getElementById('tutorial'), view, boat, chart, rig, fishing, sound, touch: () => touch.active });
  }
  if (world) {
    if (query.has('mision')) Object.assign(profile.job, { step: 'offer' }); // ?mision: la primera misión desde el principio
    if (query.get('mision') === 'fotos') { // ?mision=fotos: la de los camarógrafos, con las otras ya hechas
      for (const other of [profile.job, profile.guest]) other.step = 'done';
      profile.film.step = 'offer';
    }
    const calm = () => !party?.racing && !menu.open && !logbook.open && !chart?.isOpen && !party?.isOpen && !rig.firstPerson;
    crew = createBuoyCrew({
      view, camera: rig.camera, map: golfito.map, world, boat, previous, profile, sound, pelican, rig,
      chart: () => chart,
      canTalk: () => calm() && !biologist?.anchored && !film?.anchored,
    });
    biologist = createBiologist({
      view, camera: rig.camera, map: golfito.map, world, profile, sound, pelican, wildlife,
      canTalk: () => !crew.anchored && !film?.anchored && !party?.racing && !menu.open && !logbook.open && !chart?.isOpen && !rig.firstPerson,
      announce: fishing.announce, rig,
    });
    film = createFilmCrew({
      view, camera: rig.camera, canvas, map: golfito.map, world, boat, previous, profile, sound, pelican, rig, openIsland,
      chart: () => chart,
      canTalk: () => calm() && !crew.anchored && !biologist.anchored && !party?.together.running,
    });
    chart = createChart({
      ...chartPlace(), world, boat, storage,
      map: golfito.map,
      others: () => party?.others ?? [],
      trail: () => crew.trailing || film.trailing,
      canOpen: () => !menu.open && !logbook.open && !pelican.isOpen && !party?.isOpen,
    });
  }
  const ownBoat = { wear: view.wearSkin };
  const paintBoat = () => wardrobe.put(ownBoat, party?.together.running ? party.together.skin : profile.skin, true);
  party = createParty({
    wardrobe,
    chooser,
    makeTogether: (room) => createTogether({
      view, rig, fishing, boat, previous, room, announce: fishing.announce, touch: () => touch.active,
      setDeck(on) {
        view.setSharedDeck(on);
        pelican.birdMesh.position.y += on ? HEADROOM : -HEADROOM; // va en su nido, sobre el toldo
      },
      paint: () => paintBoat(),
      labels: document.getElementById('labels'), actions: document.getElementById('deck'),
    }),
    elements: Object.fromEntries([['panel', 'party'], ['opener', 'menu-party'], ['mic', 'mic'], ['people', 'people'], ['board', 'board'], ['count', 'count'], ['labels', 'labels']].map(([key, id]) => [key, document.getElementById(id)])),
    view, camera: rig.camera, birdMesh: pelican.birdMesh, sound, storage, profile, announce: fishing.announce,
    game: {
      get time() { return view.time; },
      setTime: view.setTime,
      begin: menu.start,
      get boat() { return { x: boat.x, z: boat.z, heading: boat.heading }; },
      /** Coloca el barco en un punto. */
      put({ x, z, heading }) {
        if (rig.firstPerson) fishing.toggle();
        Object.assign(boat, createBoat(), { x, z, heading });
        Object.assign(previous, boat);
        fishing.cancel();
        rig.snap(boat);
        world?.detail(x, z, true);
      },
      /** Parrilla de salida: en fila, a los lados del punto de partida. */
      place(i) {
        const x = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 1.5;
        if (rig.firstPerson) fishing.toggle();
        Object.assign(boat, createBoat(), { x, z: 0 });
        Object.assign(previous, boat);
        fishing.cancel();
        rig.snap(boat);
      },
      openAll() {
        pelican.free = true;
        for (const exp of world?.expansions ?? []) if (!world.isOpen(exp.id)) world.setExpansionUnlocked(exp.id, true);
        world?.detail(0, 0, true);
      },
      /** Al salir de la sala, las zonas que aún no se han ganado se vuelven a cerrar. */
      relock() {
        pelican.free = false;
        const locked = (world?.expansions ?? []).filter((e) => !openAll && profile.caught < e.unlock_species);
        for (const exp of locked) world.setExpansionUnlocked(exp.id, false);
        if (locked.length) this.place(0);
      },
    },
  });
  const captain = createCaptain(view, view.boat, view.rudder, profile.captain);
  dress = (id) => {
    if (profile.captain !== id) profile.captain = id;
    captain.wear(id);
    fishing.dress(CAPTAINS[id]);
    party.refresh();
  };
  dress(profile.captain);
  fishing.equip(profile.rod);
  rearm = () => {
    fishing.equip(profile.rod);
    party.refresh();
  };
  repaint = () => {
    paintBoat();
    party.refresh();
  };
  paintBoat();
  canPack = () => !menu.open && !chooser.isOpen && !logbook.open && !chart?.isOpen && !pelican.isOpen && !party.isOpen;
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
    stats.textContent = `${fps} FPS\n${number(speed, 1, 1)} m/s`;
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
    const near = world.landmarkAt(boat.x, boat.z);
    if (near) pelican.reached(near.id);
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
  let seen = false; // ha llegado imagen a la pantalla
  let shownAt = 0;  // cuándo se descubrió la portada
  let accumulator = 0;

  /** Física a paso fijo: se comporta igual a 30, 60 o 144 Hz. Devuelve lo recorrido, ya con choques. */
  function sail(control, dt) {
    const { together } = party;
    if (together.running && !together.sailing) { // lo lleva otro jugador: ya está en su sitio
      accumulator = 0;
      return 0;
    }
    accumulator += dt;
    let sailed = 0;
    while (accumulator >= FIXED_DT) {
      Object.assign(previous, boat);
      if (together.running) together.step(control, lobby, FIXED_DT); else stepBoat(boat, control, lobby, FIXED_DT);
      party.push(boat); // antes que la orilla: nadie acaba empujado a tierra
      area.collide(boat, FIXED_DT);
      if (!crew?.anchored && !film?.anchored) sailed += Math.hypot(boat.x - previous.x, boat.z - previous.z);
      accumulator -= FIXED_DT;
    }
    return sailed;
  }

  function frame(now) {
    const elapsed = Math.max(0, (now - last) / 1000);
    const dt = Math.min(elapsed, MAX_FRAME);
    last = now;

    if (chooser.isOpen && window.gameReady) { // eligiendo personaje: la partida espera
      view.renderStage(dt, chooser.windows());
      accumulator = 0;
      pose.speed = 0;
      party.update(dt, pose, boat, { playing: false, fishing: false, still: true });
      sound.update(dt, 0, 0);
      window.gameFrames++;
      requestAnimationFrame(frame);
      return;
    }
    if (chart?.isOpen || inventory.isOpen) { // con el mapa o el inventario abiertos la partida espera
      if (inventory.isOpen) view.renderStage(dt, inventory.windows()); else chart.frame();
      tutorial?.update(dt);
      pose.speed = 0;
      if (party.together.running) { // el bote es de todos: no se para por mirar el mapa o el inventario
        party.together.before(dt, null, false);
        sail(IDLE, dt);
      } else accumulator = 0;
      party.update(dt, pose, boat, { playing: false, fishing: false, still: true });
      sound.update(dt, 0, 0);
      sound.ambience(0, view.raining, 0);
      window.gameFrames++;
      requestAnimationFrame(frame);
      return;
    }
    if (menu.open) {
      if (seen) { // las primeras imágenes son del juego, para comprobar que se ve; quedan tapadas
        if (shownAt && now - shownAt > 1800 && !view.stage.warm()) chart?.prepare(3); // se va preparando mientras se mira el menú
        // La portada no se descubre hasta que su fondo está dibujado: antes asomaba el barco detrás de la ballena.
        if (view.renderMenu(dt, boat) && !shownAt) {
          shownAt = now;
          window.gameReady = true;
          menu.ready();
        }
        party.update(dt, pose, boat, { playing: false, fishing: false, still: true });
        window.gameFrames++;
        requestAnimationFrame(frame);
        return;
      }
    } else if (chart) {
      chart.prepare(1.5);
      chart.discovery.look(boat.x, boat.z);
    }

    touch.setFishing(rig.firstPerson);
    const { together } = party;
    const covered = menu.open || logbook.open || pelican.isOpen || party.isOpen;
    touch.merge(input, intent);
    if (together.running) together.before(dt, covered ? null : intent, !covered);
    const control = together.running ? (covered ? IDLE : intent) : crew?.anchored || film?.anchored || biologist?.anchored || party.held ? HELD : covered ? IDLE : pelican.drive(fishing.control(intent));

    const sailed = sail(control, dt);

    pelican.travel(kilometres(sailed, golfito?.map.scale ?? 1)); // en el recinto ?lobby, 1 unidad = 1 m

    // Interpolar entre los dos últimos pasos elimina el micro-tirón visual.
    const t = accumulator / FIXED_DT;
    pose.x = previous.x + (boat.x - previous.x) * t;
    pose.z = previous.z + (boat.z - previous.z) * t;
    pose.heading = previous.heading + (boat.heading - previous.heading) * t;
    pose.speed = forwardSpeed(boat);

    if (!menu.open && !practice) storm.update(dt, view.raining);
    wildlife.update(dt, { time: view.time, playing: !menu.open && !practice, raining: view.raining, boat: pose, camera: rig.camera });
    view.calm = pelican.isOpen;
    view.render(pose, boat, control, dt, elapsed, (hull) => {
      if (together.running) together.aim(pose);
      fishing.update(hull, pose, dt);
      if (together.running) together.draw(dt, pose, rig.camera, (2 * Math.tan((rig.camera.fov * Math.PI) / 360)) / canvas.height);
    }, menu.open);
    captain.visible = !together.running && rig.blend < 0.3 && !crew?.standing;
    captain.update(dt, { rudder: boat.rudder, speed: forwardSpeed(boat), omega: boat.omega });
    party.update(dt, pose, boat, { playing: !menu.open && !logbook.open && !party.isOpen, fishing: rig.firstPerson });
    lookAround(dt);
    crew?.update(dt, { playing: !menu.open && !logbook.open, firstPerson: rig.firstPerson });
    if (!menu.open) tutorial?.update(dt);
    biologist?.update(dt, pose, { playing: !menu.open && !logbook.open, firstPerson: rig.firstPerson, absent: together.running });
    film?.update(dt, { playing: !menu.open && !logbook.open, firstPerson: rig.firstPerson, absent: together.running });
    pelican.update(dt, pose, { playing: !menu.open && !logbook.open, firstPerson: rig.firstPerson || rig.blend > 0.25 });
    sound.ambience(forwardSpeed(boat), view.raining, wildlife.menace);
    // iOS puede parar la gráfica sin avisar: se seguiría «dibujando» sobre una pantalla vacía.
    if (window.gameFrames === 5) {
      if (view.visible()) {
        seen = true;
        if (practice) {
          window.gameReady = true;
          menu.ready();
          menu.start();
        }
      } else window.gameFailed?.('gráficos cortados sin aviso');
    }
    updateStats(elapsed);
    window.gameFrames = (window.gameFrames ?? 0) + 1; // index.html vigila que avance
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
run().catch((error) => setTimeout(() => { throw error; })); // llega a index.html como un error normal
