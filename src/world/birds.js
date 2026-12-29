// Gaviotas reidoras (Leucophaeus atricilla) que dan vueltas sobre los bancos de pesca y la isla: señalan
// desde lejos dónde hay peces. Y los pelícanos posados en la repisa de roca.
import * as THREE from '../three.js';
import { buildBird } from '../pelican/bird.js';
import { bakeOcclusion } from '../visual/bake.js';
import { createBuilder, surface } from '../visual/geometry.js';
import { addOutline } from '../visual/living.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';
import { clamp, hash, smooth } from './noise.js';

const TAU = Math.PI * 2;
const rgb = (hex) => new THREE.Color(hex).toArray();
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const WHITE = rgb('#d9d8d0');
const GREY = rgb('#7f878c');
const BLACK = rgb('#1c1d20');
const HOOD = rgb('#2b2624');

/** x = envergadura (1 a cada lado), z = adelante. aSurface.w = 1 en las alas: el shader las dobla en hombro y muñeca. */
function buildGull() {
  const { add, build } = createBuilder();
  const kind = KIND.feather;
  // Cuerpo ahusado, del pico a la rabadilla.
  add(surface(16, 22, (u, v) => {
    const a = u * TAU;
    const z = 0.4 - 0.78 * v;
    const r = 0.092 * Math.sin(Math.PI * (0.04 + 0.92 * v) ** 0.82) ** 0.75 + 0.022 * Math.exp(-(((v - 0.14) / 0.09) ** 2)); // cabeza marcada
    return [Math.sin(a) * r, 0.02 + Math.cos(a) * r * (Math.cos(a) < 0 ? 1.05 : 0.85) + 0.02 * smooth(0.3, 0.05, v), z];
  }), {
    kind, decal: () => [-1, 0],
    tint: (x, y, z) => mix(mix(WHITE, GREY, smooth(0.05, 0.09, y) * smooth(0.2, 0.1, z) * smooth(-0.32, -0.24, z)), HOOD, smooth(0.2, 0.235, z + y * 0.25)),
  });
  // Pico rojizo, algo ganchudo, y ojos.
  add(new THREE.ConeGeometry(0.021, 0.13, 10).rotateX(Math.PI / 2 + 0.16).scale(0.8, 1, 1).translate(0, 0.022, 0.43), { kind: KIND.gloss, tint: (x, y, z) => mix(rgb('#7a2a20'), BLACK, smooth(0.45, 0.48, z)) });
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.0125, 10, 8).translate(s * 0.052, 0.055, 0.315), { color: '#e6e2d8', kind: KIND.gloss });
    add(new THREE.SphereGeometry(0.0105, 10, 8).translate(s * 0.0575, 0.056, 0.318), { color: '#070707', kind: KIND.gloss });
    // Ala: brazo, mano y punta afilada; las remeras asoman por detrás como dedos.
    add(surface(34, 8, (u, v) => {
      const x = 0.045 + 0.955 * u;
      const lead = 0.13 + 0.1 * smooth(0, 0.4, u) - 0.27 * smooth(0.4, 1, u) ** 1.3;
      const quill = 0.018 * Math.abs(Math.sin(u * 40)) * smooth(0.5, 1, v) * smooth(0.05, 0.2, u);
      const chord = 0.25 * (1 - 0.3 * u) * Math.sqrt(clamp(1.02 - u ** 2.6, 0.004, 1)) - quill;
      const camber = 0.034 * Math.sin(Math.PI * Math.min(1, v * 1.25 + 0.05)) * (1 - 0.7 * u) + 0.012 * smooth(0.25, 0, v) * (1 - u);
      return [s * x, 0.032 + camber, lead - chord * v];
    }), {
      kind, wave: 1, glow: 0.45, decal: (u, v) => [u * 30, v * 5.2],
      tint: (x, y, z, u, v) => mix(mix(GREY, WHITE, smooth(0.8, 0.97, v) * smooth(0.75, 0.6, u) + 0.5 * smooth(0.12, 0, v)), BLACK, smooth(0.7, 0.8, u + 0.06 * v)),
    });
    // Patas recogidas bajo la cola.
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 5).rotateX(Math.PI / 2 - 0.1).translate(s * 0.025, -0.045, -0.26), { color: '#5a241f', kind: KIND.gloss });
  }
  add(surface(12, 5, (u, v) => { // cola en abanico
    const a = (u - 0.5) * 0.8;
    const r = 0.06 + 0.24 * v;
    return [Math.sin(a) * r, 0.03 + 0.01 * Math.cos(a * 4), -0.24 - Math.cos(a) * r * (1 - 0.03 * Math.abs(Math.sin(u * 22)))];
  }), { kind, tint: () => WHITE, glow: 0.4, decal: (u, v) => [u * 8, v * 1.4] });
  return bakeOcclusion(build(), { strength: 0.6 });
}

/** flocks: bandadas · perches: pelícanos posados, { x, y, z, yaw, size, expansion }. */
export function createBirds(shared, absorption, flocks, perches = []) {
  const group = new THREE.Group();
  const shape = buildGull();
  const living = (defines, uniforms = {}) => createSolidMaterial(shared, { defines: { DRY: '', LIVE: '1.0', ...defines }, uniforms: { uAbsorption: absorption, ...uniforms } });
  const material = living({ GULL: '' });
  const matrix = new THREE.Matrix4();
  const meshes = flocks.map(({ x, z, radius, height, count, expansion }, f) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
    g.setIndex(shape.index);
    const flight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const k = f * 20 + i;
      flight.set([radius * (0.35 + 0.75 * hash(k)), height * (0.75 + 0.6 * hash(k + 1)), hash(k + 2), (hash(k + 3) > 0.5 ? 1 : -1) * (0.16 + 0.12 * hash(k + 4))], i * 4);
    }
    g.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 4));
    const mesh = new THREE.InstancedMesh(g, material, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, height, z), radius * 2);
    mesh.userData = { expansion, x, z, reach: 95 };
    const line = addOutline(mesh, 0.004);
    if (line) {
      line.frustumCulled = true;
      line.boundingSphere = mesh.boundingSphere;
    }
    group.add(mesh);
    return mesh;
  });

  // Pelícanos posados: la misma ave que Don Pelícano, cada uno mirando a su lado.
  const uHead = { value: new THREE.Vector4() };
  const uBreath = { value: 0 };
  for (const expansion of new Set(perches.map((p) => p.expansion))) {
    const here = perches.filter((p) => p.expansion === expansion);
    const mesh = new THREE.InstancedMesh(buildBird(), living({ BIRD: '' }, { uHead, uBreath }), here.length);
    const turn = new THREE.Quaternion();
    here.forEach((p, i) => mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3().setScalar(p.size))));
    mesh.userData = { expansion, x: here[0].x, z: here[0].z, reach: 45 };
    addOutline(mesh, 0.004);
    mesh.onBeforeRender = () => {
      const t = shared.uTime.value;
      uHead.value.set(0.7 * Math.sin(t * 0.31) * smooth(-0.2, 0.5, Math.sin(t * 0.13)), 0.04 * Math.sin(t * 0.8), 0, smooth(0.985, 1, Math.sin(t * 1.3)));
      uBreath.value = 0.5 + 0.5 * Math.sin(t * 1.7);
    };
    group.add(mesh);
    meshes.push(mesh);
  }
  let open = () => true;
  return {
    group,
    show(isOpen) { open = isOpen; },
    update(x, z) {
      for (const m of meshes) m.visible = open(m.userData.expansion) && Math.hypot(m.userData.x - x, m.userData.z - z) < m.userData.reach;
    },
  };
}
