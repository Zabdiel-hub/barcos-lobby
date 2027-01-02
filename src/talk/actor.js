// Personaje en 3D que habla: respira, parpadea, mira, gesticula y mueve la boca con las letras de su texto.
import * as THREE from '../three.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { BONES as MARTIN } from './martin.js';
import { LINE_CELL, SHADE_CELL } from './pack.js';
import { BONES as PELICAN } from './pelican.js';
import { createBones } from './rig.js';

/** Boca de cada letra: cuánto abre y cuánto se estira (+) o se redondea (-). */
const MOUTH = { a: [1, 0.15], e: [0.62, 0.5], i: [0.36, 0.8], o: [0.72, -0.8], u: [0.34, -1], m: [-0.12, 0], b: [-0.12, 0], p: [-0.12, 0], f: [0.08, 0.2], v: [0.08, 0.2] };
const plain = (letter) => letter.normalize('NFD')[0].toLowerCase();
const LOOKS = {
  martin: { syllable: 0.14, lips: 15, bones: MARTIN, defines: {}, shot: { from: [-0.02, 1.43, 4.05], at: [-0.02, 1.38, 0], fov: 15.4, head: 1.09 } },
  pelican: { syllable: 0.24, lips: 9, bones: PELICAN, defines: { PLUMED: '' }, shot: { from: [-0.05, 1.5, 4.5], at: [-0.05, 1.43, 0], fov: 15.6, head: 1.06 } },
};
const ease = (dt, speed) => 1 - Math.exp(-dt * speed);
/** Muelle sin rebote: arranca y frena suave, sin tirones al cambiar de meta. */
function glide(now, speed, key, goal, rate, dt) {
  // Solución exacta: no oscila aunque un fotograma llegue tarde.
  const off = now[key] - goal;
  const v = speed[key] ?? 0;
  const push = (v + rate * off) * dt;
  const fade = Math.exp(-rate * dt);
  speed[key] = (v - rate * push) * fade;
  now[key] = goal + (off + push) * fade;
}

/** make(defines, uniforms) -> material del estudio · geometry: de unpack(). */
export function createActor(id, make, geometry) {
  const { bones: list, defines, shot, syllable, lips } = LOOKS[id];
  const { bones, skeleton } = createBones(list);
  const root = new THREE.Group();
  root.add(bones.hips);
  bones.head.scale.setScalar(shot.head); // algo mayor, como en su dibujo
  const mesh = new THREE.SkinnedMesh(geometry, make({ PERSON: '', RIGGED: '', SUPPLE: '', TALKER: '', INSET: '0.004', DRY: '', LIVE: '0.7', SHADED: '', ...defines }, { uCover: { value: new THREE.Vector2(0.9, 0.85) } }));
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  castsShadow(mesh, SHADE_CELL);
  addOutline(mesh, 0.004, LINE_CELL);
  root.add(mesh);

  let clock = Math.random() * 10;
  let talking = false;
  let mood = 'talk';
  let blink = 1.5;
  let beat = 0;             // s hasta el próximo gesto
  let hail = 0;             // saludo con la mano, 1 recién abierto
  const now = { open: 0, wide: 0, lift: 0, turn: 0, nod: 0, tilt: 0, brow: 0, gaze: 0, other: 0, talk: 0, wow: 0, stress: 0 };
  const goal = { lift: 0, turn: 0, nod: 0, tilt: 0, brow: 0, gaze: 0, other: 0 };
  const mouth = [0, 0];
  const pace = {};
  let lungs = clock;         // fase de la respiración: se acumula, así cambiar de ritmo no da saltos
  let held = 0;              // s que aguanta cada forma de la boca
  const turn = (name, x, y = 0, z = 0) => bones[name].rotation.set(x, y, z);
  const move = (name, x, y, z) => {
    const { rest } = bones[name].userData;
    bones[name].position.set(rest.x + x, rest.y + y, rest.z + z);
  };
  const random = (a, b) => a + (b - a) * Math.random();

  /** Cada frase trae otra postura: mano, cabeza, cejas y mirada. */
  function gesture() {
    beat = talking ? random(1.3, 2.4) : random(1.8, 4);
    Object.assign(goal, talking
      ? { lift: random(0.1, 1), turn: random(-0.13, 0.13), nod: random(-0.05, 0.07), tilt: random(-0.05, 0.05), brow: Math.random() < 0.45 ? random(0.5, 1) : 0, gaze: 0, other: random(0, 1) }
      : { lift: 0, turn: random(-0.1, 0.1), nod: random(-0.03, 0.04), tilt: random(-0.04, 0.04), brow: 0, gaze: Math.random() < 0.5 ? 0 : random(-0.22, 0.22), other: 0 });
  }

  function update(dt) {
    dt = Math.max(0, dt);
    clock += dt;
    const t = clock;
    if ((beat -= dt) < 0) gesture();
    hail = Math.max(0, hail - dt / 2.6);
    held -= dt;
    glide(now, pace, 'talk', talking ? 1 : 0, 4, dt);
    glide(now, pace, 'wow', mood === 'wow' ? 1 : 0, 6, dt);
    for (const k of ['lift', 'other']) glide(now, pace, k, goal[k], 3.6, dt);
    for (const k of ['turn', 'nod', 'tilt']) glide(now, pace, k, goal[k], 3.2, dt);
    glide(now, pace, 'brow', Math.max(goal.brow, now.wow), 7, dt);
    now.gaze += (goal.gaze - now.gaze) * ease(dt, 22);     // los ojos saltan
    glide(now, pace, 'open', talking ? mouth[0] : 0, lips, dt);
    glide(now, pace, 'stress', talking ? mouth[0] : 0, 2.5, dt); // la cabeza acompaña la frase, no cada sílaba
    glide(now, pace, 'wide', talking ? mouth[1] : 0, lips * 0.85, dt);
    if ((blink -= dt) < -0.17) blink = Math.random() < 0.16 ? 0.14 : random(1.7, 4.6);
    const shut = blink < 0 ? Math.sin((-blink / 0.17) * Math.PI) : 0;
    const hello = Math.sin(Math.PI * hail) ** 2;              // sube y baja con suavidad
    const wave = Math.sin((1 - hail) * 13.5) * hello;
    const raised = 1 - (1 - Math.min(1, now.lift * now.talk)) * (1 - hello) * (1 - now.wow);

    // Respira: el pecho se abre, los hombros suben y el vientre acompaña.
    lungs += dt * (1.55 + 0.5 * now.talk);
    const breath = Math.sin(lungs);
    const sway = Math.sin(t * 0.55);
    bones.chest.scale.set(1 + 0.007 * breath, 1, 1 + 0.02 * breath);
    bones.spine.scale.set(1, 1, 1 + 0.008 * Math.sin(lungs - 0.6));
    for (const k of ['neck', 'armL', 'armR']) bones[k].scale.set(1 / bones.chest.scale.x, 1, 1 / (bones.chest.scale.z * bones.spine.scale.z));
    move('hips', 0.006 * sway, 0, 0);
    turn('hips', 0, 0.02 * sway, 0.006 * sway);
    turn('spine', 0.008 * breath, 0.03 * sway, -0.01 * sway);
    turn('chest', -0.012 * breath + 0.02 * now.talk, 0.05 * now.turn, -0.006 * sway);
    move('armL', 0, 0.0035 * breath, 0);
    move('armR', 0, 0.0035 * breath, 0);

    act({ t, breath, sway, shut, wave, raised });
  }

  const act = {
    martin({ t, breath, shut, wave, raised }) {
      turn('neck', 0.3 * now.nod, 0.4 * now.turn, 0.35 * now.tilt);
      turn('head', 0.7 * now.nod + 0.012 * breath + 0.03 * now.stress, 0.6 * now.turn + 0.02 * Math.sin(t * 0.7), 0.65 * now.tilt);
      // Mandíbula: la cara se esculpió entreabierta, así que cerrar es girar hacia arriba.
      const rest = 0.5 * (1 - now.talk) + 0.3 * now.wow;
      turn('jaw', -0.078 + 0.18 * Math.max(now.open, rest), 0, 0);
      const round = Math.max(0, -now.wide);
      const grin = Math.max(0, now.wide);
      const smile = 1 - 0.75 * now.talk;
      for (const [k, s] of [['L', 1], ['R', -1]]) {
        move(`smile${k}`, s * (0.0026 * grin - 0.0066 * round + 0.0006 * smile), 0.001 * smile - 0.0008 * round, 0.0035 * round - 0.001 * grin);
        turn(`lid${k}`, 0.8 * shut + 0.05 * (1 - now.brow));
        turn(`eye${k}`, -0.5 * now.nod, now.gaze - 0.5 * now.turn, 0);
      }
      move('brow', 0, 0.0036 * now.brow, 0.0004 * now.brow);
      // Mano derecha: baja en reposo, se abre al explicar y saluda al empezar.
      const low = 0.65 * (1 - raised);
      turn('armR', -0.05 - 0.1 * raised + 0.012 * breath, 0.05 * now.turn, -0.05 * raised + 0.05 * low);
      turn('foreR', 0.62 * low - 0.28 * raised + 0.03 * Math.sin(t * 2.1) * now.talk, 0.5 * low, -0.3 * low + 0.06 * raised - 0.3 * wave);
      turn('handR', 0.15 * low + 0.04 * Math.sin(t * 1.9) * now.talk, 0.2 * low, 0.06 * Math.sin(t * 1.6) * now.talk - 0.16 * wave);
      turn('fanR', 0.25 * low + 0.05 * Math.sin(t * 2.2), 0, 0);
      turn('armL', 0.02 * breath, 0, 0.012 * breath);
      turn('foreL', -0.16 * now.other * now.talk - 0.02 * breath, 0, 0);
      turn('handL', -0.08 * now.other * now.talk + 0.03 * Math.sin(t * 0.8), 0, 0);
      turn('fanL', 0, 0, -0.06 + 0.05 * Math.sin(t * 0.9));
    },
    pelican({ t, breath, shut, wave, raised }) {
      // La cabeza va de lado, como en el dibujo: así se ven el pico y los dos ojos.
      const face = 0.66 + 0.9 * now.turn;
      turn('neck', 0.06 + 0.2 * now.nod + 0.01 * breath, face * 0.28, 0.3 * now.tilt);
      turn('neck2', -0.05 - 0.03 * Math.sin(t * 1.1) * now.talk, face * 0.3, 0.3 * now.tilt);
      turn('head', 0.1 + now.nod - 0.05 * now.stress - 0.14 * now.wow, face * 0.42, 0.5 * now.tilt);
      const open = Math.max(0, talking ? 0.05 + 0.3 * Math.max(0, now.open) : 0.035 + 0.012 * breath, 0.34 * now.wow);
      turn('jaw', open, 0, 0);
      move('pouch', 0, -0.006 * open - 0.001 * Math.sin(t * 3) * now.talk, 0);
      bones.pouch.scale.set(1 + 0.18 * open, 1, 1);
      for (const k of ['L', 'R']) {
        // El párpado gira alrededor del eje horizontal de su ojo.
        const s = k === 'L' ? 1 : -1;
        bones[`lid${k}`].quaternion.setFromAxisAngle(axis.set(0.7, 0, -0.72 * s).normalize(), 1.62 * shut + 0.22 * (1 - now.brow) * (1 - shut) - 0.15);
        turn(`eye${k}`, 0, 0.6 * now.gaze, 0);
      }
      const low = 0.35 * (1 - raised);
      turn('armR', -0.04 - 0.08 * raised, 0, -0.1 * raised + 0.04 * low + 0.012 * breath);
      turn('foreR', 0.5 * low - 0.12 * raised + 0.03 * Math.sin(t * 2) * now.talk, 0.3 * low, -0.12 * low + 0.08 * raised - 0.2 * wave);
      turn('handR', 0.12 * low + 0.04 * Math.sin(t * 1.8) * now.talk, 0, 0.06 * Math.sin(t * 1.6) * now.talk - 0.14 * wave);
      turn('fanR', 0.07 * Math.sin(t * 2.1) + 0.12 * low, 0, 0.05 * Math.sin(t * 2.3) * now.talk - 0.1 * wave);
      // La izquierda descansa sobre la barriga y acompaña al hablar.
      turn('armL', -0.1 * now.other * now.talk, 0, 0.012 * breath);
      turn('foreL', -0.1 * now.other * now.talk - 0.012 * breath, 0.22 * now.other * now.talk, 0);
      turn('handL', 0, 0.16 * now.other * now.talk + 0.03 * Math.sin(t * 1.3), 0.03 * Math.sin(t * 0.9));
      turn('fanL', 0, 0.06 * Math.sin(t * 1.7), 0.05 * Math.sin(t * 1.2));
    },
  }[id];
  const axis = new THREE.Vector3();

  return {
    root, mesh, shot, bones, update,
    setTalking(on) {
      if (on && !talking) beat = 0;
      talking = on;
    },
    setPose(name) { mood = name; },
    /** Última parte del texto dicha: la boca toma la forma de su vocal. */
    speak(text) {
      if (held > 0) return;
      held = syllable;
      const letters = text.slice(-4).toLowerCase();
      const hit = [...letters].reverse().map(plain).find((l) => l in MOUTH);
      const [open, wide] = MOUTH[hit] ?? [0.05, 0];
      mouth[0] = /[\s.,;:!?]$/.test(letters) ? 0.02 : open * (0.8 + 0.25 * Math.sin(clock * 7));
      mouth[1] = wide;
    },
    greet() { hail = 1; },
    /** Solo para revisar: fija valores de la postura. */
    hold(values) { Object.assign(now, values); Object.assign(goal, values); beat = 99; },
  };
}
