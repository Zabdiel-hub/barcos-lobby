// Movimiento de las personas que andan por ahí (el biólogo, el equipo de las boyas, los camarógrafos): posturas de los huesos y una cola de pasos (andar, saltar, sentarse, nadar).
// No sabe nada de la misión. Puede ir suelto por el mundo o subido al barco.
import * as THREE from '../three.js';
import { addLiving } from '../visual/detail.js';
import { createSolidMaterial } from '../visual/solidMaterial.js';
import { waveHeight } from '../visual/waves.js';
import { OUTFITS, clamp, createSkeleton, smooth } from './body.js';
import { createReach } from './reach.js';

export const SIZE = 0.3;    // unidades del juego por metro: como los muelles
const HIPS = 0.5;           // m: altura de la cadera sentado, y eje de la voltereta
const STRIDE = 0.68;        // m por paso
const AFLOAT = 1.45;        // m de cuerpo bajo el agua cuando flota
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Ángulos por hueso [x, y, z] y altura de la cadera (dy, en metros). t: s · f: fase del paso.
const REST = { armL: [0.03, 0, 0.05], armR: [0.03, 0, -0.05], foreL: [-0.16, 0, 0], foreR: [-0.16, 0, 0] };
const SEATED = {
  dy: -0.45, spine: [0.1, 0, 0], chest: [0.06, 0, 0],
  legL: [-1.5, 0.13, 0], legR: [-1.5, -0.13, 0], shinL: [1.42, 0, 0], shinR: [1.42, 0, 0], footL: [0.06, 0, 0], footR: [0.06, 0, 0],
};
// La cámara en el ojo: la derecha agarra el cuerpo y la izquierda sostiene el objetivo desde abajo (src/film/gear.js).
const AIM_PHOTO = { neck: [0, 0, 0], head: [0, 0, 0], armR: [-1.17, 0.6, -0.02], foreR: [-2.08, 0.11, 0], armL: [-1.13, -0.61, -0.2], foreL: [-1.71, -0.12, 0] };
const AIM_VIDEO = { neck: [0, 0, 0], head: [0, 0, 0], armR: [-1.11, 0.63, -0.09], foreR: [-1.9, -0.11, 0], armL: [-0.99, -0.58, -0.05], foreL: [-1.83, -0.13, 0] };
const HOLD = { armR: [0.53, 0.59, -0.15], foreR: [-1.89, 0.11, 0] }; // la derecha en la cámara colgada
const POSES = {
  idle: (t) => ({ ...REST, spine: [0.012 * Math.sin(t * 1.7), 0, 0.02 * Math.sin(t * 0.6)], chest: [-0.02 + 0.02 * Math.sin(t * 1.7), 0.04 * Math.sin(t * 0.37), 0], hips: [0, 0, -0.02 * Math.sin(t * 0.6)] }),
  wave: (t) => ({ ...POSES.idle(t), armR: [-0.12, 0, -1.3 + 0.05 * Math.sin(t * 3.4)], foreR: [-0.1, 0, -1.35 + 0.34 * Math.sin(t * 6.8)], handR: [0, 0, -0.16 * Math.sin(t * 6.8 - 0.7)], chest: [-0.03, 0, 0.05] }),
  walk(t, f) {
    const s = Math.sin(f);
    const c = Math.cos(f);
    return {
      dy: -0.022 + 0.018 * Math.cos(2 * f), hips: [0.02, 0.09 * s, 0.025 * c], spine: [0.045, -0.1 * s, -0.02 * c], chest: [0.02, -0.1 * s, 0],
      legL: [-0.05 - 0.46 * s, 0, 0], shinL: [0.1 + 0.78 * Math.max(0, c) ** 1.3, 0, 0], footL: [0.12 * s - 0.05, 0, 0],
      legR: [-0.05 + 0.46 * s, 0, 0], shinR: [0.1 + 0.78 * Math.max(0, -c) ** 1.3, 0, 0], footR: [-0.12 * s - 0.05, 0, 0],
      armL: [0.42 * s, 0, 0.07], armR: [-0.42 * s, 0, -0.07], foreL: [-0.32 - 0.16 * s, 0, 0], foreR: [-0.32 + 0.16 * s, 0, 0],
    };
  },
  /** Agachado, para pasar bajo el toldo. */
  stoop(t, f) {
    const s = Math.sin(f);
    return {
      dy: -0.24, spine: [0.45, 0, 0], chest: [0.4, 0, 0], neck: [-0.35, 0, 0], head: [-0.2, 0, 0],
      legL: [-0.95 - 0.3 * s, 0, 0], legR: [-0.95 + 0.3 * s, 0, 0], shinL: [1.35 + 0.25 * s, 0, 0], shinR: [1.35 - 0.25 * s, 0, 0], footL: [-0.35, 0, 0], footR: [-0.35, 0, 0],
      armL: [-0.75, 0, 0.45], armR: [-0.75, 0, -0.45], foreL: [-0.5, 0, 0], foreR: [-0.5, 0, 0],
    };
  },
  /** Zancada de un lado a otro: muelle, borda. */
  stride: () => ({
    dy: -0.13, spine: [0.38, 0, 0], chest: [0.3, 0, 0], neck: [-0.25, 0, 0], legL: [-1.15, 0, 0], shinL: [1.05, 0, 0], legR: [0.2, 0, 0], shinR: [0.55, 0, 0],
    armL: [-0.6, 0, 0.7], armR: [-0.4, 0, -0.75], foreL: [-0.5, 0, 0], foreR: [-0.5, 0, 0],
  }),
  sit: (t) => ({
    ...SEATED, spine: [0.1 + 0.012 * Math.sin(t * 1.7), 0.05 * Math.sin(t * 0.23), 0],
    armL: [-0.62, 0, 0.1], armR: [-0.62, 0, -0.1], foreL: [-0.72, 0.25, 0], foreR: [-0.72, -0.25, 0], handL: [0.3, 0, 0], handR: [0.3, 0, 0],
  }),
  /** En la borda, de espaldas al agua, con una mano en la máscara. */
  edge: (t) => ({ ...SEATED, armR: [-1.5, 0, 0.28], foreR: [-1.75, 0.15, 0.1], armL: [0.25, 0, 0.28], foreL: [-0.25, 0, 0], head: [0.06 * Math.sin(t * 1.3), 0, 0] }),
  tuck: () => ({ ...SEATED, legL: [-1.75, 0.1, 0], legR: [-1.75, -0.1, 0], shinL: [0.9, 0, 0], shinR: [0.9, 0, 0], footL: [0.7, 0, 0], footR: [0.7, 0, 0], armR: [-1.5, 0, 0.28], foreR: [-1.75, 0.15, 0.1], armL: [-0.6, 0, 0.1], foreL: [-1, 0, 0], neck: [0.3, 0, 0] }),
  /** Flotando derecho. */
  tread: (t) => ({
    spine: [0.06, 0, 0], neck: [-0.12, 0, 0], legL: [-0.3 - 0.3 * Math.sin(t * 4.2), 0, 0], legR: [-0.3 + 0.3 * Math.sin(t * 4.2), 0, 0], shinL: [0.5, 0, 0], shinR: [0.5, 0, 0], footL: [0.8, 0, 0], footR: [0.8, 0, 0],
    armL: [-0.5, 0, 0.95 + 0.2 * Math.sin(t * 2.6)], armR: [-0.5, 0, -0.95 - 0.2 * Math.sin(t * 2.6)], foreL: [-0.6, 0, 0.3], foreR: [-0.6, 0, -0.3],
  }),
  hail: (t) => ({ ...POSES.tread(t), armR: [-0.1, 0, -2.75 + 0.1 * Math.sin(t * 5)], foreR: [0, 0, -0.25 + 0.4 * Math.sin(t * 5.6)] }),
  swim: (t) => ({ ...POSES.tread(t), spine: [0.25, 0, 0], neck: [-0.4, 0, 0], legL: [0.15 - 0.3 * Math.sin(t * 6), 0, 0], legR: [0.15 + 0.3 * Math.sin(t * 6), 0, 0], armL: [-1.5 + 0.5 * Math.sin(t * 3), 0, 0.4], armR: [-1.5 - 0.5 * Math.sin(t * 3), 0, -0.4] }),
  /** Agachado para dejar o recoger algo del suelo. */
  crouch: (t) => ({
    dy: -0.43, spine: [0.5 + 0.01 * Math.sin(t * 1.7), 0, 0], chest: [0.36, 0, 0], neck: [-0.1, 0, 0], head: [0.1, 0, 0],
    legL: [-1.55, 0.22, 0], legR: [-1.55, -0.22, 0], shinL: [1.95, 0, 0], shinR: [1.95, 0, 0], footL: [-0.4, 0, 0], footR: [-0.4, 0, 0],
    armL: [-0.75, 0, 0.12], foreL: [-0.5, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-0.4, 0, 0],
  }),
  /** Aún más abajo y girado, para llegar con la derecha al otro lado. */
  delve: (t) => ({ ...POSES.crouch(t), spine: [0.68, 0.28, 0], chest: [0.48, 0.28, 0], neck: [-0.25, 0, 0] }),
  /** Muy doblado, para pasar por debajo del borde del toldo. */
  duck: () => ({
    ...POSES.stoop(0, 0), dy: -0.33, spine: [0.62, 0, 0], chest: [0.52, 0, 0], neck: [-0.4, 0, 0],
    legL: [-1.3, 0, 0], legR: [-1.2, 0, 0], shinL: [1.7, 0, 0], shinR: [1.6, 0, 0], footL: [-0.4, 0, 0], footR: [-0.4, 0, 0],
  }),
  /** En el aire, de un salto. */
  leap: () => ({
    dy: -0.06, spine: [0.3, 0, 0], chest: [0.2, 0, 0], neck: [-0.2, 0, 0], legL: [-1.05, 0, 0], shinL: [0.75, 0, 0], legR: [0.35, 0, 0], shinR: [0.6, 0, 0], footR: [0.4, 0, 0],
    armL: [-0.75, 0, 0.75], foreL: [-0.45, 0, 0], armR: [-0.25, 0, -0.4], foreR: [-0.3, 0, 0],
  }),
  // Conversar de pie: explicar con las dos manos, contar con los dedos, pensar con la mano en la barbilla y celebrar.
  explain: (t) => ({
    ...POSES.idle(t), chest: [0.01, 0.1 * Math.sin(t * 1.1), 0], armR: [-0.42 + 0.14 * Math.sin(t * 2.3), 0, -0.16], foreR: [-1.15 + 0.3 * Math.sin(t * 2.9), 0.35 * Math.sin(t * 1.7), 0], handR: [0.2 * Math.sin(t * 2.9), 0, 0],
    armL: [-0.34 + 0.12 * Math.sin(t * 1.9 + 1), 0, 0.14], foreL: [-1.0 + 0.3 * Math.sin(t * 2.4 + 2), -0.3, 0],
  }),
  count: (t) => ({
    ...POSES.idle(t), spine: [0.05, 0, 0], head: [0.16, 0, 0], armL: [-0.5, 0, 0.02], foreL: [-1.25, -0.55, 0],
    armR: [-0.55, 0, 0.02], foreR: [-1.2 + 0.16 * Math.max(0, Math.sin(t * 3.4)), 0.6, 0],
  }),
  // De pie con naturalidad: el peso en una pierna, que cambia cada tanto, y una mano en la cámara que cuelga.
  rest(t) {
    const w = clamp(2.2 * Math.sin(t * 0.33), -1, 1);
    const l = Math.max(0, w);
    const r = Math.max(0, -w);
    return {
      ...HOLD, dy: -0.008 - 0.006 * Math.abs(w), hips: [0, 0.05 * w, -0.045 * w], spine: [0.012 * Math.sin(t * 1.7), -0.04 * w, 0.05 * w], chest: [-0.01 + 0.02 * Math.sin(t * 1.7), 0, 0.012 * w],
      legL: [-0.16 * l, 0.1 * l, 0.045 * w + 0.03], shinL: [0.3 * l, 0, 0], footL: [-0.12 * l, 0, 0], legR: [-0.16 * r, -0.1 * r, 0.045 * w - 0.03], shinR: [0.3 * r, 0, 0], footR: [-0.12 * r, 0, 0],
      armL: [0.03 * Math.sin(t * 0.8), 0, 0.09], foreL: [-0.22, 0, 0], head: [0.03 * Math.sin(t * 0.5), 0, 0.02 * Math.sin(t * 0.41)],
    };
  },
  /** Escucha: asiente de vez en cuando. */
  listen: (t) => ({ ...POSES.rest(t), head: [0.05 + 0.1 * Math.max(0, Math.sin(t * 1.1)) ** 4 * Math.sin(t * 7), 0, 0.05] }),
  /** Camina con una mano en la cámara para que no golpee. */
  carry(t, f) {
    return { ...POSES.walk(t, f), armR: HOLD.armR, foreR: HOLD.foreR };
  },
  /** Señala algo con el brazo izquierdo. */
  point: (t) => ({ ...POSES.rest(t), chest: [0, 0.16, 0], armL: [-1.42 + 0.03 * Math.sin(t * 2.3), 0, 0.12], foreL: [-0.1, 0, 0], head: [-0.03, 0, 0] }),
  think: (t) => ({ ...POSES.idle(t), head: [0.08, 0, 0.07], armR: [-0.72, 0, 0.3], foreR: [-2.1 + 0.03 * Math.sin(t * 1.6), 0.25, 0], armL: [0.12, 0, 0.08], foreL: [-0.5, -0.2, 0] }),
  cheer: (t) => ({ ...POSES.rest(t), dy: 0.012 * Math.abs(Math.sin(t * 7)), armR: [-2.5 + 0.12 * Math.sin(t * 9), 0, -0.25], foreR: [-0.5, 0, 0], armL: [0.05, 0, 0.08], foreL: [-0.2, 0, 0] }),
  // Con la cámara en el ojo: grabar girando despacio, hacer fotos a pulso y mirar cómo quedaron.
  film: (t) => ({ ...AIM_VIDEO, dy: -0.015, legL: [-0.08, 0, 0.12], legR: [0.06, 0, -0.12], hips: [0, 0.09 * Math.sin(t * 0.45), 0], spine: [0.05 + 0.008 * Math.sin(t * 1.7), 0.07 * Math.sin(t * 0.45), 0] }),
  snap: (t) => ({
    ...AIM_PHOTO, dy: -0.05 + 0.006 * Math.sin(t * 1.7), legL: [-0.34, 0, 0.1], shinL: [0.4, 0, 0], legR: [-0.1, 0, -0.14], shinR: [0.34, 0, 0], footR: [-0.2, 0, 0], footL: [-0.06, 0, 0],
    spine: [0.12, 0.1 * Math.sin(t * 0.7), 0.03 * Math.sin(t * 0.9)], chest: [0.05, 0, 0],
  }),
  /** Fotos desde más abajo, con las rodillas dobladas y los codos pegados. */
  low: (t) => ({
    ...AIM_PHOTO, dy: -0.2 + 0.005 * Math.sin(t * 1.7), legL: [-0.95, 0.1, 0.1], shinL: [1.15, 0, 0], footL: [-0.2, 0, 0], legR: [-0.45, -0.1, -0.12], shinR: [1.05, 0, 0], footR: [-0.6, 0, 0],
    spine: [0.16, 0.06 * Math.sin(t * 0.6), 0], chest: [-0.02, 0, 0],
  }),
  review: (t) => ({ ...POSES.rest(t), chest: [0.06, 0, 0], head: [0.36, 0, 0], armR: [0.53, 0.59, -0.15], foreR: [-1.89, 0.11, 0], armL: [0.38, -0.55, 0.08], foreL: [-1.74, -0.21, 0] }),
  climb: () => ({ dy: -0.2, spine: [0.5, 0, 0], chest: [0.25, 0, 0], neck: [-0.3, 0, 0], armL: [-1.7, 0, 0.3], armR: [-1.7, 0, -0.3], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0], legL: [-1.4, 0, 0], shinL: [1.5, 0, 0], legR: [-0.3, 0, 0], shinR: [0.7, 0, 0], footL: [0.3, 0, 0], footR: [0.6, 0, 0] }),
};
/** El brazo que lleva peso cuelga a plomo aunque el cuerpo se incline; muy agachado, dobla el codo. */
function loadArm(want) {
  const bend = (want.spine?.[0] ?? 0) + (want.chest?.[0] ?? 0);
  return { ...want, armR: [-bend - 0.02, 0, Math.min(-0.17, want.armR?.[2] ?? 0)], foreR: [-0.1 - 0.75 * Math.max(0, bend - 0.3), 0, 0] };
}

/** outfits: { nombre: () => geometría }. Se crean al empezar; con lazy, la primera vez que se visten. */
export function createActor(view, { outfits: wardrobe = OUTFITS, first = 'tourist', lazy = false } = {}) {
  const { bones, skeleton } = createSkeleton();
  const cover = { value: new THREE.Vector2(1, SIZE) };
  const material = createSolidMaterial(view.shared, { defines: { PERSON: '', RIGGED: '', DRY: '', LIVE: '0.6', SHADED: '' }, uniforms: { uAbsorption: view.absorption, uCover: cover } });
  const root = new THREE.Group();
  const lean = new THREE.Group();   // gira alrededor de la cadera
  const holder = new THREE.Group();
  root.scale.setScalar(SIZE);
  lean.position.y = HIPS;
  holder.position.y = -HIPS;
  root.add(lean);
  lean.add(holder);
  holder.add(bones.hips);
  const outfits = {};
  const living = [];
  const identity = new THREE.Matrix4();
  function sew(name) {
    const mesh = new THREE.SkinnedMesh(wardrobe[name](), material);
    mesh.bind(skeleton, identity);
    mesh.visible = name === first;
    living.push(addLiving(mesh, { cap: 0.003, swims: wardrobe === OUTFITS }));
    holder.add(mesh);
    outfits[name] = mesh;
  }
  if (!lazy) Object.keys(wardrobe).forEach(sew);
  const reach = createReach(bones);
  view.scene.add(root);

  const hipsY = bones.hips.position.y;
  const from = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const spot = new THREE.Vector3();
  let aboard = false;     // true: en el barco · false: en el mundo · o el objeto que pisa
  let loaded = false;     // lleva algo pesado en la mano derecha
  let grab = 0;           // cuánto manda el objetivo de la mano sobre la postura
  const handFrom = new THREE.Vector3();
  const hand = new THREE.Vector3();
  let queue = [];
  let step = null;
  let clock = 0;
  let k = 0;
  let duration = 1;
  let phase = 0;
  let yaw = 0;
  let turn = 0;
  let tilt = 0;
  let fromTilt = 0;
  let pose = 'idle';
  let floating = false;
  let look = null;
  let gaze = 0;
  let nod = 0;

  const ground = (on) => (on === true ? view.boat : on || view.scene);
  /** Cambia de suelo sin moverse del sitio: el barco, el mundo u otro objeto. */
  function board(on) {
    if (on === aboard) return;
    const before = ground(aboard);
    const after = ground(on);
    aboard = on;
    before.updateMatrixWorld();
    after.updateMatrixWorld();
    after.worldToLocal(before.localToWorld(root.position));
    const change = before.rotation.y - after.rotation.y;
    yaw += change;
    turn += change;
    after.add(root);
  }
  function next() {
    step = queue.shift() ?? null;
    if (!step) return;
    step.start?.();
    if (!step) return; // start() puede cambiar los planes
    if (step.aboard !== undefined) board(step.aboard);
    if (step.pose) pose = step.pose;
    floating = Boolean(step.floating);
    from.copy(root.position);
    goal.set(...(typeof step.to === 'function' ? step.to() : step.to ?? root.position.toArray()));
    const far = Math.hypot(goal.x - from.x, goal.z - from.z);
    duration = step.time ?? Math.max(0.05, far / step.speed);
    if (typeof step.yaw === 'number') turn = step.yaw;
    else if (far > 0.02 && step.yaw !== 'keep') turn = Math.atan2(goal.x - from.x, goal.z - from.z);
    fromTilt = tilt;
    if (step.reach && grab > 0) handFrom.copy(hand); else if (step.reach) api.grip(handFrom);
    k = 0;
  }

  const api = {
    root, bones,
    get aboard() { return aboard; },
    get busy() { return step !== null; },
    get visible() { return root.visible; },
    set visible(on) { root.visible = on; },
    wear(name) {
      if (!outfits[name]) sew(name);
      for (const [key, mesh] of Object.entries(outfits)) mesh.visible = key === name;
    },
    set height(k) { root.scale.setScalar(SIZE * k); },
    set loaded(on) { loaded = on; },
    /** Punto del mundo dentro del puño derecho, y hacia dónde apunta lo que agarra. */
    grip: (out) => reach.grip(out),
    axis: (out) => reach.axis(out),
    /** Lo coloca de golpe. */
    place({ at, aboard: on = false, yaw: angle = 0, pose: name = 'idle', floats = false }) {
      queue = [];
      step = null;
      board(on);
      root.position.set(...at);
      yaw = turn = angle;
      tilt = 0;
      pose = name;
      floating = floats;
      settle(1);
    },
    /**
     * Pasos seguidos: { to, speed | time, pose, yaw: ángulo | 'keep', arc, tilt, aboard, floating, start, then }.
     * reach: función que da el punto del mundo adonde lleva la mano derecha durante el paso; lift: cuánto la sube a medio camino.
     * to: [x, y, z] en el suelo de ese paso, o una función que lo calcula al empezar.
     */
    play(steps) {
      queue = [...steps];
      next();
    },
    setPose(name) { pose = name; },
    /** Se va para siempre: libera su malla. */
    dispose() {
      root.removeFromParent();
      for (const one of living) one.dispose();
      for (const mesh of Object.values(outfits)) mesh.geometry.dispose();
      material.dispose();
    },
    /** Punto del mundo al que mira; null: a ningún sitio en especial; false: quieta, al frente. */
    lookAt(point) { look = point; },
    /** Punto del mundo sobre su cabeza. */
    top(out) { return bones.head.localToWorld(out.set(0, 0.34, 0)); },
    get position() { return ground(aboard).localToWorld(spot.copy(root.position)); },
    update(dt, talking) {
      clock += dt;
      if (!root.visible && !step) return;
      if (step) {
        k = Math.min(1, k + dt / duration);
        const e = step.speed ? k : k * k * (3 - 2 * k);
        const { x, z } = root.position;
        root.position.lerpVectors(from, goal, e);
        root.position.y += (step.arc ?? 0) * 4 * e * (1 - e);
        if (step.tilt !== undefined) tilt = fromTilt + (step.tilt - fromTilt) * e;
        phase += (Math.hypot(root.position.x - x, root.position.z - z) / SIZE / STRIDE) * Math.PI;
        if (step.reach) {
          const s = k * k * (3 - 2 * k);
          hand.copy(step.reach()).lerp(handFrom, 1 - s);
          hand.y += (step.lift ?? 0) * 4 * s * (1 - s);
        }
        grab = clamp(grab + (step.reach ? dt : -dt) / 0.3, 0, 1);
        if (k >= 1) {
          const done = step;
          step = null;
          done.then?.();
          if (!step) next();
        }
      } else grab = Math.max(0, grab - dt / 0.3);
      if (floating) root.position.y = waveHeight(root.position.x, root.position.z, view.shared.uTime.value) - AFLOAT * SIZE;
      yaw += wrap(turn - yaw) * (1 - Math.exp(-dt * 7));
      settle(1 - Math.exp(-dt * 9));

      // Cabeza: mira a su objetivo hasta donde da el cuello, con un leve asentir al hablar.
      let want = 0.25 * Math.sin(clock * 0.31) * Math.sin(clock * 0.17);
      if (look === false) want = 0;
      else if (look) {
        const p = api.position;
        const facing = yaw + ground(aboard).rotation.y;
        const a = wrap(Math.atan2(look.x - p.x, look.z - p.z) - facing);
        want = Math.abs(a) < 2.2 ? clamp(a, -1.15, 1.15) : 0;
      }
      gaze += (want - gaze) * (1 - Math.exp(-dt * 5));
      nod += ((talking ? 0.011 * Math.sin(clock * 6.1) : 0) - nod) * (1 - Math.exp(-dt * 8));
      bones.neck.rotation.y = gaze * 0.4;
      bones.head.rotation.y = gaze * 0.6;
      bones.head.rotation.x += nod;

      // Bajo el toldo casi no le da el sol.
      if (grab > 0) reach.to(hand, grab * grab * (3 - 2 * grab));
      const inside = aboard === true ? smooth(0.42, 0.3, Math.abs(root.position.x)) : 0;
      cover.value.x += (1 - 0.72 * inside - cover.value.x) * (1 - Math.exp(-dt * 6));
    },
  };

  /** Acerca los huesos a la postura. */
  function settle(rate) {
    const want = loaded ? loadArm(POSES[pose](clock, phase)) : POSES[pose](clock, phase);
    for (const [name, bone] of Object.entries(bones)) {
      const [x, y, z] = want[name] ?? [0, 0, 0];
      bone.rotation.x += (x - bone.rotation.x) * rate;
      if (name !== 'neck' && name !== 'head') bone.rotation.y += (y - bone.rotation.y) * rate;
      bone.rotation.z += (z - bone.rotation.z) * rate;
    }
    const y = hipsY + (want.dy ?? 0);
    bones.hips.position.y += (y - bones.hips.position.y) * rate;
    root.rotation.y = yaw;
    lean.rotation.x = tilt;
  }
  return api;
}
