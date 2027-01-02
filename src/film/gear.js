// Las cámaras: una de video y una de fotos con teleobjetivo. Cuelgan del pecho con su correa y suben al ojo para trabajar.
// En metros, con el objetivo hacia +z y el visor en el origen.
import * as THREE from '../three.js';
import { SIZE } from '../biologist/actor.js';
import { mix, ribbon, smooth, trunkAt } from '../biologist/body.js';
import { soft } from '../captain/kit.js';
import { mold } from '../captain/sculpt.js';
import { blend, limb } from '../fishing/view/sdf.js';
import { box, createBuilder, rope } from '../visual/geometry.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';

const TAU = Math.PI * 2;
const BLACK = { color: '#1c1e20', kind: KIND.plastic };
const GRIP = { color: '#2b2c2d', kind: KIND.plastic };
const METAL = { color: '#8d9093', kind: KIND.metal };
const GLASS = { color: '#182a3c', kind: KIND.gloss };
/** Tramo de objetivo, de z a z + long. */
const ring = (r, long, z, r2 = r) => new THREE.CylinderGeometry(r2, r, long, 40).rotateX(Math.PI / 2).translate(0, 0, z + long / 2);

/** Plástico moldeado de una pieza, con la empuñadura y el lomo fundidos. rubber(x, y, z): dónde va la goma, 0..1. */
const shell = (field, half, rubber) => [mold(field, half.map((v) => v[0]), half.map((v) => v[1]), 0.0042), {
  kind: KIND.plastic, tint: (x, y, z) => mix([0.016, 0.017, 0.019], [0.034, 0.033, 0.032], rubber(x, y, z)),
}];

function photoCamera({ add }) {
  add(...shell((x, y, z) => {
    let d = soft(x, y, z, [0, -0.012, 0.045], [0.066, 0.044, 0.022], 0.011);
    d = blend(d, limb(x, y, z, [-0.054, 0.018, 0.068, 0.0165], [-0.053, -0.04, 0.066, 0.0175]), 0.014); // empuñadura
    d = blend(d, soft(x, y, z, [0, 0.045, 0.043], [0.024, 0.016, 0.029], 0.011), 0.012);                   // pentaprisma
    return blend(d, soft(x, y, z, [0, 0.043, 0.008], [0.017, 0.013, 0.011], 0.006), 0.004);                // ocular
  }, [[-0.082, 0.078], [-0.066, 0.07], [-0.012, 0.092]], (x, y, z) => Math.max(smooth(-0.036, -0.042, x), smooth(0.012, 0.004, z) * smooth(0.02, 0.03, y))));
  add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.009, 20).translate(-0.053, 0.036, 0.07), METAL);
  for (const [r, h, x] of [[0.0135, 0.012, 0.044], [0.0095, 0.009, -0.034]]) add(new THREE.CylinderGeometry(r, r, h, 24).translate(x, 0.036, 0.046), METAL);
  add(box(0.072, 0.048, 0.002, 0.004, -0.018, 0.0225), GLASS);  // pantalla
  add(box(0.03, 0.007, 0.0015, 0, 0.047, 0.0722), { color: '#cfd2d2', kind: KIND.plastic });
  const white = { color: '#d9d6cc', kind: KIND.plastic };
  add(ring(0.033, 0.045, 0.066), BLACK);
  add(ring(0.0365, 0.014, 0.074), METAL);
  for (let i = 0; i < 5; i++) add(ring(0.0375, 0.0042, 0.093 + i * 0.006), GRIP); // anillo del zum, estriado
  add(ring(0.037, 0.072, 0.123), white);
  add(ring(0.0385, 0.02, 0.15), BLACK);
  add(ring(0.037, 0.07, 0.195, 0.045), white);
  add(ring(0.0462, 0.008, 0.262), { color: '#a33a2c', kind: KIND.plastic });
  add(new THREE.CylinderGeometry(0.052, 0.047, 0.055, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.2975), BLACK);
  add(new THREE.SphereGeometry(0.047, 32, 12, 0, TAU, 0, 0.9).rotateX(Math.PI / 2).translate(0, 0, 0.255), GLASS); // lente curva
  add(new THREE.TorusGeometry(0.0505, 0.0022, 8, 40).translate(0, 0, 0.325), GRIP);
}
function videoCamera({ add }) {
  add(...shell((x, y, z) => {
    let d = soft(x, y, z, [0, -0.03, 0.13], [0.04, 0.05, 0.095], 0.016);
    d = blend(d, soft(x, y, z, [0, -0.028, 0.022], [0.034, 0.038, 0.026], 0.01), 0.005); // batería
    d = blend(d, soft(x, y, z, [-0.043, -0.03, 0.13], [0.011, 0.036, 0.06], 0.01), 0.008);
    return blend(d, limb(x, y, z, [0, 0.03, 0.0, 0.0165], [0, 0.026, 0.06, 0.02]), 0.01); // visor
  }, [[-0.062, 0.05], [-0.088, 0.058], [-0.02, 0.232]], (x, y, z) => Math.max(smooth(-0.039, -0.044, x), smooth(0.05, 0.044, z))));
  add(rope([[0, 0.018, 0.07], [0, 0.066, 0.085], [0, 0.074, 0.14], [0, 0.068, 0.2], [0, 0.018, 0.215]], 0.0095, 36, 12), GRIP); // asa
  add(rope([[-0.02, 0.078, 0.2], [-0.02, 0.08, 0.25], [-0.02, 0.08, 0.31]], 0.0135, 16, 14), { color: '#3f4142', kind: KIND.cloth }); // micrófono
  add(new THREE.SphereGeometry(0.0135, 16, 12).translate(-0.02, 0.08, 0.31), { color: '#3f4142', kind: KIND.cloth });
  add(ring(0.006, 0.05, 0.16).translate(-0.02, 0.07, 0), METAL);
  const lens = (g) => g.translate(0, -0.025, 0);
  add(lens(ring(0.039, 0.06, 0.218)), BLACK);
  for (let i = 0; i < 6; i++) add(lens(ring(0.0405, 0.0045, 0.236 + i * 0.0065)), GRIP);
  add(lens(ring(0.041, 0.006, 0.278)), METAL);
  add(lens(new THREE.CylinderGeometry(0.05, 0.038, 0.048, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.308)), BLACK);
  add(lens(new THREE.SphereGeometry(0.044, 32, 12, 0, TAU, 0, 0.9).rotateX(Math.PI / 2).translate(0, 0, 0.267)), GLASS);
  add(lens(new THREE.TorusGeometry(0.0485, 0.0022, 8, 40).translate(0, 0, 0.332)), GRIP);
  add(box(0.005, 0.058, 0.084, 0.0425, -0.025, 0.13), { color: '#31485a', kind: KIND.gloss }); // pantalla
  add(new THREE.SphereGeometry(0.005, 12, 10).translate(0.03, 0.014, 0.226), { color: '#ff3a2a', kind: KIND.lamp }); // piloto
}

const EYE = new THREE.Matrix4().makeTranslation(0, 0.088, 0.118); // del hueso de la cabeza al ojo
const HANG = { photo: [0, -0.1, 0.155], video: [0, -0.1, 0.16] };

/** kind: 'photo' o 'video' · bones: de quien la lleva. */
export function createGear(view, kind, bones) {
  const material = createSolidMaterial(view.shared, { defines: { DRY: '' }, uniforms: { uAbsorption: view.absorption } });
  const piece = (fill) => {
    const builder = createBuilder();
    fill(builder);
    const mesh = new THREE.Mesh(builder.build(), material);
    mesh.layers.enable(1);
    castsShadow(mesh);
    bones.chest.add(mesh);
    return mesh;
  };
  const camera = piece(kind === 'photo' ? photoCamera : videoCamera);
  addOutline(camera, 0.002);
  const [, hy, hz] = HANG[kind];
  // La correa, colgada y con la cámara en alto.
  const strapTo = (points) => piece(({ add }) => {
    for (const s of [-1, 1]) ribbon((g, o) => add(g, o), points.map(([x, y, z]) => [s * x, y, z]), 0.0095, { color: kind === 'photo' ? '#7a3326' : '#3b3f42', kind: KIND.cloth });
  });
  const out = kind === 'photo' ? 0.026 : 0.052; // por encima del chaleco
  const on = (y, a) => trunkAt(y, a, out).map((v, i) => (i === 1 ? v - 1.26 : v)); // del cuerpo al hueso del pecho
  const collar = [[0.01, 0.25, -0.1], [0.082, 0.243, -0.05], [0.1, 0.228, 0.012]];
  const loose = strapTo([...collar, on(1.4, 0.62), on(1.3, 0.58), on(1.22, 0.5), [0.07, hy + 0.02, hz + 0.045]]);
  const lifted = strapTo([...collar, on(1.39, 0.68), [0.118, 0.1, 0.17], [0.115, 0.2, 0.185], [0.112, 0.17, 0.15], [0.07, 0.375, 0.163]]);
  const down = new THREE.Vector3(0, hy, hz);
  const tipped = new THREE.Quaternion();
  const swing = new THREE.Euler();
  const here = new THREE.Vector3();
  const last = new THREE.Vector3();
  const pace = new THREE.Vector3();
  const push = new THREE.Vector3();
  const sway = [0, 0, 0, 0]; // péndulo: ángulos y velocidades
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const m = new THREE.Matrix4();
  let up = 0;
  return {
    dispose() {
      for (const mesh of [camera, loose, lifted]) mesh.geometry.dispose();
      material.dispose();
    },
    /** raised: la lleva al ojo. Llamar después de mover los huesos. */
    update(dt, raised) {
      up = Math.min(1, Math.max(0, up + (raised ? dt : -dt) / 0.55));
      const e = up * up * (3 - 2 * up);
      bones.neck.updateMatrix();
      bones.head.updateMatrix();
      m.multiplyMatrices(bones.neck.matrix, bones.head.matrix).multiply(EYE).decompose(at, turn, size);
      // Colgada se balancea con los pasos y con el barco; el objetivo cae hacia delante.
      if (dt > 0) {
        bones.chest.getWorldPosition(here);
        push.copy(here).sub(last).divideScalar(dt * SIZE);
        last.copy(here);
        pace.lerp(push, Math.min(1, dt * 8));
        const jolt = Math.min(1.5, push.sub(pace).length());
        push.transformDirection(m.copy(bones.chest.matrixWorld).invert()).multiplyScalar(jolt);
        const step = Math.min(dt, 0.033);
        for (const [i, pull] of [[0, push.z], [1, push.x]]) {
          sway[i + 2] += (-46 * sway[i] - 4.5 * sway[i + 2] + 9 * pull) * step;
          sway[i] = Math.max(-0.3, Math.min(0.3, sway[i] + sway[i + 2] * step));
        }
      }
      tipped.setFromEuler(swing.set(0.5 + sway[0], 0, sway[1]));
      camera.position.lerpVectors(down, at, e);
      camera.quaternion.slerpQuaternions(tipped, turn, e);
      loose.visible = e < 0.5;
      lifted.visible = !loose.visible;
    },
  };
}
