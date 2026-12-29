// Esqueleto de los animales y los peces: una columna de vértebras que ondula y extremidades de dos huesos.
// La malla mide 1 de largo, mira a +Z y tiene la columna en y = 0.
import * as THREE from '../three.js';

export const SPINE = 14; // vértebras, del hocico (z = 0.5) a la cola (z = -0.5)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Vértebras a las que sigue un punto del tronco: [a, b, cuánto de b]. */
export const spineAt = (x, y, z) => {
  const f = clamp((0.5 - z) * (SPINE - 1), 0, SPINE - 1.001);
  const i = Math.floor(f);
  return [i, i + 1, f - i];
};
const vertebra = (z) => Math.round(clamp((0.5 - z) * (SPINE - 1), 0, SPINE - 1));
/** Extremidad número k, nacida a la altura z. along(x, y, z, u, v): 0 en el cuerpo, 1 en la punta. */
export const limbAt = (k, z, along = (x, y, pz, u) => u) => (...p) => {
  const t = along(...p);
  const root = SPINE + k * 2;
  return t < 0.3 ? [vertebra(z), root, smooth(0, 0.28, t)] : [root, root + 1, smooth(0.38, 0.72, t)];
};
/** Pieza que gira entera con el primer hueso de la extremidad k: una mandíbula. */
export const rigid = (k) => () => [SPINE + k * 2, SPINE + k * 2, 0];

/**
 * swim: Vector4 con fase, amplitud, ondas por largo y arco · wave(z): cuánto ondula cada altura ·
 * vertical: la ballena ondula de arriba abajo · bend(z): forma del arco ·
 * pose(turn): coloca las extremidades antes de cada dibujado.
 */
export function createRig({ swim, wave, vertical = false, bend = (z) => z * z, limbs = [], pose = () => {} }) {
  const bones = Array.from({ length: SPINE + limbs.length * 2 }, () => new THREE.Bone());
  const skeleton = new THREE.Skeleton(bones);
  // turn[k] = [giro de la raíz, giro de la segunda articulación], en rad (x, y, z).
  const turn = limbs.map(() => [new THREE.Euler(), new THREE.Euler()]);
  const spine = Array.from({ length: SPINE }, () => new THREE.Matrix4());
  const m = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  const shift = (z) => wave(z) * Math.sin(swim.x + z * swim.z) * swim.y + swim.w * bend(z);
  const pivot = (out, parent, at, euler) => out.copy(parent)
    .multiply(m.makeRotationFromEuler(euler).setPosition(at[0], at[1], at[2]))
    .multiply(back.makeTranslation(-at[0], -at[1], -at[2]));
  const second = new THREE.Matrix4();
  // El dibujado pide los huesos una vez por fotograma: aquí se colocan.
  skeleton.update = () => {
    pose(turn);
    const step = 1 / (SPINE - 1);
    for (let i = 0; i < SPINE; i++) {
      const z = 0.5 - i * step;
      const angle = Math.atan((shift(z + step / 2) - shift(z - step / 2)) / step);
      const s = shift(z);
      if (vertical) m.makeRotationX(-angle).setPosition(0, s, z); else m.makeRotationY(angle).setPosition(s, 0, z);
      spine[i].copy(m).multiply(back.makeTranslation(0, 0, -z)).toArray(skeleton.boneMatrices, i * 16);
    }
    limbs.forEach(({ at, joint }, k) => {
      const [a, b] = turn[k];
      const o = (SPINE + k * 2) * 16;
      pivot(second, spine[vertebra(at[2])], at, a).toArray(skeleton.boneMatrices, o);
      const root = second.clone();
      pivot(second, root, joint ?? at, b).toArray(skeleton.boneMatrices, o + 16);
    });
    if (skeleton.boneTexture) skeleton.boneTexture.needsUpdate = true;
  };
  return {
    turn,
    limbs,
    skin(geometry, material) {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bindMode = THREE.DetachedBindMode; // los huesos van en medidas de la malla
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      return mesh;
    },
  };
}
