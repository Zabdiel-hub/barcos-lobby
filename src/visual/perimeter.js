// Borde del lobby: pilotes envejecidos unidos por cabos, boyas entre ellos y,
// siempre por fuera del área jugable, nenúfares y hojas caídas.
import * as THREE from '../three.js';
import { perimeterPoints } from '../lobby.js';
import { createBuilder, rope } from './geometry.js';
import { KIND, createSolidMaterial } from './solidMaterial.js';
import { PALETTE as C } from './settings.js';

const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Puntos del contorno en orden, alternando pilote (par) y boya (impar). */
function orderedPoints(lobby) {
  const spacing = lobby.shape === 'circle' ? (Math.PI * lobby.size) / 64 : 1;
  const points = perimeterPoints(lobby, spacing).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  // Que una esquina caiga siempre en pilote.
  const corner = points.reduce((best, [x, z], i) => {
    const [bx, bz] = points[best];
    return Math.abs(x) + Math.abs(z) > Math.abs(bx) + Math.abs(bz) + 1e-6 ? i : best;
  }, 0);
  return [...points.slice(corner), ...points.slice(0, corner)];
}

function instances(geometry, material, places) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  const dummy = new THREE.Object3D();
  places.forEach(({ x, y = 0, z, turn = 0, tilt = 0, scale = 1, height = scale }, i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, turn, tilt * 0.6);
    dummy.scale.set(scale, height, scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Disco plano con muesca: nenúfar u hoja según la forma. */
function leafShape(color, stretch, notch) {
  const { add, build } = createBuilder();
  const disc = new THREE.CircleGeometry(1, 14, notch / 2, Math.PI * 2 - notch).rotateX(-Math.PI / 2).scale(stretch, 1, 1);
  const p = disc.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, 0.012 + 0.05 * Math.hypot(p.getX(i), p.getZ(i)) ** 4);
  disc.computeVertexNormals();
  add(disc, { color, glow: 0.1, kind: KIND.plastic });
  return build();
}

export function createPerimeter(shared, absorption, lobby) {
  const group = new THREE.Group();
  const points = orderedPoints(lobby);
  const piles = points.filter((_, i) => i % 2 === 0);
  const buoys = points.filter((_, i) => i % 2 === 1);
  const fixed = createSolidMaterial(shared, { uniforms: { uAbsorption: absorption } });
  const floating = createSolidMaterial(shared, { defines: { FLOATING: '' }, uniforms: { uAbsorption: absorption } });

  const pile = createBuilder();
  pile.add(new THREE.CylinderGeometry(0.075, 0.1, 1.3, 12, 3), {
    color: C.wood, kind: KIND.wood, grain: 1, ao: (x, y) => 0.5 + 0.5 * Math.min(1, Math.max(0, y / 0.35)),
  });
  const pileMesh = instances(pile.build(), fixed, piles.map(([x, z], i) => ({
    x, z, turn: hash(i) * 6, tilt: (hash(i + 50) - 0.5) * 0.12, scale: 0.9 + hash(i + 9) * 0.3, height: 0.9 + hash(i + 3) * 0.35,
  })));

  const cord = createBuilder();
  piles.forEach(([ax, az], i) => {
    const [bx, bz] = piles[(i + 1) % piles.length];
    cord.add(rope([[ax, 0.46, az], [(ax + bx) / 2, 0.3, (az + bz) / 2], [bx, 0.46, bz]], 0.018, 8, 6), { color: C.pileRope, kind: KIND.rope });
  });

  const buoy = createBuilder();
  buoy.add(new THREE.SphereGeometry(0.13, 18, 12).translate(0, 0.03, 0), {
    color: C.buoy, glow: 0.08, kind: KIND.plastic, ao: (x, y) => 0.6 + 0.4 * Math.min(1, Math.max(0, y / 0.08 + 0.4)),
    band: (x, y) => 0.025 - Math.abs(y - 0.07),
  });
  const buoyMesh = instances(buoy.build(), floating, buoys.map(([x, z], i) => ({ x, z, turn: hash(i) * 6, tilt: (hash(i) - 0.5) * 0.7 })));

  // Flora: empujada hacia fuera desde el contorno, en grupos.
  const scatter = (count, seed, near, far, size) => Array.from({ length: count }, (_, i) => {
    const [x, z] = points[Math.floor(hash(seed + Math.floor(i / 4)) * points.length)];
    const push = 1 + (near + hash(seed + i * 3.1) * (far - near)) / Math.hypot(x, z);
    const slide = (hash(seed + i * 5.7) - 0.5) * 2.4;
    const r = Math.hypot(x, z);
    return {
      x: x * push - (z / r) * slide, z: z * push + (x / r) * slide,
      turn: hash(seed + i) * 6.3, scale: size * (0.6 + hash(seed + i * 2.3) * 0.7), height: size,
    };
  }).filter(({ x, z }) => (lobby.shape === 'circle' ? Math.hypot(x, z) : Math.max(Math.abs(x), Math.abs(z))) > lobby.size / 2 + size);
  const lilies = instances(leafShape(C.lily, 1, 0.5), floating, scatter(64, 5, 0.5, 2.6, 0.32));
  const leaves = instances(leafShape(C.leaf, 0.5, 0), floating, scatter(48, 91, 0.3, 2.2, 0.11));

  const cordMesh = new THREE.Mesh(cord.build(), fixed);
  for (const mesh of [pileMesh, buoyMesh]) mesh.layers.enable(1);
  group.add(pileMesh, buoyMesh, cordMesh, lilies, leaves);
  group.userData.instanced = [{ mesh: pileMesh, each: 3 }, { mesh: buoyMesh, each: 2, floats: true }]; // donde salpica la lluvia

  return group;
}
