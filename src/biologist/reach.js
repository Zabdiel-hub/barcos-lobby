// Lleva el puño derecho a un punto del mundo con dos huesos: el codo cae hacia fuera y abajo.
import * as THREE from '../three.js';

const GRIP = [0.0235, -0.1, 0.004]; // centro del puño, desde la muñeca
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createReach(bones) {
  const upper = bones.foreR.position.length();
  const lower = bones.handR.position.length();
  const restUpper = bones.foreR.position.clone().normalize();
  const restLower = bones.handR.position.clone().normalize();
  const [hold, side, ahead, wrist, shoulder, line, pole, elbow, away] = Array.from({ length: 9 }, () => new THREE.Vector3());
  const basis = new THREE.Matrix4();
  const [spin, arm, fore, undo, world] = Array.from({ length: 5 }, () => new THREE.Quaternion());
  const { parent } = bones.armR;

  return {
    grip(out) {
      bones.handR.updateWorldMatrix(true, false);
      return bones.handR.localToWorld(out.set(...GRIP));
    },
    axis(out) {
      bones.handR.updateWorldMatrix(true, false);
      return out.set(0, 0, 1).transformDirection(bones.handR.matrixWorld);
    },
    /** target: punto del mundo · k: 0 deja la postura como está, 1 llega del todo. */
    to(target, k) {
      parent.updateWorldMatrix(true, false);
      parent.worldToLocal(hold.copy(target));
      parent.getWorldQuaternion(world).invert();
      side.set(0, -1, 0).applyQuaternion(world); // la palma mira al suelo
      ahead.set(0, 0, 1).addScaledVector(side, -side.z).normalize();
      away.crossVectors(ahead, side);
      spin.setFromRotationMatrix(basis.makeBasis(side, away, ahead));
      wrist.subVectors(hold, away.set(...GRIP).applyQuaternion(spin));

      shoulder.copy(bones.armR.position);
      line.subVectors(wrist, shoulder);
      const d = clamp(line.length(), 0.08, (upper + lower) * 0.995);
      line.normalize();
      const along = (upper * upper - lower * lower + d * d) / (2 * d);
      const out = Math.sqrt(Math.max(0, upper * upper - along * along));
      pole.set(-0.7, -0.5, -0.3);
      pole.addScaledVector(line, -pole.dot(line)).normalize();
      elbow.copy(shoulder).addScaledVector(line, along).addScaledVector(pole, out);
      arm.setFromUnitVectors(restUpper, away.subVectors(elbow, shoulder).normalize());
      undo.copy(arm).invert();
      away.copy(shoulder).addScaledVector(line, d).sub(elbow).applyQuaternion(undo).normalize();
      fore.setFromUnitVectors(restLower, away);
      bones.armR.quaternion.slerp(arm, k);
      bones.foreR.quaternion.slerp(fore, k);
      bones.handR.quaternion.slerp(undo.premultiply(fore.invert()).multiply(spin), k);
    },
  };
}
