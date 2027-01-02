// Los pelícanos pardos de la isla: cuatro aves de verdad, cada una con su plumaje, su porte y sus manías.
// Se esculpen en otro hilo cuando el barco se acerca (pelican_wild.js).
import * as THREE from '../three.js';
import { createBones } from '../talk/rig.js';
import { loadModels } from '../talk/index.js';
import { unpack } from '../talk/pack.js';
import { addLiving } from '../visual/detail.js';
import { createSolidMaterial } from '../visual/solidMaterial.js';
import { clamp, smooth } from './noise.js';
import { setBill, setLids, wildBones } from './pelican_wild.js';
import { rehearse } from './rehearse.js';

const CALL = 90;   // a esta distancia se empiezan a esculpir
const REACH = 45;  // y a esta se ven
const WHO = [['rest', 'breeding'], ['alert', 'adult'], ['rest', 'young'], ['alert', 'breeding']];
const ACTS = ['rest', 'look', 'look', 'preen', 'shake', 'stretch'];

export function createColony(shared, absorption, perches) {
  const group = new THREE.Group();
  const birds = [];
  let called = false;
  let open = () => true;
  let clock = null;
  const plumage = () => createSolidMaterial(shared, {
    defines: { RIGGED: '', SUPPLE: '', PLUMED: '', TALKER: '', OUTDOOR: '', DRY: '', LIVE: '0.8', SHADED: '' }, uniforms: { uAbsorption: absorption },
  });
  if (perches.length) { // un triángulo con los mismos datos por vértice que un pelícano (talk/pack.js)
    const one = { position: [Float32Array, 3], normal: [Int16Array, 4, true], color: [Uint16Array, 4, true], aSurface: [Int16Array, 4, true], aKind: [Int8Array, 4], aDecal: [Float32Array, 2], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4, true] };
    const geometry = new THREE.BufferGeometry().setIndex([0, 1, 2]);
    for (const [name, [Type, size, scaled]] of Object.entries(one)) geometry.setAttribute(name, new THREE.BufferAttribute(new Type(3 * size), size, scaled));
    const mesh = new THREE.SkinnedMesh(geometry, plumage());
    const { bones, skeleton } = createBones(wildBones('rest'));
    mesh.add(bones.hips);
    mesh.bind(skeleton, new THREE.Matrix4());
    group.add(rehearse(mesh));
  }

  function hatch() {
    called = true;
    const names = perches.map((_, i) => `wild ${WHO[i % WHO.length].join(' ')}`);
    const models = loadModels([...new Set(names)]);
    const shapes = {};
    perches.forEach((perch, i) => models[names[i]].then((data) => {
      const [stance] = WHO[i % WHO.length];
      const { bones, skeleton } = createBones(wildBones(stance));
      const root = new THREE.Group();
      root.position.set(perch.x, perch.y, perch.z);
      root.rotation.y = perch.yaw;
      root.scale.setScalar(perch.size);
      root.add(bones.hips);
      const mesh = new THREE.SkinnedMesh(shapes[names[i]] ??= unpack(data), plumage());
      mesh.bind(skeleton, new THREE.Matrix4());
      root.add(mesh);
      addLiving(mesh, { cap: 0.0022, reach: new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.8) });
      root.visible = false;
      group.add(root);
      birds.push({ perch, root, bones, stance, t: i * 7.3, act: 'rest', left: 2 + i * 1.7, blink: 1 + i, side: i % 2 ? 1 : -1, now: { yaw: 0, nod: 0, bill: 0, puff: 0, sink: 0, beat: 0 }, pace: {} });
    }).catch((error) => console.warn('Sin un pelícano de la isla.', error)));
  }

  /** Muelle sin rebote. */
  function glide(b, key, goal, rate, dt) {
    const off = b.now[key] - goal;
    const v = b.pace[key] ?? 0;
    const push = (v + rate * off) * dt;
    const fade = Math.exp(-rate * dt);
    b.pace[key] = (v - rate * push) * fade;
    b.now[key] = goal + (off + push) * fade;
  }

  function live(b, dt) {
    const t = (b.t += dt);
    if ((b.left -= dt) < 0) {
      b.act = ACTS[Math.floor(Math.random() * ACTS.length)];
      b.left = { rest: 3, look: 2.2, preen: 5, shake: 0.9, stretch: 2.6 }[b.act] * (0.8 + 0.6 * Math.random());
      b.gaze = (Math.random() - 0.5) * 1.5;
      if (Math.random() < 0.4) b.side = -b.side;
    }
    const preen = b.act === 'preen';
    const shake = b.act === 'shake' ? 1 : 0;
    const stretch = b.act === 'stretch';
    glide(b, 'yaw', preen ? b.side * 1.75 : b.act === 'look' ? b.gaze : 0.12 * Math.sin(t * 0.4), preen ? 2.6 : 5, dt);
    glide(b, 'nod', preen ? 0.5 + 0.07 * Math.sin(t * 6.5) : stretch ? -0.55 : 0, 3.2, dt);
    glide(b, 'bill', stretch ? 0.3 : preen ? 0.05 + 0.04 * Math.sin(t * 13) : 0, 7, dt);
    glide(b, 'puff', shake, 9, dt);
    const { now, bones } = b;
    const breath = Math.sin(t * 1.9);
    const wag = now.puff * Math.sin(t * 34);
    bones.chest.scale.set(1 + 0.012 * breath + 0.05 * now.puff, 1 + 0.006 * breath + 0.03 * now.puff, 1);
    bones.chest.rotation.set(0.012 * Math.sin(t * 0.7) + 0.05 * Math.max(0, now.nod), 0.03 * wag, 0.02 * Math.sin(t * 0.45) + 0.03 * wag);
    bones.neck.scale.set(1 / bones.chest.scale.x, 1 / bones.chest.scale.y, 1);
    // El cuello reparte el giro entre sus tres tramos.
    const lift = 0.012 * Math.sin(t * 0.8);
    bones.neck.rotation.set(0.28 * now.nod + lift, 0.26 * now.yaw, 0.05 * wag);
    bones.neck2.rotation.set(0.3 * now.nod - lift, 0.34 * now.yaw, 0.07 * wag);
    bones.head.rotation.set(0.42 * now.nod + 0.01 * breath, 0.4 * now.yaw + 0.12 * wag, 0.1 * now.yaw * Math.max(0, now.nod) + 0.16 * wag);
    setBill(bones, b.stance, Math.max(0, now.bill));
    bones.pouch.position.y = bones.pouch.userData.rest.y - 0.05 * Math.max(0, now.bill);
    if ((b.blink -= dt) < -0.2) b.blink = 1.5 + 4 * Math.random();
    setLids(bones, b.stance, clamp(Math.max(b.blink < 0 ? Math.sin((-b.blink / 0.2) * Math.PI) : 0, 0.8 * now.puff, preen ? 0.45 * smooth(0.2, 0.5, now.nod) : 0), 0, 1));
  }

  return {
    group,
    show(isOpen) { open = isOpen; },
    near(x, z) {
      if (!perches.length || !open(perches[0].expansion)) return void (group.visible = false);
      const away = Math.hypot(perches[0].x - x, perches[0].z - z);
      if (!called && away < CALL) hatch();
      group.visible = away < REACH;
      const t = shared.uTime.value;
      const dt = clamp(t - (clock ?? t), 0, 0.1);
      clock = t;
      if (group.visible) for (const b of birds) {
        b.root.visible = true;
        live(b, dt);
      }
    },
    /** La escena de las fotos pide algo a un ave: pelícano 0 a 3. */
    ask(i, act, time = 3) {
      const b = birds.find((one) => one.perch === perches[i]);
      if (b) Object.assign(b, { act, left: time, gaze: 0 });
    },
  };
}
