// Manos en primera persona: el modelo de manos-pescador.js ya generado (assets/manos.bin), con su
// esqueleto de 17 huesos. Ejes de la caña: +Y hacia la punta, +Z arriba, +X derecha. Metros reales.
import * as THREE from '../../three.js';
import { reorder } from '../../visual/reorder.js';
import { addOutline, castsShadow } from '../../visual/living.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND } from '../../visual/solidMaterial.js';

const SKIN = 0xc98d6e; // piel con la que se pintó el modelo
const KINDS = [KIND.skin, KIND.skin, KIND.shirt]; // piel, uña, manga
const FOREARM = 0;
const HAND = 1;
const OPEN = [0.75, 1.05, 0.6]; // rad que se estira cada falange
const MAX_WRIST = 0.8; // rad que se dobla la muñeca respecto a la pose de agarre

/** Descarga y desempaqueta las dos manos: [derecha, izquierda]. Formato: packHands en bakeHands.js. */
export async function loadHands() {
  const response = await fetch(new URL('../../../assets/manos.bin', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`manos.bin: ${response.status}`);
  const buffer = await response.arrayBuffer();
  const size = new Uint32Array(buffer, 0, 1)[0];
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  let offset = 4 + size;
  const take = (Type, count) => {
    offset = Math.ceil(offset / 4) * 4;
    const view = new Type(buffer, offset, count);
    offset += view.byteLength;
    return view;
  };
  return header.map((h) => {
    const n = h.vertices;
    const position = Float32Array.from(take(Int16Array, n * 3), (v) => (v / 32767) * h.reach);
    const index = take(Uint16Array, h.indices);
    const facing = take(Int8Array, n * 3);
    const color = Float32Array.from(take(Uint8Array, n * 3), (v) => (v / 255) ** 2);
    const [shade, kind, bones, blend] = [take(Uint8Array, n), take(Uint8Array, n), take(Uint8Array, n * 2), take(Uint8Array, n)];
    const cloth = new THREE.Color(C.sleeve).toArray();
    // Compactos, en grupos de 4 bytes: son miles de vértices y la gráfica los lee en cada fotograma.
    const normal = new Int8Array(n * 4);
    const surface = new Int8Array(n * 4);
    const kinds = new Int8Array(n * 4);
    const decal = new Int8Array(n * 4);
    const skinIndex = new Uint8Array(n * 4);
    const skinWeight = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const sleeve = kind[i] === 2;
      if (sleeve) for (let k = 0; k < 3; k++) color[i * 3 + k] *= cloth[k];
      normal.set(facing.subarray(i * 3, i * 3 + 3), i * 4);
      surface.set([shade[i] / 255, sleeve ? 0.15 : 0.12, sleeve ? -1 : 0.12, 0].map((v) => Math.round(v * 127)), i * 4);
      kinds.set([KINDS[kind[i]], 2], i * 4);
      decal.set([-1, kind[i] === 1 ? -2 : -1], i * 4);
      skinIndex.set([bones[i * 2], bones[i * 2 + 1]], i * 4);
      skinWeight.set([255 - blend[i], blend[i]], i * 4);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, array, items, scaled = false] of [
      ['position', position, 3], ['normal', normal, 4, true], ['color', color, 3], ['aSurface', surface, 4, true],
      ['aKind', kinds, 4], ['aDecal', decal, 4], ['skinIndex', skinIndex, 4], ['skinWeight', skinWeight, 4, true],
    ]) geometry.setAttribute(name, new THREE.BufferAttribute(array, items, scaled));
    geometry.setIndex(new THREE.BufferAttribute(reorder(index, n), 1));
    return { ...h, geometry };
  });
}

/** Mano lista para montar. seat: cómo se coloca respecto a lo que agarra. */
export function createHand({ geometry, joints, axes, seat, arm }, material) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = Array.from({ length: 17 }, () => new THREE.Bone());
  bones[HAND].add(bones[FOREARM]);
  joints.forEach((at, i) => {
    const parent = i % 3 ? joints[i - 1] : [0, 0, 0];
    bones[2 + i].position.set(at[0] - parent[0], at[1] - parent[1], at[2] - parent[2]);
    bones[i % 3 ? 1 + i : HAND].add(bones[2 + i]);
  });
  mesh.add(bones[HAND]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  castsShadow(mesh, 0.012);
  addOutline(mesh, 0.0005, 0.003);

  const hinges = axes.map((a) => new THREE.Vector3(...a));
  const rest = new THREE.Vector3(...arm);
  const want = new THREE.Vector3();
  const back = new THREE.Matrix4();
  const none = new THREE.Quaternion();
  // Hacia dónde van dedos y palma, para posar la mano sobre algo que no es la caña.
  const knuckles = new THREE.Vector3();
  const tips = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    knuckles.add(want.fromArray(joints[i * 3]));
    tips.add(want.fromArray(joints[i * 3 + 2]));
  }
  knuckles.multiplyScalar(0.25);
  tips.multiplyScalar(0.25).sub(knuckles);
  const fingers = knuckles.clone().normalize();
  const palm = tips.addScaledVector(fingers, -tips.dot(fingers)).normalize();
  const basis = (f, p, out) => out.makeBasis(f, p, want.crossVectors(f, p));
  const mine = basis(fingers, palm, new THREE.Matrix4()).transpose();
  const pad = knuckles.clone().multiplyScalar(0.72).addScaledVector(palm, 0.026); // centro de la palma

  return {
    mesh,
    seat: new THREE.Matrix4().fromArray(seat),
    /** Palma apoyada en el punto `at`, mirando hacia `p`, con los dedos hacia `f` (perpendiculares). */
    lay(at, f, p) {
      basis(f, p, mesh.matrix).multiply(mine);
      want.copy(pad).applyMatrix4(mesh.matrix);
      mesh.matrix.setPosition(at.x - want.x, at.y - want.y, at.z - want.z);
      mesh.matrixWorldNeedsUpdate = true;
    },
    /** Abre los dedos: 0 = cerrada como sobre la caña .. 1 = extendida. */
    open(k, thumb = k) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) this.flex(i, j, -OPEN[j] * k);
      for (let j = 0; j < 3; j++) this.flex(4, j, -0.3 * thumb);
    },
    /** Dedo 0..4 (índice … pulgar), falange 0..2 y radianes respecto al agarre. */
    flex(finger, joint, angle) {
      const i = finger * 3 + joint;
      bones[2 + i].quaternion.setFromAxisAngle(hinges[i], angle);
    },
    /** Apunta el antebrazo al codo, en los ejes de la caña. Llamar con la mano ya colocada. */
    reach(elbow) {
      want.copy(elbow).applyMatrix4(back.copy(mesh.matrix).invert()).normalize();
      const { quaternion } = bones[FOREARM];
      quaternion.setFromUnitVectors(rest, want);
      const angle = quaternion.angleTo(none);
      if (angle > MAX_WRIST) quaternion.slerp(none, 1 - MAX_WRIST / angle);
    },
  };
}

/** Tiñe piel y manga con los colores de quien pesca. */
export function dressHand(geometry, { skin, sleeve, light = 0.56 }) {
  const { color, aKind } = geometry.attributes;
  const base = (geometry.userData.base ??= color.array.slice());
  const [s, c] = [[skin, SKIN, light], [sleeve, C.sleeve, 0.85]].map(([to, from, sun]) => { // de cerca y al sol, la piel pide menos luz
    const [a, b] = [new THREE.Color(to).toArray(), new THREE.Color(from).toArray()];
    return a.map((v, i) => (sun * v) / b[i]);
  });
  for (let i = 0; i < color.count; i++) {
    const tint = Math.round(aKind.getX(i)) === KIND.skin ? s : c;
    for (let j = 0; j < 3; j++) color.array[i * 3 + j] = base[i * 3 + j] * tint[j];
  }
  color.needsUpdate = true;
}
