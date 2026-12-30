// El equipo de las boyas y la primera misión: encuentro en el muelle, presupuesto, entrega de la batería,
// cambio en la boya y cobro. Los datos y la cuenta están en job.js.
import * as THREE from '../three.js';
import { SIZE, createActor } from '../biologist/actor.js';
import { captainBody } from '../captain/body.js';
import { CAPTAINS } from '../captain/looks.js';
import { createPlane } from '../chart/plane.js';
import { colones, number, pair } from '../format.js';
import { box, createBuilder } from '../visual/geometry.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';
import { waveHeight } from '../visual/waves.js';
import { createBattery } from './battery.js';
import { BUOY, MEETING, RATES, createJob, quote, readAmount } from './job.js';

const DOCK = 'dock_marina_01';  // muelle del equipo en golfito_map.json
const DECK = 1.35;              // m: altura del muelle (golfito_props.js)
const MARGIN = 0.9;             // unidades (20 m, 0.02 km): lo que puede fallar el barco y seguir dentro del círculo
const RING = 0.95;              // radio del círculo que se ve
const SEEN = [4, 7];            // el círculo se ve entero a menos de 90 m y desaparece a 155 m
const SLOW = 0.6;               // m/s: parado
const BESIDE = 2.3;             // unidades del centro del barco a la boya: junto a ella
const ABREAST = 0.9;            // y a lo que se abarloa para saltar
const FLOOR = 0.05;             // fondo del barco
const SEAT = { at: [-0.105, FLOOR, 0.585], yaw: Math.PI - 0.22 };
const AISLE = [[-0.1, 0.46], [-0.02, 0.135], [0, -0.2], [0, -0.55]]; // huecos entre las bancas: x, z
const STOW = [-0.15, FLOOR, 0.135];                                   // donde viaja la batería
const NEW_SPOT = [0.3, 0.5];    // m sobre la boya: donde se apoya la nueva, a la derecha
const OLD_SPOT = [-0.24, 0.42]; // y la vieja, a la izquierda
const HOME = [0, 0.36];         // su sitio, bajo el castillete
const TOP = 0.815;              // m: cubierta de la boya
const RIM = 0.95;               // m del centro: por donde se anda en la boya
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * boat y previous: la simulación, solo para amarrar el barco en la escena del muelle.
 * chart(): el mapa 2D · canTalk(): sin menús, pesca ni otra escena.
 */
export function createBuoyCrew({ view, camera, map, world, boat, previous, profile, sound, pelican, chart, canTalk, rig }) {
  const { relief } = world;
  const M = map.prop_scale;
  const plane = createPlane(relief);
  const center = plane.toWorld(MEETING);
  const buoyAt = plane.toWorld(BUOY);
  const job = createJob({ state: profile.job, save: profile.save });

  // ---------- Muelle: ejes a lo largo (hacia la bahía) y a lo ancho (hacia el círculo) ----------
  const dock = world.props.find((p) => p.id === DOCK);
  const [a, b] = dock.path.map(relief.toWorld);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const middle = (center[0] - a[0]) * along[0] + (center[1] - a[1]) * along[1];
  const out = [center[0] - a[0] - along[0] * middle, center[1] - a[1] - along[1] * middle];
  const off = Math.hypot(...out);
  out[0] /= off;
  out[1] /= off;
  const deck = DECK * M + 0.012;
  const half = (dock.width * M) / 2;
  /** u: a lo largo desde la altura del círculo · v: hacia el círculo desde el eje del muelle. */
  const onDock = (u, v, y = deck) => [a[0] + along[0] * (middle + u) + out[0] * v, y, a[1] + along[1] * (middle + u) + out[1] * v];
  const facing = (dir, sign = 1) => Math.atan2(dir[0] * sign, dir[1] * sign);
  const toBoat = facing(out);
  const parallel = Math.atan2(-along[0], -along[1]); // rumbo del barco amarrado, o el contrario

  // ---------- Gente ----------
  const crew = { keeper: [0, -0.1], deckhand: [-0.62, 0.12], engineer: [-1.15, -0.14] };
  const people = Object.fromEntries(Object.entries(crew).map(([id, [u, v]]) => {
    const actor = createActor(view, { outfits: { [id]: () => captainBody(id) }, first: id });
    actor.place({ at: onDock(u, v), yaw: toBoat + (id === 'engineer' ? 0.5 : 0) });
    return [id, actor];
  }));
  people.engineer.height = 0.95;
  const { keeper, deckhand } = people;
  const skipper = createActor(view, { outfits: Object.fromEntries(Object.keys(CAPTAINS).map((id) => [id, () => captainBody(id)])), first: '', lazy: true });
  skipper.visible = false;
  const { dialog } = pelican;
  dialog.cast.keeper = { name: 'Encargado de las boyas', puppet: null, voice: 'human' };

  // ---------- La boya: un suelo que flota con ella ----------
  const buoy = new THREE.Group();
  buoy.rotation.order = 'YXZ';
  view.scene.add(buoy);
  const up = new THREE.Vector3(0, 1, 0);
  const slope = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  const prop = world.props.find((p) => p.id === 'boya_averiada');
  const gaps = [0, 1, 2, 3].map((i) => { // huecos entre las patas del castillete
    const q = Math.PI / 4 + (i * Math.PI) / 2 - prop.floating.turn;
    return Math.atan2(Math.cos(q), Math.sin(q));
  });
  let gap = gaps[0];
  function float() {
    const [x, z] = buoyAt;
    const t = view.shared.uTime.value;
    const h = waveHeight(x, z, t);
    const e = 0.05;
    slope.set((h - waveHeight(x + e, z, t)) / e * 2, 1, (h - waveHeight(x, z + e, t)) / e * 2).normalize();
    buoy.position.set(x, h, z);
    buoy.quaternion.setFromUnitVectors(up, slope).multiply(spin.setFromAxisAngle(up, gap));
    buoy.updateMatrixWorld();
  }
  const solid = createSolidMaterial(view.shared, { uniforms: { uAbsorption: view.absorption }, defines: { DRY: '' } });
  const light = createBuilder(); // el farol, cuando vuelve a tener corriente
  light.add(new THREE.CylinderGeometry(0.158, 0.188, 0.36, 14).translate(0, 3.4, 0), { color: 0xff5a40, kind: KIND.lamp });
  const lamp = new THREE.Mesh(light.build(), solid);
  lamp.scale.setScalar(M);
  buoy.add(lamp);

  // ---------- Pasarela del muelle al barco ----------
  const wood = createBuilder();
  for (const s of [-1, 1]) wood.add(box(0.19, 0.045, 1, s * 0.1, 0, 0), { color: '#8a6f4e', kind: KIND.wood, grain: 2 });
  const plank = new THREE.Mesh(wood.build(), solid);
  plank.layers.enable(1);
  view.scene.add(plank);
  let bridge = 0;     // 0 recogida en el muelle, 1 tendida
  let bridging = 0;
  const [end, start, near, far] = Array.from({ length: 4 }, () => new THREE.Vector3());

  // ---------- Baterías ----------
  const fresh = createBattery(view, false);
  const old = createBattery(view, true);
  const dockSpot = { on: null, at: onDock(0.24, -0.12), yaw: toBoat };
  const stow = { on: view.boat, at: STOW, yaw: Math.PI / 2 };
  const onBuoy = ([x, z]) => ({ on: buoy, at: [x * M, TOP * M, z * M], yaw: 0 });
  function settle() {
    const { step } = job;
    fresh.put(step === 'carry' ? stow : step === 'back' || step === 'done' ? onBuoy(HOME) : dockSpot, true);
    old.put(step === 'back' ? stow : step === 'done' ? dockSpot : onBuoy(HOME), true);
  }
  settle();

  // ---------- Estado ----------
  let act = null;       // 'moor', 'brief', 'quote', 'trade', 'swap' o 'leave'
  let asked = false;    // el jugador dejó la cuenta para luego
  let looking = false;  // está mirando el mapa en mitad de la cuenta
  let hint = 0;
  let mooring = null;
  let side = 1;         // banda del barco que da al muelle
  const point = new THREE.Vector3();
  const reachAt = new THREE.Vector3();
  const head = new THREE.Vector3();

  const button = document.body.appendChild(Object.assign(document.createElement('button'), { id: 'job', type: 'button', hidden: true }));
  let press = null;
  button.addEventListener('click', () => {
    button.blur();
    press?.();
  });
  function offerButton(text, act_) {
    press = act_;
    button.hidden = !text;
    if (text && button.textContent !== text) button.textContent = text;
  }
  const project = (p) => {
    p.project(camera);
    return p.z < 1 ? [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight] : null;
  };
  const shout = (text, time) => pelican.shout(text, time, () => project(keeper.top(head)));
  const busy = () => act !== null;
  // En una escena las teclas del juego (pescar, reiniciar, mapa) no hacen nada.
  addEventListener('keydown', (e) => {
    if (busy() && !dialog.isOpen && !chart()?.isOpen && !e.ctrlKey && !e.metaKey && !e.altKey && ['KeyF', 'KeyE', 'KeyR', 'KeyT', 'KeyG'].includes(e.code)) e.stopImmediatePropagation();
  }, true);
  function begin(name) {
    act = name;
    document.body.classList.add('scene');
    offerButton('');
  }
  function end_() {
    act = mooring = null;
    skipper.visible = false;
    rig.frame();
    document.body.classList.remove('scene');
  }

  // ---------- Movimientos ----------
  const boatPoint = (p) => view.boat.localToWorld(point.set(...p)).toArray();
  /** De un hueco a otro del barco, pasando por encima de las bancas. */
  function walkAisle(from, to) {
    const steps = [];
    const way = Math.sign(to - from);
    for (let i = from; i !== to;) {
      i += way;
      steps.push({ to: [AISLE[i][0], FLOOR, AISLE[i][1]], time: 0.75, arc: 0.135, pose: 'stoop' });
    }
    return steps;
  }
  const rise = () => [{ to: [AISLE[0][0], FLOOR, AISLE[0][1]], time: 0.7, pose: 'stoop', yaw: Math.PI }];
  const sitDown = (then) => [
    { to: SEAT.at, time: 0.8, pose: 'sit', yaw: SEAT.yaw },
    { time: 0.35, pose: 'sit', yaw: SEAT.yaw, then },
  ];
  /** Lleva el puño al asa de `battery` apoyada en `spot`. */
  const handle = (battery, spot) => () => battery.handleAt(spot, reachAt);
  function grab(battery, spot, options) {
    return [{ time: 0.55, pose: 'crouch', reach: handle(battery, spot), ...options, then() { battery.give(options.who); sound.flop(0.12, 0.2); } }];
  }
  const drop = (battery, spot, options) => [{ time: 0.7, pose: 'crouch', reach: handle(battery, spot), lift: 0.05, ...options, then() { battery.put(spot); sound.flop(0.25, 0.35); } }];
  const inBoat = { yaw: -Math.PI / 2 };

  /** El barco se acomoda despacio en `spot`, con el rumbo dado o el contrario, y ahí se queda toda la escena. */
  function moorAt(spot, heading, then) {
    begin('moor');
    const turn = wrap(heading - boat.heading);
    mooring = { x: boat.x, z: boat.z, heading: boat.heading, spot, turn: Math.abs(turn) < Math.PI / 2 ? turn : wrap(turn + Math.PI), k: 0, then };
  }
  /** En el muelle: al centro exacto del círculo y paralelo a las tablas. */
  function moor(then) {
    moorAt(center, parallel, () => {
      // ¿Qué banda da al muelle?
      side = -Math.sign(out[0] * Math.cos(boat.heading) - out[1] * Math.sin(boat.heading)) || 1;
      then();
    });
    const [x, , z] = onDock(0.55, 1.25);
    rig.frame([x, deck + 0.62, z], onDock(0, -0.05, deck + (camera.aspect < 0.9 ? -0.1 : 0.24))); // en vertical el diálogo tapa la mitad de abajo
  }
  function dockIn(dt) {
    const m = mooring;
    const before = m.k;
    m.k = Math.min(1, m.k + dt / 1.8);
    const e = smooth(0, 1, m.k);
    Object.assign(boat, { x: m.x + (m.spot[0] - m.x) * e, z: m.z + (m.spot[1] - m.z) * e, heading: m.heading + m.turn * e, vx: 0, vz: 0, omega: 0 });
    Object.assign(previous, boat);
    if (m.k === 1 && before < 1) m.then();
  }

  // ---------- Conversación en el muelle ----------
  const say = (text, choices, ask) => dialog.say(text, choices, 'talk', ask);
  const lines = [
    `¡Qué dicha que llegaron! Somos los encargados de las boyas. Se dañó la batería de la boya que está en ${pair(BUOY)}.`,
    'Necesitamos que lleven la batería nueva, la cambien y regresen a este mismo punto con la batería vieja.',
    `Los datos: su bote gasta ${number(RATES.burn)} litros por kilómetro. La gasolina cuesta ${colones(RATES.fuel)} por litro. Por el traslado cobran ${colones(RATES.haul)} por kilómetro recorrido, y por cambiar la batería, ${colones(RATES.swap)}.`,
    'Un consejo: abre el mapa y toca el botón del círculo con cuatro flechitas, que marca tu bote. Luego haz clic en el punto de destino. Así ves el problema, y te queda una estela para navegar.',
  ];
  const facts = [
    `Salida y regreso: ${pair(MEETING)}`, `Boya: ${pair(BUOY)}`, `Gasto: ${number(RATES.burn)} litros por km`,
    `Gasolina: ${colones(RATES.fuel)} por litro`, `Traslado: ${colones(RATES.haul)} por km`, `Cambio de batería: ${colones(RATES.swap)}`,
  ];
  function brief(i = 0) {
    act = 'brief';
    if (!dialog.isOpen) dialog.open('keeper');
    say(lines[i], [{ label: i < lines.length - 1 ? 'Siguiente' : 'Entendido', act: () => (i < lines.length - 1 ? brief(i + 1) : (job.explained(), ask())) }]);
  }
  function ask(text = '¿Cuánto nos cobra en total por ir y volver en línea recta, sumando gasolina, traslado y cambio de batería?') {
    act = 'quote';
    asked = true;
    if (!dialog.isOpen) dialog.open('keeper');
    say(text, [
      { label: 'Abrir el mapa', act() {
        dialog.close();
        looking = true;
        chart().open();
      } },
      { label: 'Repetir la explicación', act: () => brief() },
      { label: 'Vuelvo luego', act: dialog.close },
    ], { label: 'Total', unit: '₡', facts, act: check });
  }
  function check(text) {
    const amount = readAmount(text);
    if (amount === null) return ask('Escribe solo el número del total, sin puntos ni comas.');
    if (!job.answer(amount)) return ask('Ese no es el total. Revisa tus cuentas e inténtalo otra vez. ¿Cuánto nos cobra por ir y volver?');
    sound.award();
    return say('¡Correcto! Trato hecho. Venga por la batería nueva.', [{ label: 'Voy', act: dialog.close }]);
  }

  // ---------- Del barco al muelle y vuelta ----------
  const sill = () => [side * 0.17, 0.13, AISLE[1][1]];   // pie en el costado, por dentro
  const rail = () => [side * 0.3, 0.232, AISLE[1][1]];   // borda, donde apoya la pasarela
  const bridgeAt = (t) => { // 0 = borda, 1 = muelle
    near.fromArray(boatPoint(rail()));
    const [u] = dockSide();
    return near.lerp(far.set(...onDock(u, half - 0.06, deck)), t).toArray().map((v, i) => (i === 1 ? v + 0.02 : v));
  };
  function dockSide() {
    const p = boatPoint(rail());
    return [(p[0] - a[0]) * along[0] + (p[2] - a[1]) * along[1] - middle];
  }
  const outward = () => side * Math.PI / 2; // de cara a la banda del muelle, en ejes del barco
  const meet = () => onDock(dockSide()[0], half - 0.12);
  const ashore = () => [
    { to: sill(), time: 0.5, pose: 'stoop', yaw: outward() },
    { to: rail(), time: 0.5, pose: 'duck', yaw: outward() },
    { to: () => bridgeAt(0.16), time: 0.4, pose: 'duck', aboard: false },
    { to: () => bridgeAt(0.4), time: 0.55, pose: 'walk' },
    { to: () => bridgeAt(1), speed: 0.36, pose: 'walk' },
    { to: meet, time: 0.35, pose: 'walk' },
    { time: 0.3, pose: 'idle', yaw: facing(out, -1) },
  ];
  const aboard = () => [
    { to: () => bridgeAt(0.95), time: 0.5, pose: 'walk' },
    { to: () => bridgeAt(0.4), speed: 0.36, pose: 'walk' },
    { to: () => bridgeAt(0.16), time: 0.5, pose: 'duck' },
    { to: rail, time: 0.4, pose: 'duck', aboard: true },
    { to: sill, time: 0.45, pose: 'duck' },
    { to: [AISLE[1][0], FLOOR, AISLE[1][1]], time: 0.45, pose: 'stoop' },
  ];
  /** El jugador deja el timón: su figura de pie sustituye a la que maneja. */
  function stand() {
    const id = profile.captain;
    skipper.wear(id);
    skipper.height = CAPTAINS[id].height;
    skipper.place({ ...SEAT, aboard: true, pose: 'sit' });
    skipper.visible = true;
  }
  /** Llama a `then` cuando los dos han llegado. */
  function both(then) {
    let left = 2;
    return () => { if (--left === 0) then(); };
  }
  /** La batería pasa de una mano a otra. */
  function pass(battery, from, to, then) {
    const between = () => {
      const p = from.position.clone();
      return reachAt.copy(p).add(to.position).multiplyScalar(0.5).setY(deck + 0.98 * SIZE);
    };
    from.play([{ time: 0.8, pose: 'idle', yaw: 'keep', reach: between }, { time: 0.5, pose: 'idle', yaw: 'keep', reach: between }]);
    to.play([
      { time: 0.8, pose: 'idle', yaw: 'keep', reach: between, then: () => battery.give(to) },
      { time: 0.6, pose: 'idle', yaw: 'keep', then },
    ]);
  }
  function tradeShot() {
    const [x, , z] = onDock(1.7, 1.05);
    rig.frame([x, deck + 0.6, z], onDock(0.05, 0.78, deck + 0.06));
  }
  function layPlank() {
    bridging = 1;
    deckhand.play([{ time: 0.4, pose: 'crouch', yaw: toBoat }, { time: 1.1, pose: 'crouch', yaw: 'keep' }, { time: 0.5, pose: 'idle', yaw: 'keep' }]);
  }
  const bend = facing(along); // el encargado se vuelve hacia la batería

  function takeNew() {
    begin('trade');
    tradeShot();
    stand();
    layPlank();
    const ready = both(() => pass(fresh, keeper, skipper, () => {
      shout('¡Buen viaje! Aquí los esperamos.', 4);
      skipper.play([
        ...aboard(),
        ...drop(fresh, stow, inBoat),
        { time: 0.4, pose: 'stoop', yaw: 'keep', start: () => { bridging = 0; } },
        ...walkAisle(1, 0),
        ...sitDown(end_),
      ]);
    }));
    keeper.play([
      { time: 0.6, pose: 'crouch', yaw: bend },
      ...grab(fresh, dockSpot, { who: keeper, yaw: bend }),
      { time: 0.7, pose: 'idle', yaw: toBoat, then: ready },
    ]);
    skipper.play([...rise(), ...walkAisle(0, 1), ...ashore(), { time: 0.05, pose: 'idle', yaw: 'keep', then: ready }]);
  }
  function giveOld() {
    begin('trade');
    tradeShot();
    stand();
    layPlank();
    skipper.play([
      ...rise(), ...walkAisle(0, 1),
      { time: 0.4, pose: 'crouch', ...inBoat },
      ...grab(old, stow, { who: skipper, ...inBoat }),
      { time: 0.4, pose: 'stoop', yaw: 'keep' },
      ...ashore(),
      { time: 0.05, pose: 'idle', yaw: 'keep', then: () => pass(old, skipper, keeper, () => keeper.play([
        { time: 0.5, pose: 'crouch', yaw: bend },
        ...drop(old, dockSpot, { yaw: bend }),
        { time: 0.7, pose: 'idle', yaw: toBoat, then: pay },
      ])) },
    ]);
  }
  function pay() {
    act = 'pay';
    // Se cobra antes de hablar: si se cierra el juego aquí, el dinero ya es del jugador.
    const total = quote();
    job.finish();
    profile.wallet.tip(total);
    sound.coins();
    dialog.open('keeper');
    say(`¡Quedó funcionando! Aquí tiene lo acordado: ${colones(total)}. Muchas gracias.`, [{ label: '¡Con gusto!', act: dialog.close }]);
  }
  function goHome() {
    begin('leave');
    skipper.play([
      ...aboard(),
      { time: 0.1, pose: 'stoop', yaw: 'keep', start: () => { bridging = 0; } },
      ...walkAisle(1, 0),
      ...sitDown(end_),
    ]);
  }

  // ---------- En la boya ----------
  const onRim = (angle, r = RIM) => [Math.sin(angle) * r * M, 0.77 * M, Math.cos(angle) * r * M];
  /** El sitio del barco más cercano a la boya: una banda o la proa. */
  function crossing() {
    view.boat.updateMatrixWorld();
    const doors = [1, 2].flatMap((cell) => [-1, 1].map((s) => ({ cell, at: [s * 0.29, 0.232, AISLE[cell][1]], step: [s * 0.17, 0.13, AISLE[cell][1]], yaw: s * Math.PI / 2 })));
    doors.push({ cell: 3, at: [0, 0.33, -0.8], step: [0, 0.27, -0.68], yaw: Math.PI });
    let best = null;
    for (const door of doors) {
      const p = view.boat.localToWorld(point.set(...door.at));
      const dx = p.x - buoyAt[0];
      const dz = p.z - buoyAt[1];
      const space = Math.hypot(dx, dz) - RIM * M;
      if (!best || space < best.space) best = { ...door, space, angle: wrap(Math.atan2(dx, dz) - gap) };
    }
    return best;
  }
  function comeAlongside() {
    const dx = boat.x - buoyAt[0];
    const dz = boat.z - buoyAt[1];
    const d = Math.hypot(dx, dz) || 1;
    moorAt([buoyAt[0] + (dx / d) * ABREAST, buoyAt[1] + (dz / d) * ABREAST], Math.atan2(-dz, dx), swap);
  }
  function swap() {
    begin('swap');
    const { cell, at, step, yaw, space, angle } = crossing();
    // De costado a la línea que une el barco y la boya, por el lado de la cámara.
    const mid = [(boat.x + buoyAt[0]) / 2, (boat.z + buoyAt[1]) / 2];
    const d = Math.hypot(boat.x - buoyAt[0], boat.z - buoyAt[1]) || 1;
    const across = [-(boat.z - buoyAt[1]) / d, (boat.x - buoyAt[0]) / d];
    const s = (camera.position.x - mid[0]) * across[0] + (camera.position.z - mid[1]) * across[1] < 0 ? -1 : 1;
    // Más cerca de la boya, y algo del lado por donde se trabaja.
    const face = [Math.sin(gap), Math.cos(gap)];
    const away = camera.aspect < 0.9 ? 1.15 : 1.75; // en vertical ya se aleja la cámara
    rig.frame([buoyAt[0] + across[0] * s * away + face[0] * 0.55, 0.62, buoyAt[1] + across[1] * s * away + face[1] * 0.55], [buoyAt[0] * 0.72 + mid[0] * 0.28, 0.36, buoyAt[1] * 0.72 + mid[1] * 0.28]);
    stand();

    const walk = []; // por el borde, de donde cae hasta el hueco
    const parts = Math.ceil(Math.abs(angle) / 0.7);
    for (let i = 1; i <= parts; i++) walk.push({ to: onRim(angle * (1 - i / parts)), speed: 0.3, pose: 'walk' });
    const back = [];
    for (let i = 1; i <= parts; i++) back.push({ to: onRim((angle * i) / parts), speed: 0.3, pose: 'walk' });
    const time = 0.5 + 0.4 * Math.max(0, space);
    const high = 0.12 + 0.12 * Math.max(0, space);
    const inward = { yaw: Math.PI };
    const [slot, right, left] = [HOME, NEW_SPOT, OLD_SPOT].map(onBuoy);
    const low = { pose: 'delve', ...inward };
    skipper.play([
      ...rise(), ...walkAisle(0, 1),
      { time: 0.4, pose: 'crouch', ...inBoat },
      ...grab(fresh, stow, { who: skipper, ...inBoat }),
      { time: 0.35, pose: 'stoop', yaw: 'keep' },
      ...walkAisle(1, cell),
      { to: step, time: 0.5, pose: 'stoop', yaw },
      { to: at, time: 0.45, pose: 'duck', yaw },
      { to: onRim(angle), time, arc: high, pose: 'leap', aboard: buoy, then: () => landed(0.3) },
      { time: 0.3, pose: 'stoop', yaw: 'keep' },
      ...walk,
      { time: 0.5, pose: 'crouch', ...inward },
      ...drop(fresh, right, inward),
      ...grab(old, slot, { who: skipper, ...inward }),
      { time: 0.5, reach: () => { old.handleAt(slot, reachAt).y += 0.03; return reachAt; }, ...inward, pose: 'crouch' },
      ...drop(old, left, { ...low, time: 0.9 }),
      ...grab(fresh, right, { who: skipper, ...inward, time: 0.8 }),
      ...drop(fresh, slot, { ...inward, time: 0.9 }),
      { time: 0.5, pose: 'crouch', ...inward, reach: handle(fresh, slot), then() {
        job.swapped(); // ya da luz: aunque se cierre el juego, está hecha
        sound.award();
      } },
      ...grab(old, left, { who: skipper, ...low, time: 0.8 }),
      { time: 0.5, pose: 'idle', yaw: 'keep' },
      ...back,
      { time: 0.3, pose: 'stoop', yaw: angle },
      { to: at, time, arc: high, pose: 'leap', aboard: true, then: () => landed(0.2) },
      { to: step, time: 0.45, pose: 'duck' },
      { to: [AISLE[cell][0], FLOOR, AISLE[cell][1]], time: 0.45, pose: 'stoop' },
      ...walkAisle(cell, 1),
      { time: 0.4, pose: 'crouch', ...inBoat },
      ...drop(old, stow, inBoat),
      { time: 0.4, pose: 'stoop', yaw: 'keep' },
      ...walkAisle(1, 0),
      ...sitDown(() => {
        end_();
        pelican.shout('¡Bien hecho, capi! Ahora, de vuelta con la batería vieja.', 6);
      }),
    ]);
  }
  function landed(strength) {
    sound.flop(0.4, 0.6);
    view.churn(buoyAt[0], buoyAt[1], strength);
  }

  // ---------- Don Pelícano ----------
  pelican.addGuest({
    get calling() { return job.step === 'offer'; },
    get goal() {
      if (busy()) return '';
      return { meet: `Ve al punto ${pair(MEETING)}`, quote: `Presupuesto en ${pair(MEETING)}`, carry: `Cambia la batería en ${pair(BUOY)}`, back: `Regresa a ${pair(MEETING)}` }[job.step] ?? '';
    },
    greeting: '¡Capi, tenemos una misión!',
    label: () => (job.step === 'offer' ? '¿Qué misión?' : job.active ? 'Sobre la misión…' : ''),
    tell(back, bye) {
      if (job.step === 'offer') {
        dialog.say(`Nos esperan en el punto ${pair(MEETING)}. ¡Vamos!`, [{ label: '¡Vamos!', act() {
          job.accept();
          dialog.close();
        } }, back]);
      } else {
        dialog.say({
          meet: `Nos esperan en el punto ${pair(MEETING)}.`,
          quote: `Nos esperan en ${pair(MEETING)} con el presupuesto.`,
          carry: `Hay que cambiar la batería de la boya, en ${pair(BUOY)}.`,
          back: `Hay que regresar a ${pair(MEETING)} con la batería vieja.`,
        }[job.step], [back, bye]);
      }
    },
  });

  function layBridge(dt) {
    bridge = clamp(bridge + Math.sign(bridging - bridge) * (dt / 1.3), Math.min(bridge, bridging), Math.max(bridge, bridging));
    // Recogida: tumbada a lo largo del borde del muelle.
    start.set(...onDock(-0.28, half - 0.09, deck + 0.012));
    end.set(...onDock(-1.32, half - 0.09, deck + 0.012));
    if (bridge > 0) {
      const e = smooth(0, 1, bridge);
      const [u] = dockSide();
      near.fromArray(boatPoint(rail()));
      near.y += 0.012;
      far.set(...onDock(u, half - 0.14, deck + 0.012));
      near.lerp(far, -0.06);
      start.lerp(far, e);
      end.lerp(near, e);
      end.y += 0.16 * Math.sin(Math.PI * e);
    }
    plank.position.copy(start).add(end).multiplyScalar(0.5);
    plank.lookAt(end);
    plank.scale.set(SIZE, SIZE, start.distanceTo(end));
  }

  return {
    /** El barco debe quedarse quieto. */
    get anchored() { return busy(); },
    /** El jugador está de pie: la figura que maneja no se dibuja. */
    get standing() { return skipper.visible; },
    /** ¿El segmento del mapa deja estela? Solo durante esta misión. */
    get trailing() { return job.active; },
    job,
    update(dt, { playing, firstPerson }) {
      const { step } = job;
      const toMeeting = Math.hypot(boat.x - center[0], boat.z - center[1]);
      const toBuoy = Math.hypot(boat.x - buoyAt[0], boat.z - buoyAt[1]);
      const { uSpot, uTrail, uTrailGlow } = view.shared;
      const wanted = ['meet', 'quote', 'back'].includes(step);
      uSpot.value.set(center[0], center[1], RING, wanted ? 1 - smooth(SEEN[0], SEEN[1], toMeeting) : 0);
      const segment = job.active ? chart()?.segment : null;
      uTrailGlow.value = segment ? 1 : 0;
      if (segment) uTrail.value.set(...plane.toWorld(segment.a), ...plane.toWorld(segment.b));

      if (toBuoy > 6 && !busy()) { // de lejos: la batería se pone en el hueco que mira al barco
        const angle = Math.atan2(boat.x - buoyAt[0], boat.z - buoyAt[1]);
        gap = gaps.reduce((best, g) => (Math.abs(wrap(g - angle)) < Math.abs(wrap(best - angle)) ? g : best));
      }
      float();
      lamp.visible = step === 'back' || step === 'done';

      const speed = Math.hypot(boat.vx, boat.vz);
      const free = playing && !busy() && !dialog.isOpen && !firstPerson && canTalk();
      const inside = toMeeting < MARGIN;
      if (!inside) asked = false;
      if (playing && looking && !chart()?.isOpen) { // vuelve del mapa a la cuenta
        looking = false;
        ask();
      } else if (act === 'quote' && !dialog.isOpen && !looking) {
        if (job.step === 'carry') takeNew();
        else end_();
      } else if (act === 'brief' && !dialog.isOpen) end_(); // cerró a media explicación
      else if (act === 'pay' && !dialog.isOpen) goHome();
      if (playing && mooring) dockIn(dt);

      let label = '';
      let action = null;
      if (free && wanted) {
        if (inside && speed < SLOW && !asked) moor(step === 'back' ? giveOld : step === 'quote' ? () => ask() : () => brief());
        else if (inside && step !== 'back' && asked) {
          label = 'Seguir con el presupuesto';
          action = () => moor(() => (job.step === 'quote' ? ask() : brief()));
        } else if (toMeeting < 3.2 && !asked && (hint -= dt) <= 0) {
          hint = 12;
          shout(inside ? '¡Ahí! Pare el bote.' : 'Ponga el bote dentro del círculo verde.', 5);
        }
      } else if (free && step === 'carry' && toBuoy < BESIDE && speed < SLOW) {
        label = 'Quitar la batería vieja y poner la nueva';
        action = comeAlongside;
      }
      offerButton(label, action);
      if (act === 'brief' && dialog.isOpen) asked = true;

      const step_ = playing || !skipper.visible ? dt : 0;
      const talking = dialog.isOpen && dialog.isTalking && dialog.speaking === 'keeper';
      for (const actor of Object.values(people)) {
        actor.visible = toMeeting < 45;
        actor.lookAt(actor === keeper && busy() ? (dialog.isOpen ? camera.position : skipper.visible ? skipper.position : view.boat.position) : toMeeting < 8 ? view.boat.position : null);
        if (actor.visible || actor.busy) actor.update(step_, actor === keeper && talking);
      }
      skipper.update(step_, false);
      layBridge(step_);
      plank.visible = toMeeting < 60;
      fresh.update(step_);
      old.update(step_);
      for (const battery of [fresh, old]) battery.mesh.visible = Math.hypot(battery.mesh.position.x - boat.x, battery.mesh.position.z - boat.z) < 40;
    },
  };
}
