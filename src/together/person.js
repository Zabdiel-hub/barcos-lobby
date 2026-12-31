// Una persona a bordo del bote compartido, propia o ajena: cuerpo, caña, sedal y pez. Solo dibuja el
// estado que recibe (wire.js); no decide nada. Los pies y las manos van donde tocan de verdad.
import * as THREE from '../three.js';
import { createSkeleton } from '../biologist/body.js';
import { captainBody } from '../captain/body.js';
import { CAPTAINS, captainId } from '../captain/looks.js';
import { createCatch } from '../fishing/view/fish.js';
import { createLineMesh } from '../fishing/view/line.js';
import { createRod } from '../fishing/view/rod.js';
import { createGear } from '../rods/gear.js';
import { SPECIES } from '../fishing/species.js';
import { addLiving } from '../visual/detail.js';
import { TILLER } from '../visual/panga.js';
import { createSolidMaterial } from '../visual/solidMaterial.js';
import { waveHeight } from '../visual/waves.js';
import { createFeet, createLimb } from './bones.js';
import { gaspAt, holdFor, holdState, shakeAt } from './carry.js';
import { BENCH, FLOOR, benchAt, clamp, seated, smooth, wallAt, wrap } from './deck.js';
import { PHASES, ROLE, STAGE, toSea } from './wire.js';

const SIZE = 0.3;                       // unidades del juego por metro
const HIPS_LOW = 0.45;                  // m que baja la cadera al sentarse
const GRIP = new THREE.Vector3(0.0235, -0.1, 0.004); // centro del puño derecho, desde la muñeca
const ROPE = 16;                        // puntos del sedal
const DANGLE = 0.07;
const v3 = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** look: personaje · rodLook: su caña (src/rods/list.js), o null. */
export function createPerson(view, boat, rudder, look, rodLook = null) {
  const { bones, skeleton } = createSkeleton();
  const cover = { value: new THREE.Vector2(0.3, SIZE) };
  const material = createSolidMaterial(view.shared, { defines: { PERSON: '', RIGGED: '', DRY: '', LIVE: '0.6', SHADED: '' }, uniforms: { uAbsorption: view.absorption, uCover: cover } });
  const root = new THREE.Group();
  root.add(bones.hips);
  const mesh = new THREE.SkinnedMesh(captainBody(captainId(look)), material);
  mesh.bind(skeleton, new THREE.Matrix4());
  const being = addLiving(mesh, { cap: 0.003 });
  root.add(mesh);
  root.visible = false;
  boat.add(root);

  const solid = createSolidMaterial(view.shared, { defines: { DRY: '', SHADED: '' }, uniforms: { uAbsorption: view.absorption } });
  const rod = createRod(solid, null, null);
  let held = null;
  let heldId = null;
  function equip(id) {
    if (heldId === id) return;
    heldId = id;
    held?.dispose();
    held = id ? createGear(id, { shared: view.shared, absorption: view.absorption, sharp: 0.5, detail: 0.3 }) : null;
    rod.equip(held);
  }
  const tackle = new THREE.Group();
  tackle.scale.setScalar(SIZE);
  tackle.add(rod.pivot);
  tackle.visible = false;
  boat.add(tackle);
  const cord = createLineMesh(view.shared, rod.path.length - 1 + ROPE);
  const nodes = new Float32Array(ROPE * 3);
  const prey = createCatch(view.shared, view.absorption, { value: SIZE });
  cord.mesh.visible = false;
  view.scene.add(cord.mesh, prey.fish, prey.lure);

  const limbs = {
    armL: createLimb(bones.armL, bones.foreL, bones.handL), armR: createLimb(bones.armR, bones.foreR, bones.handR),
    legL: createLimb(bones.legL, bones.shinL, bones.footL), legR: createLimb(bones.legR, bones.shinR, bones.footR),
  };
  const hipsY = bones.hips.position.y;
  let height = 1;
  let who = captainId(look);
  let open = false;
  let feet = createFeet(SIZE);
  let clock = Math.random() * 20;
  let steer = 0;
  let gaze = 0;
  let rodK = 0;           // 0 = en la banca, 1 = en las manos
  let kneel = 0;
  let known = -1;         // serial del pez preparado
  let hold = null;
  let current = null;     // { species, length }
  let freed = null;       // el pez soltado, nadando
  let lastPhase = 'off';
  let phaseClock = 0;
  const arm = { L: 0, R: 0 };
  const seen = { at: v3(), turn: quat(), ok: false }; // última postura del pez en el sedal, en ejes del bote
  const pull = new THREE.Vector3(0, -1, 0);
  const tipLure = v3();
  const [a, b, c, d, e, pole, contact, fingers, palm] = Array.from({ length: 9 }, v3);
  const [q, q1, q2, rootTurn, boatTurn, handTurn] = Array.from({ length: 6 }, quat);
  const m = new THREE.Matrix4();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const angles = Object.fromEntries(Object.keys(bones).map((name) => [name, [0, 0, 0]]));

  /** Mano: dedos hacia `f` y palma hacia `p`, en el mundo. side: 1 izquierda, -1 derecha. */
  function faceHand(side, f, p, out) {
    // Ejes de la mano: -y dedos, palma hacia -x (izquierda) o +x (derecha).
    c.copy(p).multiplyScalar(-side).normalize();
    d.copy(f).negate().addScaledVector(c, f.dot(c)).normalize();
    e.crossVectors(c, d);
    return out.setFromRotationMatrix(m.makeBasis(c, d, e));
  }

  function wear(id) {
    who = captainId(id);
    height = CAPTAINS[who].height;
    root.scale.setScalar(SIZE * height);
    feet = createFeet(SIZE * height);
    dressHands(open, true);
  }
  /** El puño derecho cerrado es para el timón y la caña; para el pez, las dos manos abiertas. */
  function dressHands(on, force = false) {
    if (on === open && !force) return;
    open = on;
    being.wear(captainBody(who, on));
  }

  function pose(s, dt, state, sitK, big) {
    const breath = Math.sin(clock * 1.7);
    for (const v of Object.values(angles)) v[0] = v[1] = v[2] = 0;
    const set = (name, x, y = 0, z = 0) => { angles[name][0] += x; angles[name][1] += y; angles[name][2] += z; };
    // Los brazos se balancean al contrario que las piernas.
    const [l, r] = feet.feet;
    const sin = Math.sin(s.yaw);
    const cos = Math.cos(s.yaw);
    const step = clamp(((l.x - r.x) * sin + (l.z - r.z) * cos) / (SIZE * height), -0.7, 0.7) * (1 - sitK);
    const pace = Math.hypot(feet.speed.x, feet.speed.z) / SIZE;
    const go = smooth(0.1, 0.9, pace) * (1 - sitK);
    set('armL', 0.03 + 0.62 * step * go, 0, 0.07);
    set('armR', 0.03 - 0.62 * step * go, 0, -0.07);
    set('foreL', -0.18 - 0.2 * go - 0.2 * Math.max(0, -step) * go);
    set('foreR', -0.18 - 0.2 * go - 0.2 * Math.max(0, step) * go);
    set('hips', 0.02 * go, -0.16 * step * go, -0.02 * Math.sin(clock * 0.6) * (1 - go));
    set('spine', 0.012 * breath + 0.05 * go, 0.14 * step * go, 0.02 * Math.sin(clock * 0.6) * (1 - go));
    set('chest', -0.02 + 0.018 * breath, 0.14 * step * go);
    // El cuerpo se mantiene a plomo aunque el bote se incline.
    a.copy(UP).applyQuaternion(q.copy(rootTurn).invert());
    set('spine', clamp(a.z, -0.2, 0.2) * 0.8, 0, -clamp(a.x, -0.2, 0.2) * 0.8);

    if (sitK > 0) {
      set('spine', 0.09 * sitK, -0.1 * steer * sitK, 0);
      set('chest', 0.05 * sitK, (-0.12 - 0.1 * steer) * sitK);
      set('armL', (-0.6 + 0.02 * breath) * sitK, 0, 0.05 * sitK); // la izquierda, en la rodilla
      set('foreL', -0.55 * sitK, 0.25 * sitK);
      set('handL', 0.3 * sitK);
    }
    if (rodK > 0) {
      const strain = s.force * rodK;
      set('spine', (0.04 - 0.2 * strain) * rodK);
      set('chest', (0.03 - 0.12 * strain) * rodK, 0.05 * rodK);
      if (rodK < 1) set('spine', 0.45 * Math.sin(Math.PI * rodK), 0, 0); // se agacha a por la caña
    }
    let bend = 0;
    let over = 0; // echado sobre la borda
    if (s.role === ROLE.hold && hold) {
      const lean = hold.lean * state.near * (1 - state.low) * (1 - state.kneel);
      const down = smooth(0.2, 1, state.low);
      bend = 0.3 * state.kneel + 2.08 * down;
      over = down;
      set('spine', lean * 0.6 + bend * 0.34);
      set('chest', lean * 0.4 + bend * 0.12);
      set('hips', bend * 0.54);
      for (const k of ['armL', 'armR']) set(k, -0.95 * bend); // al levantarse los brazos cuelgan, no se van atrás
      if (s.stage === STAGE.take && !big) set('spine', 0.12 * state.grip * (1 - state.near));
      set('spine', 0, 0.05 * shake * Math.sin(clock * 21), 0.03 * shake * Math.sin(clock * 17)); // aguanta las sacudidas
    }
    // Mira adonde va: al timón vigila la proa; con el pez, lo mira de vez en cuando.
    const glance = Math.sin(clock * 0.31) * Math.sin(clock * 0.17);
    let want = 0.25 * glance;
    let nod = 0;
    if (sitK > 0.5) want = clamp(steer * 0.75 + 0.18, -0.9, 1) + 0.28 * glance;
    if (s.role === ROLE.hold) {
      nod = s.stage === STAGE.show ? 0.32 * smooth(0.55, 0.8, Math.sin(clock * 0.9)) : s.stage === STAGE.carry ? 0.25 * smooth(0.5, 0.9, Math.sin(clock * 0.7)) : 0.3 * (1 - state.low);
      if (s.stage === STAGE.show) want = 0;
    }
    gaze += (want - gaze) * (1 - Math.exp(-dt * 4));
    set('neck', -0.03 + nod * 0.5 - bend * 0.3, gaze * 0.4);
    set('head', -0.04 + nod * 0.6 - bend * 0.18, gaze * 0.6);

    const rate = 1 - Math.exp(-dt * 11);
    for (const [name, bone] of Object.entries(bones)) {
      if (/^(leg|shin|foot)/.test(name)) continue;
      const t = angles[name];
      bone.rotation.x += (t[0] - bone.rotation.x) * rate;
      bone.rotation.y += (t[1] - bone.rotation.y) * rate;
      bone.rotation.z += (t[2] - bone.rotation.z) * rate;
    }
    const dy = -0.022 - 0.16 * step * step - 0.02 * clamp(s.force, 0, 1) * rodK - (HIPS_LOW - 0.022) * sitK - 0.17 * state.kneel - 0.07 * over;
    bones.hips.position.y += (hipsY + dy - bones.hips.position.y) * (1 - Math.exp(-dt * 14));
    bones.hips.position.z += (0.02 * state.kneel + 0.17 * over - bones.hips.position.z) * rate;
  }

  function legs(s, sitK) {
    const unit = SIZE * height;
    pole.set(0, 0.25, 1).applyQuaternion(rootTurn);
    for (const [k, f] of [['L', feet.feet[0]], ['R', feet.feet[1]]]) {
      a.set(f.x, FLOOR + (0.087 + f.y) * unit, f.z);
      euler.set(f.k < 1 ? 0.5 * Math.sin(Math.PI * Math.min(1, f.k * 1.25)) * (1 - f.k) : 0, f.yaw, 0);
      q.setFromEuler(euler);
      if (kneel > 0) { // rodillas en la banca y puntas en el suelo
        b.set(f.side * 0.1 * unit, FLOOR + 0.17 * unit, -0.31 * unit).applyAxisAngle(UP, s.yaw).add(d.set(s.x, 0, s.z));
        a.lerp(b, kneel);
        a.y += 0.12 * unit * Math.sin(Math.PI * kneel);
        q.slerp(q1.setFromEuler(euler.set(1.05, s.yaw, 0)), kneel);
      }
      boat.localToWorld(a);
      b.copy(pole).addScaledVector(d.set(f.side, 0, 0).applyQuaternion(rootTurn), 0.12 + 0.05 * sitK);
      limbs[`leg${k}`](a, b, q.premultiply(boatTurn));
    }
  }

  /** Caña: de la banca a las manos. Deja las dos manos en su sitio. */
  function rodAndHands(s, dt, ready) {
    const holding = s.role === ROLE.fish && ready;
    rodK = clamp(rodK + (holding ? dt / 0.75 : -dt / 0.5), 0, 1);
    tackle.visible = rodK > 0 && root.visible;
    if (rodK <= 0) return;
    const k = rodK * rodK * (3 - 2 * rodK);
    // En las manos, delante del vientre. Bajo el toldo se lanza de lado, no por encima de la cabeza.
    const over = Math.max(0, s.lift - 0.95);
    const lift = Math.min(s.lift, 0.95) - over * 0.5;
    const unit = SIZE * height;
    a.set(-0.1 - 0.08 * over, 1.06 + 0.04 * lift + 0.04 * s.force, 0.3 - 0.06 * over).multiplyScalar(unit).applyAxisAngle(UP, s.yaw);
    a.x += s.x;
    a.y += FLOOR;
    a.z += s.z;
    // En la banca: tumbada a lo largo, con la empuñadura junto a la persona.
    const side = Math.sign(s.x) || 1;
    b.set(side * (benchAt(s.z) + 0.035), BENCH.top + 0.028, s.z - 0.02);
    euler.set(-Math.PI / 2 + 0.03, 0, 0);
    q1.setFromEuler(euler);
    euler.set(-Math.PI / 2 + lift, s.yaw + Math.PI - over * 1.3, 0);
    q2.setFromEuler(euler);
    tackle.position.lerpVectors(b, a, k);
    tackle.position.y += 0.05 * Math.sin(Math.PI * k);
    tackle.quaternion.slerpQuaternions(q1, q2, k);
    tackle.updateMatrixWorld();
    rod.update(dt, pull, 0.02 + 0.98 * s.force * k, { pitch: 0, yaw: 0 }, s.crank, 0);

    // Mano derecha: el puño rodea la empuñadura, algo cruzado para no forzar la muñeca.
    const pivot = rod.pivot;
    const along = a.set(0, 1, 0).transformDirection(pivot.matrixWorld);
    const left = b.set(1, 0, 0).applyQuaternion(rootTurn);
    left.addScaledVector(along, -left.dot(along)).normalize();
    const back = c.crossVectors(along, left).normalize(); // perpendicular a la caña
    e.copy(along).addScaledVector(back, 0.3).normalize(); // eje del puño
    d.crossVectors(e, left).normalize();
    handTurn.setFromRotationMatrix(m.makeBasis(left, d, e));
    contact.set(0, -0.012, -0.004).applyMatrix4(pivot.matrixWorld);
    contact.sub(palm.copy(GRIP).multiplyScalar(unit).applyQuaternion(handTurn));
    pole.set(-0.75, -0.7, -0.35).applyQuaternion(rootTurn);
    arm.R = s.role === ROLE.hold ? 0 : smooth(0, 0.3, rodK);
    limbs.armR(contact, pole, handTurn, arm.R);
    // Mano izquierda: pinza el pomo de la manivela y da vueltas con él.
    const at = rod.crankAt;
    contact.set(at.x + at.knob - 0.004, at.y + Math.cos(s.crank) * at.arm, at.z + Math.sin(s.crank) * at.arm).applyMatrix4(pivot.matrixWorld);
    fingers.set(-0.25, -0.35, 1).applyQuaternion(rootTurn).normalize();
    palm.set(-1, -0.15, -0.2).applyQuaternion(rootTurn).normalize();
    faceHand(1, fingers, palm, handTurn);
    contact.addScaledVector(fingers, -0.128 * unit).addScaledVector(palm, -0.036 * unit);
    pole.set(0.8, -0.65, -0.3).applyQuaternion(rootTurn);
    arm.L = s.role === ROLE.hold ? 0 : smooth(0.6, 1, rodK);
    limbs.armL(contact, pole, handTurn, arm.L);
  }

  function tiller(k) {
    if (k <= 0) return;
    rudder.updateWorldMatrix(true, false);
    rudder.localToWorld(a.set(...TILLER));
    rudder.localToWorld(b.set(TILLER[0], TILLER[1], TILLER[2] - 0.1)).sub(a).normalize();
    c.set(0, -1, 0).applyQuaternion(boatTurn);
    c.addScaledVector(b, -c.dot(b)).normalize();
    d.crossVectors(b, c);
    handTurn.setFromRotationMatrix(m.makeBasis(c, d, b));
    a.sub(palm.copy(GRIP).multiplyScalar(SIZE * height).applyQuaternion(handTurn));
    pole.set(-0.55, -0.75, -0.2).applyQuaternion(rootTurn);
    limbs.armR(a, pole, handTurn, k);
  }

  /** La izquierda, en la rodilla. */
  function restOnKnee(k) {
    if (k <= 0) return;
    const unit = SIZE * height;
    bones.shinL.updateWorldMatrix(true, false);
    bones.shinL.getWorldPosition(contact);
    fingers.set(-0.12, -0.42, 1).applyQuaternion(rootTurn).normalize();
    palm.set(-0.1, -1, -0.42).applyQuaternion(rootTurn).normalize();
    faceHand(1, fingers, palm, handTurn);
    contact.addScaledVector(palm, -0.082 * unit).addScaledVector(fingers, -0.115 * unit);
    pole.set(0.8, -0.35, -0.5).applyQuaternion(rootTurn);
    limbs.armL(contact, pole, handTurn, k);
  }

  let shake = 0;
  /** Pez en brazos o en el agua, con las manos en él. */
  function carry(s, state, dt, big) {
    const unit = SIZE * height;
    const seed = s.serial * 2.399;
    const age = s.clock + (s.stage === STAGE.carry ? 14 : s.stage === STAGE.show ? 3 : s.stage === STAGE.release ? 40 : 0);
    const calm = s.stage === STAGE.release ? 1 - smooth(0.3, 1.2, s.clock) : s.stage === STAGE.take ? 0.5 : 1;
    shake += (shakeAt(age, seed) * calm - shake) * (1 - Math.exp(-dt * 10));
    const [mouth, gill] = gaspAt(clock);
    const inWater = smooth(0.85, 1, state.low);
    if (state.free < 0) {
      // Punto medio entre las manos, del pecho al agua pasando por encima de la borda.
      const [y, z] = hold.chest;
      a.set(0, y + 0.006 * Math.sin(clock * 1.7) + (bones.hips.position.y - hipsY) * 0.8, z).multiplyScalar(unit).applyAxisAngle(UP, s.yaw);
      a.x += s.x;
      a.y += FLOOR;
      a.z += s.z;
      const side = Math.sign(Math.sin(s.yaw)) || 1;
      const wide = hold.wide * SIZE;
      b.set(side * (wallAt(s.z) + 0.062 + wide), 0, s.z);
      boat.localToWorld(a);
      boat.localToWorld(b);
      b.y = waveHeight(b.x, b.z, view.shared.uTime.value) + (0.09 - 0.06 * hold.hands[0].tall) * SIZE;
      const out = smooth(0, 0.62, state.low);
      const y0 = a.y;
      a.lerp(b, out);
      a.y = y0 + (b.y - y0) * smooth(0.36, 1, state.low);
      // De través, con la cabeza a la izquierda.
      const tilt = hold.tilt * (1 - state.low);
      euler.set(0, 0, tilt + 0.05 * shake * Math.sin(clock * 19), 'YXZ');
      q.copy(rootTurn).slerp(q1.setFromAxisAngle(UP, wrap(s.yaw + boat.rotation.y)), state.low).multiply(q1.setFromEuler(euler)); // ejes de sujeción
      q2.copy(q).multiply(q1.setFromAxisAngle(UP, Math.PI / 2));
      b.set(hold.offset * SIZE, 0, 0).applyQuaternion(q).add(a);
      if (state.near < 1 && seen.ok) { // llega desde el sedal
        c.copy(seen.at);
        boat.localToWorld(c);
        q1.copy(boatTurn).multiply(seen.turn);
        const dip = Math.sin(Math.PI * state.near) * 0.03;
        b.lerpVectors(c, b, state.near);
        b.y += dip;
        q2.slerpQuaternions(q1, q2, state.near);
        q.copy(q2).multiply(q1.setFromAxisAngle(UP, -Math.PI / 2));
        a.set(-hold.offset * SIZE, 0, 0).applyQuaternion(q).add(b);
      }
      prey.fish.position.copy(b);
      prey.fish.quaternion.copy(q2);
      freed = null;
    } else {
      swimAway(s, dt);
      q.copy(prey.fish.quaternion).multiply(q1.setFromAxisAngle(UP, -Math.PI / 2));
    }
    prey.fish.visible = root.visible && (state.free < 0 || state.free < 2.6);
    // La cola se mueve sin parar un poco; más al sacudirse y al recuperarse en el agua.
    const wake = s.stage === STAGE.release ? smooth(3, 4.4, s.clock) : 0;
    prey.swim(state.free >= 0 ? 0.9 + 1.6 * Math.min(1, state.free) : 0.25 + 0.7 * wake * inWater, dt, state.free >= 0 ? 0 : 0.35 * shake + 0.12 * wake, state.free >= 0 ? 0 : 0.35 * (1 - wake));
    prey.breathe(0.14 * Math.sin(clock * 1.1) * (1 - state.low) + 0.75 * shake * Math.sin(clock * 14), mouth, gill);

    // Manos: por debajo con las palmas arriba; en el agua, contra el costado y hacia abajo.
    if (state.grip <= 0) return;
    const low = smooth(0.35, 0.95, state.low);
    hold.hands.forEach((h, i) => {
      const side = i ? -1 : 1;
      const late = i && !big && s.stage === STAGE.take ? smooth(0.55, 1.15, s.clock) : state.grip; // la derecha suelta antes la caña
      contact.set(h.x, h.y + (0.25 * h.tall - h.y) * low, -hold.wide * Math.max(low, 0.45 * hold.big)).multiplyScalar(SIZE);
      contact.applyQuaternion(q).add(a);
      fingers.set(-side * 0.18 * (1 - low), 0.12 - 1.05 * low, 1 - 0.55 * low).applyQuaternion(rootTurn).normalize();
      palm.set(0, 1 - 0.6 * low, 0.12 + 0.9 * low).applyQuaternion(rootTurn);
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      faceHand(side, fingers, palm, handTurn);
      contact.addScaledVector(fingers, -0.072 * unit).addScaledVector(palm, -0.02 * unit);
      if (state.free >= 0) boat.localToWorld(contact.copy(last[i])); // el pez se va: las manos se quedan donde estaban
      else boat.worldToLocal(last[i].copy(contact));
      pole.set(side * 0.55, -0.85 + 1.2 * low, -0.45).applyQuaternion(rootTurn);
      limbs[i ? 'armR' : 'armL'](contact, pole, handTurn, late);
    });
  }
  const last = [v3(), v3()];

  /** Se recupera, da un coletazo y se va hundiéndose. */
  function swimAway(s, dt) {
    const { fish } = prey;
    if (!freed) {
      const heading = Math.atan2(a.set(0, 0, 1).applyQuaternion(fish.quaternion).x, a.z);
      freed = { heading, speed: 0.12, depth: 0, side: Math.sign(Math.sin(s.yaw)) || 1, out: s.yaw + boat.rotation.y };
      view.splash(fish.position.x, fish.position.z, 0.28 + 0.2 * Math.min(1, s.length / 2));
    }
    const f = freed;
    f.speed += ((0.75 + 0.5 * Math.min(1, s.length)) - f.speed) * (1 - Math.exp(-1.5 * dt));
    f.heading += clamp(wrap(f.out - f.heading), -1, 1) * 1.5 * dt;
    f.depth += dt * 0.16 * Math.min(1, s.clock - 4.6);
    fish.position.x += Math.sin(f.heading) * f.speed * dt;
    fish.position.z += Math.cos(f.heading) * f.speed * dt;
    fish.position.y = waveHeight(fish.position.x, fish.position.z, view.shared.uTime.value) - 0.02 - f.depth;
    fish.quaternion.slerp(q1.setFromEuler(euler.set(0.15, f.heading, 0, 'YXZ')), 1 - Math.exp(-6 * dt));
  }

  /** Lo que hay al otro lado del sedal. */
  function atLine(s, dt, viewport) {
    const phase = PHASES[s.phase] ?? 'off';
    phaseClock = phase === lastPhase ? phaseClock + dt : 0;
    if (phase === 'wait' && lastPhase === 'flight') view.splash(...toSea(sea, s.lx, s.lz), 0.4);
    lastPhase = phase;
    const shown = s.role === ROLE.fish && rodK > 0.95 && phase !== 'off' && root.visible;
    cord.mesh.visible = prey.lure.visible = shown;
    if (s.role !== ROLE.hold) prey.fish.visible = false;
    if (!shown) return;
    const time = view.shared.uTime.value;
    const [x, z] = toSea(sea, s.lx, s.lz);
    const hanging = ['ready', 'charge', 'swing', 'broken'].includes(phase);
    b.copy(rod.tip);
    b.y -= DANGLE;
    if (!hanging) {
      a.set(x, s.ly, z);
      if (phase === 'flight') b.lerp(a, smooth(0, 0.22, phaseClock));
      else if (phase === 'landed') b.lerpVectors(a, c.copy(b), s.hang);
      else b.copy(a);
    }
    if (hanging && tipLure.distanceTo(b) < 1) tipLure.lerp(b, 1 - Math.exp(-dt * 14)); else tipLure.copy(b);
    const caught = ['bite', 'hooked', 'landed'].includes(phase);
    if (caught && current) {
      const speed = tipLure.distanceTo(c.copy(seen.mouth ?? tipLure)) / Math.max(dt, 1e-3);
      prey.swim(clamp(speed, 0.4, 3), dt, 0.4 * s.wild, phase === 'landed' && s.wild < 0.2 ? 0.7 : 0);
      prey.place(tipLure, s.fishYaw + boat.rotation.y, s.hang, { pitch: s.pitch, roll: s.roll, bend: s.bend, dt });
      prey.fish.visible = true;
      seen.mouth = (seen.mouth ?? v3()).copy(tipLure);
      seen.at.copy(prey.fish.position);
      boat.worldToLocal(seen.at);
      seen.turn.copy(boatTurn).invert().multiply(prey.fish.quaternion);
      seen.ok = true;
      if (phase === 'hooked' && Math.random() < dt * 9) view.churn(tipLure.x, tipLure.z, clamp(speed / 3, 0.2, 1));
    }
    prey.lure.visible = !caught;
    if (prey.lure.visible) {
      prey.lure.position.copy(tipLure);
      if (phase === 'wait') prey.lure.rotation.set(0.12 * Math.sin(time * 2.6), s.yaw + boat.rotation.y, 0);
      else prey.lure.lookAt(rod.tip);
    }
    // Sedal: tenso con el pez, con panza si está flojo, y nunca bajo el agua antes del señuelo.
    const long = rod.tip.distanceTo(tipLure);
    const sag = hanging ? 0 : (phase === 'flight' ? 0.05 : 0.1) * long * (1 - smooth(0.1, 0.5, s.force));
    for (let i = 0; i < ROPE; i++) {
      const t = i / (ROPE - 1);
      a.lerpVectors(rod.tip, tipLure, t);
      a.y -= sag * 4 * t * (1 - t);
      if (t < 0.99 && !hanging) a.y = Math.max(a.y, waveHeight(a.x, a.z, time) + 0.004);
      a.toArray(nodes, i * 3);
    }
    cord.update(rod.path, nodes, viewport);
    pull.subVectors(tipLure, rod.tip).normalize();
  }
  let sea = null;

  const person = {
    root,
    get visible() { return root.visible; },
    /** Cuánto está arrodillado, 0..1. */
    get crouch() { return kneel; },
    wear, equip,
    /** Punto del mundo sobre la cabeza. */
    top: (out) => bones.head.localToWorld(out.set(0, 0.36, 0)),
    /** Centro del pecho, para la cámara. */
    heart: (out) => bones.chest.getWorldPosition(out),
    /** Se coloca de golpe: acaba de llegar. */
    settle(s) { feet.plant({ x: s.x, z: s.z, yaw: s.yaw, reach: 0, wide: 1, splay: 0.12 }); },
    /** s: estado de wire.js · hull: { x, z, heading } del bote · shown: ¿se dibuja? · pixel: m por píxel a 1 m. */
    update(dt, s, hull, shown, pixel) {
      sea = hull;
      clock += dt;
      root.visible = shown;
      const unit = SIZE * height;
      const sitK = seated(s.z);
      steer += (clamp(hull.rudder ?? s.rudder, -1, 1) - steer) * (1 - Math.exp(-dt * 5));

      // El pez se prepara antes de que se vea: forma y piel cuestan varios milisegundos.
      const kind = SPECIES[s.species];
      if (kind && s.length > 0 && s.serial !== known) {
        known = s.serial;
        current = { species: kind, length: s.length };
        hold = holdFor(kind.id, s.length);
        seen.ok = false;
      }
      if (current) prey.prepare(current);
      const holding = s.role === ROLE.hold && hold !== null;
      const state = holding ? holdState(s.stage, s.clock, s.length) : NONE;
      const big = holding && s.length > 1.3;
      kneel += (state.kneel - kneel) * (1 - Math.exp(-dt * 16));

      root.position.set(s.x, FLOOR, s.z);
      root.rotation.y = s.yaw;
      feet.update(dt, { x: s.x, z: s.z, yaw: s.yaw, reach: 0.42 * sitK * unit, wide: 1 + 0.25 * rodK + 0.35 * (holding ? hold.big : 0), splay: 0.12 + 0.12 * rodK });
      boat.updateWorldMatrix(true, false);
      boat.getWorldQuaternion(boatTurn);
      root.updateWorldMatrix(false, false);
      root.getWorldQuaternion(rootTurn);
      if (rodK === 0) dressHands(holding && state.grip > 0);
      else if (holding && s.clock > 0.3) dressHands(true);
      pose(s, dt, state, sitK, big);
      legs(s, sitK);
      if (!holding) shake = 0;
      const atRail = Math.abs(s.x) > 0.02 && Math.abs(wrap(s.yaw - Math.sign(s.x) * Math.PI / 2)) < 1.4;
      rodAndHands(s, dt, atRail || rodK > 0.3);
      if (s.role !== ROLE.fish) {
        tiller(sitK);
        restOnKnee(sitK);
      }
      atLine(s, dt, pixel);
      if (holding) carry(s, state, dt, big);
      const out = Math.max(kneel, smooth(0.13, 0.22, Math.abs(s.x)) * 0.4);
      cover.value.x += (0.3 + 0.6 * out - cover.value.x) * (1 - Math.exp(-dt * 6));
      return state;
    },
    dispose() {
      boat.remove(root, tackle);
      view.scene.remove(cord.mesh, prey.fish, prey.lure);
      material.dispose();
      being.dispose();
      skeleton.dispose();
      solid.dispose();
      cord.mesh.geometry.dispose();
      cord.mesh.material.dispose();
      prey.dispose();
      equip(null);
      rod.pivot.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    },
  };
  wear(look);
  equip(rodLook);
  return person;
}
const NONE = Object.freeze({ kneel: 0, low: 0, near: 1, grip: 0, free: -1, done: false });
