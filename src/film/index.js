// Los camarógrafos de vida silvestre: encuentro en el muelle, precio del viaje, una hora de fotos (un minuto de juego)
// junto a la isla Pelícano y vuelta. Los datos y la cuenta están en trip.js; las cámaras, en gear.js.
import * as THREE from '../three.js';
import { SIZE, createActor } from '../biologist/actor.js';
import { createPlane } from '../chart/plane.js';
import { BURN, PRICE } from '../economy/prices.js';
import { readAmount } from '../buoys/job.js';
import { colones, number, pair } from '../format.js';
import { loadModels } from '../talk/index.js';
import { unpack } from '../talk/pack.js';
import { box, createBuilder } from '../visual/geometry.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';
import { createFinder } from './finder.js';
import { createGear } from './gear.js';
import { FARE, ISLAND, PICKUP, SHOOT, createTrip, fare } from './trip.js';

const DOCK = 'muelle_camarografos'; // en golfito_map.json
const ROCKS = 'repisa_isla';        // las rocas de los pelícanos
const DECK = 1.35;                  // m: altura del muelle (golfito_props.js)
const MARGIN = 0.9;                 // unidades (20 m): lo que puede fallar el barco y seguir dentro del círculo
const RING = 0.95;
const SEEN = [4, 7];                // el círculo se ve entero a menos de 90 m y desaparece a 155 m
const SLOW = 0.6;                   // m/s: parado
const FLOOR = 0.05;                 // fondo del barco
const AISLE = [[-0.1, 0.46], [-0.02, 0.135], [0, -0.2], [0, -0.55]]; // huecos entre las bancas: x, z
const SEATS = { oscar: { at: [0.1, FLOOR, 0.31], yaw: Math.PI - 0.2 }, lucia: { at: [-0.09, FLOOR, -0.03], yaw: 0.25 } };
const BOW = [0, 0.27, -0.68];       // de pie en la proa, fuera del toldo
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Como createBuoyCrew (src/buoys). openIsland(): abre la zona de la isla · canvas: el del juego, para las fotos. */
export function createFilmCrew({ view, camera, canvas, map, world, boat, previous, profile, sound, pelican, chart, canTalk, rig, openIsland }) {
  const { relief } = world;
  const M = map.prop_scale;
  const plane = createPlane(relief);
  const center = plane.toWorld(PICKUP);
  const site = plane.toWorld(ISLAND);
  const trip = createTrip({ state: profile.film, save: profile.save });
  const birds = world.props.find((p) => p.id === ROCKS).perches;
  const island = birds.reduce((s, b) => [s[0] + b.x / birds.length, s[1] + b.z / birds.length], [0, 0]);

  // ---------- Muelle: u a lo largo, v hacia el círculo ----------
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
  const onDock = (u, v, y = deck) => [a[0] + along[0] * (middle + u) + out[0] * v, y, a[1] + along[1] * (middle + u) + out[1] * v];
  const facing = (dir, sign = 1) => Math.atan2(dir[0] * sign, dir[1] * sign);
  const toBoat = facing(out);
  const parallel = Math.atan2(-along[0], -along[1]);

  // ---------- Gente ----------
  const POST = { oscar: [0.05, -0.02], lucia: [-0.42, 0.06] };
  let people = null; // se esculpen en otro hilo al empezar a jugar, y solo si aún hay misión
  let oscar;
  let lucia;
  let called = false;
  function callPeople() {
    called = true;
    const models = loadModels(Object.keys(POST));
    Promise.all(Object.values(models)).then(([video, photo]) => {
      const dress = (id, data, kind) => {
        const actor = createActor(view, { outfits: { [id]: () => unpack(data) }, first: id });
        return { actor, gear: createGear(view, kind, actor.bones), raised: false };
      };
      const made = { oscar: dress('oscar', video, 'video'), lucia: dress('lucia', photo, 'photo') };
      oscar = made.oscar.actor;
      lucia = made.lucia.actor;
      lucia.height = 0.95;
      for (const { actor } of Object.values(made)) actor.visible = !gone;
      people = made;
      settle();
    }).catch((error) => console.warn('Sin los camarógrafos.', error));
  }
  /** Terminada la misión y lejos del muelle, dejan libre la memoria. */
  function sayGoodbye() {
    for (const { actor, gear } of Object.values(people)) {
      gear.dispose();
      actor.dispose();
    }
    plank.removeFromParent();
    plank.geometry.dispose();
    people = null;
  }
  const { dialog } = pelican;
  dialog.cast.oscar = { name: 'Óscar, camarógrafo de vida silvestre', voice: 'human' };
  const raise = (on, ...who) => { for (const id of who.length ? who : ['oscar', 'lucia']) people[id].raised = on; };
  function settle() {
    raise(false);
    for (const [id, { actor }] of Object.entries(people)) {
      if (trip.aboard) actor.place({ ...SEATS[id], aboard: true, pose: 'sit' });
      else actor.place({ at: onDock(...POST[id]), yaw: toBoat + (id === 'lucia' ? 0.2 : 0), pose: 'rest' });
    }
  }
  if (trip.active) openIsland();

  // ---------- Pasarela ----------
  const wood = createBuilder();
  for (const s of [-1, 1]) wood.add(box(0.19, 0.045, 1, s * 0.1, 0, 0), { color: '#8a6f4e', kind: KIND.wood, grain: 2 });
  const plank = new THREE.Mesh(wood.build(), createSolidMaterial(view.shared, { uniforms: { uAbsorption: view.absorption }, defines: { DRY: '' } }));
  plank.layers.enable(1);
  view.scene.add(plank);
  let bridge = 0;
  let bridging = 0;
  const [end, start, near, far] = Array.from({ length: 4 }, () => new THREE.Vector3());

  // ---------- Estado ----------
  let gone = false;     // en el bote compartido no está nadie de las misiones
  let act = null;       // 'moor', 'brief', 'quote', 'board', 'shoot', 'land' o 'pay'
  let asked = false;    // el jugador dejó la cuenta para luego
  let looking = false;  // está mirando el mapa en mitad de la cuenta
  let hint = 0;
  let mooring = null;
  let side = 1;         // banda del barco que da al muelle
  let left = 0;         // s de fotos que quedan
  let shots = [];       // planos que faltan
  let click = 0;        // s hasta la próxima foto
  let seen = null;      // plano que se está viendo
  const point = new THREE.Vector3();
  const head = new THREE.Vector3();
  const target = new THREE.Vector3(island[0], 0.45, island[1]);
  const finder = createFinder(canvas);

  const button = document.body.appendChild(Object.assign(document.createElement('button'), { id: 'film', type: 'button', hidden: true }));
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
  const shout = (text, time) => pelican.shout(text, time, () => project(people ? oscar.top(head) : head.fromArray(onDock(0, 0, deck + 0.5))));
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
  function finish() {
    act = mooring = null;
    rig.frame();
    document.body.classList.remove('scene');
  }

  // ---------- El barco se acomoda y se queda quieto ----------
  function moorAt(spot, heading, then) {
    begin('moor');
    const turn = wrap(heading - boat.heading);
    mooring = { x: boat.x, z: boat.z, heading: boat.heading, spot, turn: Math.abs(turn) < Math.PI / 2 ? turn : wrap(turn + Math.PI), k: 0, then };
  }
  function glide(dt) {
    const m = mooring;
    const before = m.k;
    m.k = Math.min(1, m.k + dt / 1.8);
    const e = smooth(0, 1, m.k);
    Object.assign(boat, { x: m.x + (m.spot[0] - m.x) * e, z: m.z + (m.spot[1] - m.z) * e, heading: m.heading + m.turn * e, vx: 0, vz: 0, omega: 0 });
    Object.assign(previous, boat);
    if (m.k === 1 && before < 1) m.then();
  }
  /** Banda del barco que mira hacia `dir`: 1 o -1, en la x del barco. */
  const sideTo = (dir) => Math.sign(dir[0] * Math.cos(boat.heading) - dir[1] * Math.sin(boat.heading)) || 1;
  function moor(then) {
    moorAt(center, parallel, () => {
      side = sideTo([-out[0], -out[1]]);
      then();
    });
    const [x, , z] = onDock(0.7, 1.25);
    rig.frame([x, deck + 0.6, z], onDock(-0.16, -0.05, deck + (camera.aspect < 0.9 ? -0.1 : 0.22))); // en vertical el diálogo tapa la mitad de abajo
  }

  // ---------- Conversación ----------
  const say = (text, choices, ask) => dialog.say(text, choices, 'talk', ask);
  const open = () => { if (!dialog.isOpen) dialog.open('oscar'); };
  const lines = [
    { text: '¡Hola, capi! Somos Óscar y Lucía, camarógrafos de vida silvestre. Venimos a fotografiar a los pelícanos pardos de la isla Pelícano.', poses: ['explain', 'wave'] },
    { text: `Queremos que nos lleve al punto ${pair(ISLAND)}, al lado de la isla, nos espere un ratito mientras hacemos las fotos y nos traiga de vuelta a este mismo muelle, en ${pair(PICKUP)}.`, poses: ['point', 'listen'] },
    { text: `Antes de salir, hablemos del precio. Usted cobra ${colones(FARE)} de traslado por cada kilómetro, más la gasolina. El litro cuesta ${colones(PRICE)} y su bote gasta ${number(BURN)} litros por kilómetro.`, poses: ['count', 'think'] },
    { text: 'Un consejo: marque los dos puntos en el mapa y saque la distancia con las coordenadas. Redondéela a un decimal y recuerde que son dos viajes: ida y vuelta.', poses: ['explain', 'listen'] },
  ];
  const facts = [
    `Salida y regreso: ${pair(PICKUP)}`, `Isla Pelícano: ${pair(ISLAND)}`, `Traslado: ${colones(FARE)} por km`,
    `Gasolina: ${colones(PRICE)} por litro`, `Gasto: ${number(BURN)} litros por km`, 'Distancia: con un decimal',
  ];
  let manner = ['rest', 'rest']; // postura de cada uno mientras se habla
  function brief(i = 0) {
    act = 'brief';
    asked = true;
    open();
    manner = lines[i].poses;
    const more = i < lines.length - 1;
    say(lines[i].text, [{ label: more ? 'Siguiente' : 'Entendido', act: () => (more ? brief(i + 1) : (trip.explained(), ask())) }]);
  }
  function ask(text = '¿Cuánto nos cobra en total por llevarnos y traernos, sumando el traslado y la gasolina?', poses = ['explain', 'think']) {
    act = 'quote';
    asked = true;
    open();
    manner = poses;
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
    if (amount === null) return ask('Escriba solo el número del total, sin puntos ni comas.');
    if (!trip.answer(amount)) return ask('Mmm, no nos sale esa cuenta. Revise la distancia de ida y vuelta, los litros que gasta y el traslado. ¿Cuánto sería en total?', ['count', 'think']);
    sound.award();
    manner = ['cheer', 'cheer'];
    return say(`¡Correcto, ${colones(fare())}! Trato hecho: le pagamos al volver. ¡Vámonos, Lucía!`, [{ label: 'Suban a bordo', act: dialog.close }]);
  }

  // ---------- Del muelle al barco y vuelta ----------
  const sill = () => [side * 0.17, 0.13, AISLE[1][1]];
  const rail = () => [side * 0.3, 0.232, AISLE[1][1]];
  const railAt = () => view.boat.localToWorld(point.set(...rail())).toArray();
  const dockSide = () => {
    const p = railAt();
    return (p[0] - a[0]) * along[0] + (p[2] - a[1]) * along[1] - middle;
  };
  const bridgeAt = (t) => { // 0 = borda, 1 = muelle
    near.fromArray(railAt());
    return near.lerp(far.set(...onDock(dockSide(), half - 0.06, deck)), t).toArray().map((v, i) => (i === 1 ? v + 0.02 : v));
  };
  const cell = (i) => [AISLE[i][0], FLOOR, AISLE[i][1]];
  const aboard = () => [
    { to: () => onDock(dockSide(), half - 0.12), speed: 0.4, pose: 'carry' },
    { to: () => bridgeAt(0.95), time: 0.5, pose: 'carry' },
    { to: () => bridgeAt(0.4), speed: 0.36, pose: 'carry' },
    { to: () => bridgeAt(0.16), time: 0.5, pose: 'duck' },
    { to: rail, time: 0.4, pose: 'duck', aboard: true, then: () => sound.flop(0.25, 0.5) },
    { to: sill, time: 0.45, pose: 'duck' },
    { to: cell(1), time: 0.45, pose: 'stoop' },
  ];
  const ashore = (id) => [
    { to: cell(1), time: 0.7, pose: 'stoop' },
    { to: sill, time: 0.5, pose: 'stoop', yaw: side * Math.PI / 2 },
    { to: rail, time: 0.5, pose: 'duck', yaw: side * Math.PI / 2 },
    { to: () => bridgeAt(0.16), time: 0.4, pose: 'duck', aboard: false },
    { to: () => bridgeAt(0.4), time: 0.55, pose: 'carry' },
    { to: () => bridgeAt(1), speed: 0.36, pose: 'carry' },
    { to: () => onDock(...POST[id]), speed: 0.4, pose: 'carry' },
  ];
  const sit = (id, then) => [
    { to: SEATS[id].at, time: 0.8, pose: 'sit', yaw: SEATS[id].yaw },
    { time: 0.35, pose: 'sit', yaw: SEATS[id].yaw, then },
  ];
  /** De un hueco a otro del barco, pasando por encima de las bancas. */
  function walkAisle(from, to) {
    const steps = [];
    for (let i = from; i !== to;) {
      i += Math.sign(to - from);
      steps.push({ to: cell(i), time: 0.75, arc: 0.135, pose: 'stoop' });
    }
    return steps;
  }
  /** Llama a `then` cuando los dos han terminado. */
  function both(then) {
    let n = 2;
    return () => { if (--n === 0) then(); };
  }
  function plankShot() {
    const [x, , z] = onDock(1.75, 1.0);
    rig.frame([x, deck + 0.62, z], onDock(0.02, 0.72, deck + 0.05));
  }
  function comeAboard() {
    begin('board');
    plankShot();
    bridging = 1;
    const ready = both(() => {
      bridging = 0;
      finish();
      shout(`¡Listos! Vamos al punto ${pair(ISLAND)}, capi.`, 6);
    });
    oscar.play([ // tiende la pasarela y pasa primero
      { time: 0.4, pose: 'crouch', yaw: toBoat }, { time: 1.1, pose: 'crouch', yaw: 'keep' }, { time: 0.4, pose: 'idle', yaw: 'keep' },
      ...aboard(), ...sit('oscar', ready),
    ]);
    lucia.play([{ time: 4.6, pose: 'wave', yaw: toBoat }, ...aboard(), ...sit('lucia', ready)]);
  }
  function goAshore() {
    begin('land');
    plankShot();
    bridging = 1;
    const ready = both(pay);
    const turnBack = { time: 0.5, pose: 'rest', yaw: toBoat };
    lucia.play([{ time: 1.5, pose: 'sit', yaw: 'keep' }, ...ashore('lucia'), { ...turnBack, then: ready }]);
    oscar.play([{ time: 4.2, pose: 'sit', yaw: 'keep' }, ...ashore('oscar'), { ...turnBack, then: ready }]);
  }
  function pay() {
    act = 'pay';
    bridging = 0;
    // Se cobra antes de hablar: si se cierra el juego aquí, el dinero ya es del jugador.
    const total = fare();
    trip.finish();
    profile.wallet.tip(total);
    sound.coins();
    const [x, , z] = onDock(0.7, 1.25);
    rig.frame([x, deck + 0.6, z], onDock(-0.16, -0.05, deck + (camera.aspect < 0.9 ? -0.1 : 0.22)));
    manner = ['explain', 'cheer'];
    open();
    say(`¡Qué fotos más lindas nos llevamos! Aquí tiene lo acordado: ${colones(total)}. ¡Pura vida, capi!`, [{ label: '¡Con gusto!', act: dialog.close }]);
  }

  // ---------- Las fotos, desde el barco ----------
  const inBoat = (p) => view.boat.localToWorld(point.set(...p)).toArray();
  /** Planos de la escena: { from: s en que empieza, view: visor, set() }. */
  function storyboard(s) {
    const dir = [island[0] - site[0], island[1] - site[1]];
    const d = Math.hypot(...dir);
    dir[0] /= d;
    dir[1] /= d;
    /** Ejes: hacia la isla y hacia la proa, desde el barco. */
    const bow = [-Math.sin(boat.heading), -Math.cos(boat.heading)];
    const at = (to, ahead, y) => [boat.x + dir[0] * to + bow[0] * ahead, y, boat.z + dir[1] * to + bow[1] * ahead];
    const bird = (i, far, y, swing) => () => {
      const p = birds[i % birds.length];
      const c = Math.cos(swing);
      const n = Math.sin(swing);
      const back = [-dir[0] * c + dir[1] * n, -dir[1] * c - dir[0] * n];
      return { eye: [p.x + back[0] * far, p.y + y, p.z + back[1] * far], at: [p.x, p.y + 0.24, p.z], bird: i };
    };
    return [
      { from: 0, shot: () => [at(-1.9, 0.9, 0.95), at(0.6, 0.15, 0.4)] },                     // los dos se colocan
      { from: 9, shot: () => [at(0.95, 1.25, 0.62), at(0, 0.68, 0.6)] },                       // Óscar graba en la proa
      { from: 15, look: 'video', shot: bird(0, 0.95, 0.36, -0.45), act: 'look' }, // lo que ve la cámara de video
      { from: 22, shot: () => [at(1.0, -0.42, 0.44), at(0, -0.12, 0.38)] },                    // Lucía, desde fuera de la borda
      { from: 27, look: 'photo', shot: bird(3, 0.82, 0.3, 0.8), act: 'preen' }, // y sus fotos
      { from: 33, look: 'photo', shot: bird(2, 0.88, 0.34, 0.35), act: 'stretch' },
      { from: 39, shot: () => [at(-1.25, 1.25, 0.78), at(1.5, 0.05, 0.42)] },                   // por encima del hombro, con la isla al fondo
      { from: 45, look: 'video', shot: () => [[island[0] - dir[0] * 3.1, 0.85, island[1] - dir[1] * 3.1], [island[0], 0.3, island[1]]] },
      { from: 51, shot: () => [at(0.85, 0.5, 0.6), at(0, 0.3, 0.46)], then: () => { // miran cómo quedaron y se sientan
        raise(false);
        oscar.play([{ time: 2.6, pose: 'review', yaw: 'keep' }, { to: cell(3), time: 0.6, pose: 'stoop' }, ...walkAisle(3, 1), ...sit('oscar')]);
        lucia.play([{ time: 2.2, pose: 'review', yaw: 'keep' }, { time: 0.9, pose: 'cheer', yaw: 'keep' }, { to: SEATS.lucia.at, time: 0.8, pose: 'sit', yaw: SEATS.lucia.yaw }]);
      } },
    ].map((shot) => ({ ...shot, side: s }));
  }
  /** De noche o con lluvia esperan a la mañana: las fotos se ven siempre. La escena dura 0.2 del ciclo. */
  function goodLight(then) {
    if (view.time > 0.05 && view.time < 0.16) return then();
    const fade = document.getElementById('fade');
    fade.classList.add('on');
    return setTimeout(() => {
      view.setTime(0.1);
      then();
      shout('¡Con la luz de la mañana, las mejores fotos!', 4);
      setTimeout(() => fade.classList.remove('on'), 500);
    }, 420);
  }
  function shoot() {
    begin('shoot');
    const toward = [island[0] - boat.x, island[1] - boat.z];
    const s = sideTo(toward);
    const outward = s * Math.PI / 2; // de cara a la isla, en ejes del barco
    left = SHOOT;
    shots = storyboard(s);
    seen = null;
    finder.open();
    shout('¡Ahí están! Despacito, que no se asusten.', 4);
    // Lucía deja pasar a Óscar hacia la proa y se asoma por la borda.
    oscar.play([
      { to: cell(1), time: 0.7, pose: 'stoop' }, ...walkAisle(1, 3),
      { to: BOW, time: 0.8, arc: 0.08, pose: 'stoop' },
      { to: BOW, time: 0.5, pose: 'idle', yaw: outward, then: () => raise(true, 'oscar') },
      { time: 17, pose: 'film', yaw: outward },
      { time: 0.1, pose: 'film', yaw: 'keep', then: () => raise(false, 'oscar') },
      { time: 3.2, pose: 'point', yaw: outward },
      { time: 0.3, pose: 'rest', yaw: 'keep', then: () => raise(true, 'oscar') },
      { time: 0.5, pose: 'film', yaw: outward },
    ]);
    lucia.play([
      { time: 4, pose: 'sit', yaw: 'keep' },
      { to: cell(1), time: 0.7, pose: 'stoop' },
      { to: [s * 0.09, FLOOR, AISLE[1][1]], time: 0.5, pose: 'stoop', yaw: outward, then: () => raise(true, 'lucia') },
      { time: 9, pose: 'snap', yaw: outward },
      { time: 0.1, pose: 'snap', yaw: 'keep', then: () => raise(false, 'lucia') },
      { time: 2.4, pose: 'review', yaw: 'keep' },
      { time: 0.3, pose: 'review', yaw: 'keep', then: () => raise(true, 'lucia') },
      { time: 13, pose: 'low', yaw: outward },
      { time: 0.5, pose: 'snap', yaw: outward },
    ]);
  }
  function shooting(dt) {
    left = Math.max(0, left - dt);
    const t = SHOOT - left;
    if (shots.length && t >= shots[0].from) {
      seen = shots.shift();
      const shot = seen.shot();
      const [eye, at] = shot.eye ? [shot.eye, shot.at] : shot;
      if (shot.eye) {
        // Retrato: sombra fina alrededor del ave y el fondo suave, como con un teleobjetivo.
        world.askBird(shot.bird, seen.act, 4);
        view.focusShadow({ x: at[0], y: at[1], z: at[2], radius: 0.6, size: 1024 });
        view.focusLens(Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]));
      } else {
        view.focusShadow(seen.look ? { x: island[0], y: 0.35, z: island[1], radius: 1.1, size: 1024 } : null);
        view.focusLens(null);
      }
      rig.frame(eye, at, t > 0.5); // el primer plano llega suave; los demás, de corte
      finder.look(seen.look);
      click = seen.look === 'photo' ? 1.1 : 1.6;
      seen.then?.();
    }
    // Obturador: se ve el parpadeo en el visor y, en los demás planos, se oye.
    if (people.lucia.raised && t > 8 && (click -= dt) <= 0) {
      const framed = seen?.look === 'photo';
      click = framed ? 1.7 : 1.5 + Math.random() * 2;
      if (seen?.look !== 'video') sound.shutter();
      if (framed) finder.snap();
    }
    finder.time(left);
    if (left > 0) return;
    finder.close();
    view.focusShadow(null);
    view.focusLens(null);
    trip.shot();
    sound.award();
    finish();
    settle(); // ya están sentados: solo por si el juego iba lento
    shout(`¡Quedaron preciosas! Ahora, de vuelta al muelle, en ${pair(PICKUP)}.`, 7);
  }

  // ---------- Don Pelícano ----------
  pelican.addGuest({
    solo: true, // llenan el bote
    get calling() { return trip.step === 'offer'; },
    get goal() {
      if (busy()) return '';
      return { meet: `Recoge a los camarógrafos en ${pair(PICKUP)}`, quote: `Precio del viaje en ${pair(PICKUP)}`, ride: `Lleva a los camarógrafos a ${pair(ISLAND)}`, home: `Devuélvelos a ${pair(PICKUP)}` }[trip.step] ?? '';
    },
    greeting: '¡Capi, hay trabajo! Dos camarógrafos quieren fotografiar a mis primos.',
    label: () => (trip.step === 'offer' ? 'Los camarógrafos' : trip.active ? 'Sobre los camarógrafos…' : ''),
    tell(back, bye) {
      if (trip.step === 'offer') {
        return dialog.say(`Son camarógrafos de vida silvestre y te esperan en el muelle del punto ${pair(PICKUP)}. Quieren ir a la isla Pelícano. ¿Los llevas?`, [
          { label: 'Yo los llevo', act() {
            trip.accept();
            openIsland();
            dialog.say(`¡Eso! Busca el punto ${pair(PICKUP)} con los ejes del mapa: primero X, a lo ancho; luego Y, hacia arriba. Ellos te dirán los datos para el precio.`, [back, bye]);
          } }, back,
        ]);
      }
      return dialog.say({
        meet: `Te esperan en el muelle del punto ${pair(PICKUP)}. Búscalo con los ejes del mapa y para el bote dentro del círculo verde.`,
        quote: `Están en ${pair(PICKUP)}, esperando que les digas el precio del viaje.`,
        ride: `Llévalos al punto ${pair(ISLAND)}, al lado de la isla Pelícano, y para el bote dentro del círculo verde.`,
        home: `Ya tienen sus fotos. Devuélvelos al muelle, en ${pair(PICKUP)}, y te pagan.`,
      }[trip.step], [back, bye]);
    },
  });

  function layBridge(dt) {
    bridge = clamp(bridge + Math.sign(bridging - bridge) * (dt / 1.3), Math.min(bridge, bridging), Math.max(bridge, bridging));
    start.set(...onDock(0.35, half - 0.09, deck + 0.012)); // recogida en el borde del muelle
    end.set(...onDock(1.39, half - 0.09, deck + 0.012));
    if (bridge > 0) {
      const e = smooth(0, 1, bridge);
      near.fromArray(railAt());
      near.y += 0.012;
      far.set(...onDock(dockSide(), half - 0.14, deck + 0.012));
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
    /** El segmento del mapa deja estela en el agua. */
    get trailing() { return trip.active; },
    trip,
    /** absent: en el bote compartido no viaja nadie de las misiones. */
    update(dt, { playing, firstPerson, absent = false }) {
      if (absent !== gone) {
        gone = absent;
        for (const { actor } of Object.values(people ?? {})) actor.visible = !absent;
        plank.visible = !absent;
      }
      if (trip.step === 'done' && !people) return;
      if (absent) return;
      if (!called && playing) callPeople();
      if (trip.step === 'done' && !busy() && Math.hypot(boat.x - center[0], boat.z - center[1]) > 20) return void sayGoodbye();
      const { step } = trip;
      const toDock = Math.hypot(boat.x - center[0], boat.z - center[1]);
      const atDock = step === 'meet' || step === 'quote' || step === 'home';
      const goal = atDock ? center : step === 'ride' ? site : null;
      const away = goal ? Math.hypot(boat.x - goal[0], boat.z - goal[1]) : Infinity;
      const { uSpot, uTrail, uTrailGlow } = view.shared;
      if (goal && !busy() && uSpot.value.w <= 0) uSpot.value.set(goal[0], goal[1], RING, 1 - smooth(SEEN[0], SEEN[1], away));
      const segment = trip.active ? chart()?.segment : null;
      if (segment) {
        uTrailGlow.value = 1;
        uTrail.value.set(...plane.toWorld(segment.a), ...plane.toWorld(segment.b));
      }

      const speed = Math.hypot(boat.vx, boat.vz);
      const free = people && playing && !busy() && !dialog.isOpen && !firstPerson && canTalk();
      const inside = away < MARGIN;
      if (!inside) asked = false;
      if (playing && looking && !chart()?.isOpen) { // vuelve del mapa a la cuenta
        looking = false;
        ask();
      } else if (act === 'quote' && !dialog.isOpen && !looking) {
        if (step === 'ride') comeAboard(); else finish();
      } else if ((act === 'brief' || act === 'pay') && !dialog.isOpen) finish();
      if (playing && mooring) glide(dt);
      if (playing && act === 'shoot') shooting(dt);

      let label = '';
      let action = null;
      if (free && goal) {
        if (inside && speed < SLOW && !asked) {
          if (step === 'ride') {
            const d = [island[0] - site[0], island[1] - site[1]];
            moorAt(site, Math.atan2(d[1], -d[0]), () => goodLight(shoot)); // de costado a la isla
          } else moor(step === 'home' ? goAshore : step === 'quote' ? () => ask() : () => brief());
        } else if (inside && atDock && asked) {
          label = 'Seguir con el precio del viaje';
          action = () => moor(() => (trip.step === 'quote' ? ask() : brief()));
        } else if (away < 3.2 && !asked && (hint -= dt) <= 0) {
          hint = 12;
          shout(inside ? '¡Aquí es! Pare el bote.' : 'Ponga el bote dentro del círculo verde.', 5);
        }
      }
      offerButton(label, action);

      // ---------- Gente ----------
      const real = playing ? dt : 0;
      const talking = dialog.isOpen && dialog.speaking === 'oscar';
      const near_ = trip.aboard || toDock < 45;
      if (people) Object.entries(people).forEach(([id, { actor, gear, raised }], i) => {
        actor.visible = near_;
        if (!near_ && !actor.busy) return;
        if (!actor.busy && actor.aboard === false) {
          const waving = step === 'meet' && !busy() && toDock < 14;
          actor.setPose(talking ? (i === 0 && !dialog.isTalking && manner[0] !== 'cheer' ? 'rest' : manner[i]) : waving ? 'wave' : id === 'lucia' ? 'review' : 'rest');
        }
        // Se miran al hablar, miran al capitán y, con la cámara en alto, a los pelícanos.
        actor.lookAt(raised ? false : act === 'shoot' ? target : talking ? (i === 0 || !dialog.isTalking ? camera.position : oscar.position) : trip.aboard ? null : toDock < 8 ? view.boat.position : null);
        actor.update(real, i === 0 && talking && dialog.isTalking);
        gear.update(real, raised);
      });
      layBridge(real);
      plank.visible = toDock < 60;
    },
  };
}
