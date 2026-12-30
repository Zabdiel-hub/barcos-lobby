// Batería marina con asa. O cuelga de la mano de alguien o está apoyada en algún sitio.
import * as THREE from '../three.js';
import { SIZE } from '../biologist/actor.js';
import { box, createBuilder, rope } from '../visual/geometry.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';

export const HANDLE = 0.31; // m del suelo al asa

function shape(worn) {
  const { add, build } = createBuilder();
  const plastic = { color: worn ? '#4a4640' : '#23292c', kind: KIND.plastic };
  const grime = (x, y, z) => { // la vieja: polvo, óxido y sulfato junto a los bornes
    const base = new THREE.Color('#4a4640').toArray();
    const rust = new THREE.Color('#7d4a2a').toArray();
    const k = Math.max(0, Math.sin(x * 41 + y * 23) * Math.sin(z * 37 - y * 31)) ** 1.5;
    return base.map((c, i) => c * (0.75 + y) + (rust[i] - c) * k * 0.75);
  };
  add(box(0.17, 0.2, 0.31, 0, 0.1, 0), worn ? { ...plastic, tint: grime } : plastic);
  add(box(0.182, 0.035, 0.322, 0, 0.206, 0), worn ? { ...plastic, tint: grime } : { color: '#2f7a4c', kind: KIND.plastic });
  for (const s of [-1, 1]) {
    add(box(0.004, 0.09, 0.2, s * 0.0865, 0.11, 0), { color: worn ? '#8d7f63' : '#e4dfcf', kind: KIND.plastic }); // etiqueta
    add(new THREE.CylinderGeometry(0.016, 0.019, 0.032, 14).translate(0.045, 0.238, s * 0.1), { color: worn ? '#9fb3a2' : s > 0 ? '#b03a2c' : '#3a3d40', kind: KIND.metal });
  }
  add(rope([[-0.02, 0.215, -0.12], [-0.02, HANDLE - 0.02, -0.085], [-0.02, HANDLE, 0], [-0.02, HANDLE - 0.02, 0.085], [-0.02, 0.215, 0.12]].map(([, y, z]) => [0, y, z]), 0.011, 22, 8), { color: worn ? '#5d5346' : '#15181a', kind: KIND.rope });
  return build();
}

export function createBattery(view, worn) {
  const material = createSolidMaterial(view.shared, { defines: { DRY: '' }, uniforms: { uAbsorption: view.absorption } });
  const mesh = new THREE.Mesh(shape(worn), material);
  mesh.layers.enable(1);
  mesh.scale.setScalar(SIZE);
  castsShadow(mesh);
  addOutline(mesh, 0.003);
  view.scene.add(mesh);
  const at = new THREE.Vector3();
  const from = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const turnFrom = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();
  const flat = new THREE.Euler();
  let holder = null; // quien la lleva
  let rest = null;   // { on: objeto o null, at: [x, y, z], yaw }
  let settle = 1;    // 0..1: acaba de cambiar de sitio

  function change() {
    from.copy(mesh.position);
    turnFrom.copy(mesh.quaternion);
    settle = 0;
  }
  return {
    mesh,
    /** Pasa a la mano de alguien (actor.js). */
    give(actor) {
      if (holder) holder.loaded = false;
      holder = actor;
      actor.loaded = true;
      change();
    },
    /** Se queda en un sitio. now: sin transición. */
    put(spot, now = false) {
      if (holder) holder.loaded = false;
      holder = null;
      rest = spot;
      change();
      if (now) settle = 1;
    },
    /** Punto del mundo del asa si estuviera en `spot`. */
    handleAt({ on, at: p }, out) {
      out.set(p[0], p[1] + HANDLE * SIZE, p[2]);
      if (!on) return out;
      on.updateWorldMatrix(true, false);
      return on.localToWorld(out);
    },
    /** Después de mover a la gente y al barco. */
    update(dt) {
      if (holder) {
        holder.grip(at);
        at.y -= HANDLE * SIZE;
        const axis = holder.axis(from2);
        turn.setFromEuler(flat.set(0, Math.atan2(axis.x, axis.z), 0));
      } else {
        turn.setFromEuler(flat.set(0, rest.yaw ?? 0, 0));
        at.set(...rest.at);
        if (rest.on) {
          rest.on.updateWorldMatrix(true, false);
          rest.on.localToWorld(at);
          turn.premultiply(rest.on.getWorldQuaternion(tilt));
        }
      }
      settle = Math.min(1, settle + dt / 0.22);
      mesh.position.lerpVectors(from, at, settle);
      mesh.quaternion.slerpQuaternions(turnFrom, turn, settle);
    },
  };
}
const from2 = new THREE.Vector3();
