// Farol de queroseno colgado de un brazo en la popa. Se enciende solo al ponerse el sol.
import * as THREE from '../three.js';
import { createBuilder, rope } from './geometry.js';
import { KIND } from './solidMaterial.js';

/** De dónde cuelga, en ejes del barco. */
export const LAMP = [0.19, 0.715, 0.945];
const FLAME = -0.135; // la llama, por debajo del gancho

export function buildLamp({ metal: paint = '#8f3a2c', glass = '#ffb765' } = {}) {
  const { add, build } = createBuilder();
  const turned = (profile, options) => add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 28), options);
  const metal = { color: paint, kind: KIND.gloss };
  turned([[0, -0.186], [0.034, -0.186], [0.037, -0.18], [0.036, -0.166], [0.026, -0.158], [0.017, -0.155]], metal); // depósito
  turned([[0.017, -0.156], [0.0245, -0.145], [0.0265, -0.132], [0.0235, -0.116], [0.0165, -0.106]], { color: glass, kind: KIND.lamp }); // cristal
  turned([[0.019, -0.107], [0.026, -0.103], [0.024, -0.096], [0.013, -0.088], [0.012, -0.078], [0.016, -0.075], [0, -0.069]], metal); // chimenea
  for (const side of [-1, 1]) add(rope([[side * 0.032, -0.17, 0], [side * 0.037, -0.14, 0], [side * 0.034, -0.11, 0], [side * 0.02, -0.095, 0]], 0.0028, 14, 6), metal);
  for (const angle of [0, Math.PI / 2]) add(new THREE.TorusGeometry(0.0272, 0.0011, 5, 28).scale(1, 0.72, 1).rotateY(angle).translate(0, -0.131, 0), { color: '#55504a', kind: KIND.metal });
  add(rope([[-0.03, -0.098, 0], [-0.026, -0.06, 0], [0, -0.04, 0], [0.026, -0.06, 0], [0.03, -0.098, 0]], 0.0018, 20, 5), { color: '#77716a', kind: KIND.metal }); // asa
  add(rope([[0, 0.02, 0], [0.002, -0.01, 0], [0, -0.042, 0]], 0.0035, 6, 6), { color: '#6f7f52', kind: KIND.rope });
  return build();
}

/** Enciende y apaga el farol según el sol, y lo deja colgar a plomo. */
export function createLampLight(shared) {
  const point = new THREE.Vector3();
  let lit = false;
  let glow = 0;
  let age = 0;
  return {
    /** Fuerza de la luz ahora mismo, 0..1. */
    get glow() { return glow; },
    update(dt) {
      const sun = shared.uSunPos.value.y;
      if (lit ? sun > 0.07 : sun < 0.035) {
        lit = !lit;
        age = 0;
      }
      age += dt;
      const catching = lit && age < 1.1 ? 0.55 + 0.45 * Math.sin(age * 31) * Math.sin(age * 13) : 1; // prende a trompicones
      glow += ((lit ? catching : 0) - glow) * (1 - Math.exp(-dt * (lit ? 9 : 2.5)));
      if (!lit && glow < 0.004) glow = 0;
    },
    /** Cuelga el farol de un barco y pone su luz en `uniform`. */
    hang(lamp, tilt, uniform, phase = 0) {
      lamp.rotation.set(-tilt.pitch * 1.5, 0, -tilt.roll * 1.8);
      if (!uniform) return;
      if (!glow) { uniform.value.w = 0; return; }
      const t = shared.uTime.value + phase;
      lamp.updateWorldMatrix(true, false);
      lamp.localToWorld(point.set(0, FLAME, 0));
      uniform.value.set(point.x, point.y, point.z, glow * (1 + 0.035 * Math.sin(t * 9.1) + 0.025 * Math.sin(t * 23.7)));
    },
  };
}
