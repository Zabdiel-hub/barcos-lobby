// Quien maneja el barco: va sentado en la banca de popa con la mano derecha en el timón.
// Solo mira la simulación (rumbo, velocidad, pala); nunca la cambia.
import * as THREE from '../three.js';
import { createSkeleton, smooth } from '../biologist/body.js';
import { TILLER } from '../visual/panga.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { createSolidMaterial } from '../visual/solidMaterial.js';
import { captainBody } from './body.js';
import { CAPTAINS, captainId } from './looks.js';

const SIZE = 0.3;                    // unidades del juego por metro
const SEAT = [-0.105, 0.05, 0.585];
const YAW = Math.PI - 0.22;          // mira a proa, algo vuelto hacia el timón
const GRIP = [0.0235, -0.1, 0.004];  // centro del puño derecho, desde la muñeca
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** boat: grupo del barco · rudder: su pala. */
export function createCaptain(view, boat, rudder, id) {
  const { bones, skeleton } = createSkeleton();
  const cover = { value: new THREE.Vector2(0.3, SIZE) }; // siempre bajo el toldo
  const material = createSolidMaterial(view.shared, { defines: { PERSON: '', RIGGED: '', DRY: '', LIVE: '0.6', SHADED: '' }, uniforms: { uAbsorption: view.absorption, uCover: cover } });
  const root = new THREE.Group();
  root.position.set(...SEAT);
  root.rotation.y = YAW;
  root.add(bones.hips);
  const mesh = new THREE.SkinnedMesh(captainBody(captainId(id)), material);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.layers.enable(1);
  castsShadow(mesh);
  const line = addOutline(mesh, 0.003);
  root.add(mesh);
  boat.add(root);

  const hipsY = bones.hips.position.y;
  const upper = bones.foreR.position.length();
  const lower = bones.handR.position.length();
  const restUpper = bones.foreR.position.clone().normalize();
  const restLower = bones.handR.position.clone().normalize();
  const [hold, tip, side, ahead, wrist, shoulder, reach, pole, elbow, away] = Array.from({ length: 10 }, () => new THREE.Vector3());
  const basis = new THREE.Matrix4();
  const spin = new THREE.Quaternion();
  const other = new THREE.Quaternion();
  let clock = Math.random() * 20;
  let steer = 0;
  let push = 0;
  let gaze = 0;

  /** Brazo derecho: lleva el puño a la empuñadura con dos huesos y el codo hacia fuera y abajo. */
  function holdTiller() {
    root.updateWorldMatrix(true, true);
    rudder.updateWorldMatrix(true, false);
    rudder.localToWorld(hold.set(...TILLER));
    rudder.localToWorld(tip.set(TILLER[0], TILLER[1], TILLER[2] - 0.1));
    const { parent } = bones.armR;
    parent.worldToLocal(hold);
    ahead.copy(parent.worldToLocal(tip)).sub(hold).normalize(); // del timón hacia proa: eje z de la mano
    // Palma hacia abajo: x de la mano mira al fondo del barco.
    side.set(0, -1, 0).addScaledVector(ahead, ahead.y).normalize();
    away.crossVectors(ahead, side);
    basis.makeBasis(side, away, ahead);
    spin.setFromRotationMatrix(basis);
    wrist.set(...GRIP).applyQuaternion(spin);
    wrist.subVectors(hold, wrist);

    shoulder.copy(bones.armR.position);
    reach.subVectors(wrist, shoulder);
    const d = clamp(reach.length(), 0.08, (upper + lower) * 0.995);
    reach.normalize();
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    pole.set(-0.55, -0.75, -0.2);
    pole.addScaledVector(reach, -pole.dot(reach)).normalize();
    elbow.copy(shoulder).addScaledVector(reach, along).addScaledVector(pole, out);
    bones.armR.quaternion.setFromUnitVectors(restUpper, away.subVectors(elbow, shoulder).normalize());
    other.copy(bones.armR.quaternion).invert();
    away.copy(shoulder).addScaledVector(reach, d).sub(elbow).applyQuaternion(other).normalize();
    bones.foreR.quaternion.setFromUnitVectors(restLower, away);
    // La mano no gira con el brazo: sigue a la empuñadura.
    bones.handR.quaternion.copy(bones.foreR.quaternion).invert().multiply(other).multiply(spin);
  }

  const captain = {
    set visible(on) { root.visible = on; },
    wear(next) { mesh.geometry = captainBody(captainId(next)); if (line) line.geometry = mesh.geometry; root.scale.setScalar(SIZE * CAPTAINS[captainId(next)].height); },
    /** rudder: -1..1 · speed y omega del barco. */
    update(dt, { rudder: turn = 0, speed = 0, omega = 0 }) {
      if (!root.visible) return;
      clock += dt;
      const k = 1 - Math.exp(-dt * 5);
      const before = push;
      steer += (turn - steer) * k;
      push += (clamp(speed / 3.6, -1, 1) - push) * (1 - Math.exp(-dt * 2));
      const surge = clamp((push - before) / Math.max(dt, 1e-3), -1, 1); // al acelerar se echa atrás
      const breath = Math.sin(clock * 1.7);
      const set = (name, x, y = 0, z = 0) => bones[name].rotation.set(x, y, z);
      bones.hips.position.y = hipsY - 0.45;
      set('hips', 0, 0, 0);
      set('spine', 0.09 + 0.012 * breath - 0.09 * surge, -0.1 * steer, clamp(omega * push * 0.12, -0.12, 0.12));
      set('chest', 0.05 + 0.012 * breath, -0.12 - 0.1 * steer, 0.02 * Math.sin(clock * 0.6));
      set('legL', -1.5, 0.16);
      set('legR', -1.42, -0.12);
      set('shinL', 1.42);
      set('shinR', 1.2);
      set('footL', 0.06);
      set('footR', 0.2);
      // La izquierda descansa en la rodilla.
      set('armL', -0.6 + 0.02 * breath, 0, 0.12);
      set('foreL', -0.72, 0.25, 0);
      set('handL', 0.3);
      // Mira adonde va a girar; en recta, vigila de vez en cuando a los lados.
      const want = clamp(steer * 0.75 + 0.18, -0.9, 1) + 0.28 * Math.sin(clock * 0.31) * Math.sin(clock * 0.17) * (1 - Math.abs(steer));
      gaze += (want - gaze) * (1 - Math.exp(-dt * 3.5));
      set('neck', -0.03, gaze * 0.4);
      set('head', -0.04 + 0.03 * smooth(0.5, 1, Math.abs(push)), gaze * 0.6);
      holdTiller();
    },
    dispose() {
      boat.remove(root);
      material.dispose();
      line?.material.dispose();
      skeleton.dispose();
    },
  };
  captain.wear(id);
  return captain;
}
