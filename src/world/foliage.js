// Árboles de la orilla: almendros, palmeras de coco, mangle y matorral. Una malla cercana y otra lejana de cada uno,
// repartidas en la gráfica por instancias; de lejos, la textura de copas del terreno hace el resto.
import * as THREE from '../three.js';
import { reorderGeometry } from '../visual/reorder.js';
import { passMode } from '../visual/solidMaterial.js';
import { surface } from '../visual/geometry.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { REFLECTED } from './terrain.js';
import { hash, smooth } from './noise.js';

const PART = { bark: 0, leaf: 1, frond: 2, blob: 3 };
const MAX = 3200;

const vertexShader = /* glsl */ `
attribute vec2 aPart; // tipo, vaivén
attribute float aTone;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
varying float vPart;
varying float vTone;
varying float vShade;
uniform float uTime;
void main() {
  vec3 p = position;
  vec2 root = instanceMatrix[3].xz;
  p *= smoothstep(0.9, 2.0, distance(root, cameraPosition.xz)); // no tapa la vista si queda encima de la cámara
  vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
  float gust = sin(uTime * 1.3 + root.x * 0.7 + root.y * 0.4) + 0.5 * sin(uTime * 3.1 + world.x * 3.0 + world.z * 2.0);
  world.x += aPart.y * gust * 0.022;
  world.z += aPart.y * gust * 0.012;
  vWorld = world.xyz;
  vNormalW = normalize(mat3(instanceMatrix) * normal);
  vUv = uv;
  vPart = aPart.x;
  vTone = aTone * 0.55 + 0.45 * fract(root.x * 0.37 + root.y * 0.71);
  vShade = clamp(p.y * 0.35 + 0.45, 0.35, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
varying float vPart;
varying float vTone;
varying float vShade;
uniform sampler2D uCanopy;
uniform vec3 uLeafA;
uniform vec3 uLeafB;
uniform int uPass;
${COMMON_GLSL}
void main() {
  if (uPass == 1 && vWorld.y < -0.02) discard;
  int part = int(vPart + 0.5);
  vec3 n = normalize(vNormalW);
  vec3 albedo;
  float leafy = 1.0;
  float open = 1.0;
  if (part == ${PART.leaf}) {
    // Un ramillete: siete hojas alargadas que salen del centro.
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q);
    float a = atan(q.y, q.x) * 1.114 + 0.3 * r;
    float lobe = abs(fract(a) - 0.5) * 2.0;
    float edge = (1.0 - r) * (0.35 + 1.4 * r);
    if (lobe > edge * 1.7 && r > 0.12) discard;
    albedo = mix(uLeafA, uLeafB, vTone * 0.75 + 0.25 * r) * (0.75 + 0.35 * ramp(0.0, 0.25, lobe));
  } else if (part == ${PART.frond}) {
    // Palma: nervio central y folíolos.
    float x = abs(vUv.y * 2.0 - 1.0);
    float comb = abs(fract(vUv.x * 26.0 + x * 1.6) - 0.5) * 2.0;
    float limit = sin(3.1416 * clamp(vUv.x * 0.94 + 0.06, 0.0, 1.0));
    if (x > 0.07 && (comb > 0.72 || x > limit)) discard;
    albedo = mix(uLeafA, uLeafB, vTone * 0.6 + 0.4 * vUv.x) * (x < 0.07 ? 1.5 : 1.0);
  } else if (part == ${PART.blob}) {
    vec4 c = texture(uCanopy, vec2(vWorld.x + vWorld.y * 0.7, vWorld.z + vWorld.y * 0.9) / 3.3);
    albedo = mix(uLeafA, uLeafB, vTone * 0.6 + 0.4 * c.a) * (0.35 + 0.85 * c.b);
    n = normalize(n + vec3(1.0 - 2.0 * c.r, 0.25, 1.0 - 2.0 * c.g) * 0.7);
    open = 0.45 + 0.55 * c.b;
  } else {
    float bark = texture(uNoise, vec2(vUv.y * 0.8, vUv.x * 2.0) + vTone).a;
    albedo = mix(vec3(0.05, 0.04, 0.03), vec3(0.19, 0.165, 0.13), bark);
    leafy = 0.0;
  }
  if (!gl_FrontFacing && part == ${PART.frond}) n = -n;
  albedo *= 1.0 - 0.2 * uWeather.y;
  vec3 v = normalize(cameraPosition - vWorld);
  float ndl = dot(n, uSun);
  float sun = mix(max(ndl, 0.0), clamp((ndl + 0.35) / 1.35, 0.0, 1.0), leafy) * vShade;
  vec3 ambient = mix(vec3(0.035, 0.045, 0.03) * uWaterLight, uAmbient, n.y * 0.5 + 0.5) * vShade * open;
  vec3 lit = albedo * (uSunColor * sun * 0.8 + ambient);
  lit += albedo * vec3(1.25, 1.1, 0.5) * uSunColor * leafy * pow(max(dot(-v, uSun), 0.0), 2.0) * 0.45 * vShade; // hojas a contraluz
  lit += uSunColor * leafy * pow(max(dot(n, normalize(v + uSun)), 0.0), 24.0) * 0.03;
  gl_FragColor = vec4(lit, 1.0);
}`;

/** Une piezas con sus atributos. */
function builder() {
  const data = { position: [], normal: [], uv: [], aPart: [], aTone: [] };
  const index = [];
  return {
    add(geometry, part, { sway = 0, tone = 0.5, round = null } = {}) {
      const { position, normal, uv } = geometry.attributes;
      const base = data.position.length / 3;
      for (let i = 0; i < position.count; i++) {
        const p = [position.getX(i), position.getY(i), position.getZ(i)];
        data.position.push(...p);
        // Normal esférica: la copa entera se ilumina como un volumen, no carta por carta.
        const n = round ? new THREE.Vector3(...p).sub(round).normalize() : new THREE.Vector3(normal.getX(i), normal.getY(i), normal.getZ(i));
        data.normal.push(n.x, n.y, n.z);
        data.uv.push(uv.getX(i), uv.getY(i));
        data.aPart.push(part, typeof sway === 'function' ? sway(...p) : sway);
        data.aTone.push(tone);
      }
      const count = geometry.index.count;
      for (let i = 0; i < count; i++) index.push(geometry.index.getX(i) + base);
      geometry.dispose();
    },
    build() {
      const g = new THREE.BufferGeometry();
      const sizes = { position: 3, normal: 3, uv: 2, aPart: 2, aTone: 1 };
      for (const [name, values] of Object.entries(data)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name]));
      g.setIndex(index);
      return g;
    },
  };
}
function limb(points, radii, sides = 6) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return surface(points.length * 2, sides, (u, v) => {
    const c = path.getPoint(u);
    const r = radii[0] + (radii[1] - radii[0]) * u;
    const a = v * Math.PI * 2;
    return [c.x + Math.cos(a) * r, c.y, c.z - Math.sin(a) * r];
  });
}
/** Copa: masas ovaladas; cerca, cubiertas de ramilletes. */
function crown(b, masses, cards, size, seed) {
  masses.forEach(([x, y, z, rx, ry], m) => {
    const center = new THREE.Vector3(x, y - ry * 0.5, z);
    const shaped = new THREE.SphereGeometry(1, cards ? 8 : 12, cards ? 6 : 9);
    const p = shaped.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const lump = (cards ? 0.8 : 1) * (1 + 0.16 * Math.sin(px * 5 + m * 2 + seed) * Math.sin(pz * 6 + seed) + 0.08 * Math.sin(py * 9 + px * 4));
      p.setXYZ(i, x + px * rx * lump, y + py * ry * lump, z + pz * rx * lump);
    }
    b.add(shaped, PART.blob, { sway: 0.6, tone: cards ? 0.15 : 0.5, round: center });
    for (let i = 0; i < cards; i++) {
      const k = seed * 31 + m * 97 + i;
      const up = 1 - 1.55 * ((i + 0.5) / cards);
      const a = i * 2.39996 + hash(k);
      const r = Math.sqrt(Math.max(0, 1 - up * up));
      const out = 0.88 + 0.22 * hash(k + 5);
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateX(-Math.PI / 2 + (hash(k + 1) - 0.5) * 1.5).rotateZ((hash(k + 2) - 0.5) * 1.5).rotateY(hash(k + 3) * 6.3);
      card.translate(x + Math.cos(a) * r * rx * out, y + up * ry * out, z + Math.sin(a) * r * rx * out);
      b.add(card, PART.leaf, { sway: 1, tone: hash(k + 4), round: center });
    }
  });
}

function broadTree(near) {
  const b = builder();
  const masses = [[0, 1.35, 0, 0.75, 0.42], [0.55, 1.15, 0.2, 0.55, 0.34], [-0.5, 1.2, 0.3, 0.55, 0.32], [0.05, 1.1, -0.55, 0.55, 0.34]];
  if (near) {
    b.add(limb([[0, -0.2, 0], [0.03, 0.4, 0.02], [0, 0.85, 0], [0.03, 1.3, 0]], [0.085, 0.045]), PART.bark);
    for (const [x, y, z] of masses.slice(1)) b.add(limb([[0.01, 0.6, 0], [x * 0.5, 0.85, z * 0.5], [x, y, z]], [0.045, 0.018], 5), PART.bark);
  } else b.add(limb([[0, -0.2, 0], [0, 1.2, 0]], [0.08, 0.05], 4), PART.bark);
  crown(b, masses, near ? 38 : 13, near ? 0.42 : 0.66, 1);
  return b.build();
}

function palm(near) {
  const b = builder();
  const top = [0.32, 2.05, 0.1];
  b.add(limb([[0, -0.2, 0], [0.02, 0.4, 0], [0.12, 1.2, 0.03], top], [0.06, 0.032], near ? 7 : 4), PART.bark, { sway: (x, y) => y * 0.2 });
  const count = near ? 15 : 9;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const lift = 1.05 - (i / count) * 1.35;
    const long = 0.85 + 0.2 * hash(i + 3);
    const frond = surface(near ? 8 : 4, 2, (u, v) => {
      const side = (v - 0.5) * 2;
      const out = long * u * Math.cos(lift * 0.6) * (1 - 0.12 * u);
      const y = long * (u * Math.sin(lift) - 0.75 * u * u) - Math.abs(side) * 0.07 * Math.sin(3.14 * u);
      const w = side * 0.17;
      return [top[0] + Math.cos(a) * out - Math.sin(a) * w, top[1] + y, top[2] + Math.sin(a) * out + Math.cos(a) * w];
    });
    b.add(frond, PART.frond, { sway: 1.5, tone: hash(i) });
  }
  if (near) for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    b.add(new THREE.SphereGeometry(0.045, 7, 5).translate(top[0] + Math.cos(a) * 0.075, top[1] - 0.07 - 0.03 * (i % 2), top[2] + Math.sin(a) * 0.075), PART.bark, { sway: 0.4 });
  }
  return b.build();
}

function mangrove(near) {
  const b = builder();
  const roots = near ? 11 : 5;
  for (let i = 0; i < roots; i++) { // raíces zancudas
    const a = i * 2.39996;
    const r = 0.26 + 0.34 * hash(i + 20);
    const y = 0.26 + 0.24 * hash(i + 40);
    b.add(limb([[Math.cos(a) * 0.03, y, Math.sin(a) * 0.03], [Math.cos(a) * r * 0.6, y * 0.85, Math.sin(a) * r * 0.6], [Math.cos(a) * r, -0.35, Math.sin(a) * r]], [0.02, 0.013], near ? 5 : 3), PART.bark);
  }
  b.add(limb([[0, 0.25, 0], [0.05, 0.7, 0.03], [0, 1.05, 0]], [0.045, 0.025], 5), PART.bark);
  crown(b, [[0, 1.0, 0, 0.6, 0.36], [0.4, 0.82, 0.22, 0.48, 0.3], [-0.38, 0.86, 0.15, 0.46, 0.3], [0.02, 0.8, -0.42, 0.46, 0.3]], near ? 34 : 11, near ? 0.32 : 0.52, 7);
  return b.build();
}

/** Matorral que cierra el bosque a ras de suelo. */
function bush(near) {
  const b = builder();
  crown(b, [[0, 0.2, 0, 0.46, 0.3], [0.36, 0.14, 0.2, 0.34, 0.22], [-0.3, 0.16, 0.26, 0.36, 0.24]].slice(0, near ? 3 : 2), near ? 30 : 7, near ? 0.3 : 0.5, 13);
  return b.build();
}

const SPECIES = {
  bush: { build: bush, a: 0x1c3313, b: 0x4a6526 },
  broad: { build: broadTree, a: 0x1d3214, b: 0x4c6526 },
  palm: { build: palm, a: 0x2c431a, b: 0x647232 },
  mangrove: { build: mangrove, a: 0x223c1b, b: 0x587030 },
};

/** Reparte los árboles por la orilla. keep(x, z): sitio libre de casas y muelles. */
export function plantTrees(relief, keep) {
  const list = [];
  const { bounds, cell } = relief;
  const step = cell * 1.25;
  let n = 0;
  for (let z = bounds.z + step; z < bounds.z + bounds.depth; z += step) for (let x0 = bounds.x + step; x0 < bounds.x + bounds.width; x0 += step) {
    n++;
    const x = x0 + (hash(n) - 0.5) * step * 0.9;
    const pz = z + (hash(n + 0.5) - 0.5) * step * 0.9;
    const wall = relief.bluff(x, pz);
    if (relief.groveAt(x, pz)) continue;
    const s = relief.shore(x, pz) + wall * 0.7;
    if (s < -0.9) continue;
    const mud = relief.mud(x, pz);
    const swamp = mud > 0.3;
    if (s > (swamp ? 9 : 5.5)) continue;
    let kind = null;
    if (swamp) kind = s > 2.5 && hash(n + 9) < 0.12 ? 'broad' : 'mangrove';
    else if (s > 0.55 && s < 2 && hash(n + 9) < 0.42 - 0.25 * wall) kind = 'palm';
    else if (s > 1.2 && hash(n + 9) < 0.95 - 0.09 * s) kind = 'broad';
    if (s > 0.9 && mud < 0.3 && s < 4.5) { // matorral entre los troncos
      for (let k = 0; k < 2; k++) {
        const bx = x + (hash(n + 20 + k) - 0.5) * step * 1.4;
        const bz = pz + (hash(n + 22 + k) - 0.5) * step * 1.4;
        if (relief.shore(bx, bz) + wall * 0.7 < 0.8 || relief.roadDistance(bx, bz) < 1.6 || !keep(bx, bz)) continue;
        list.push({ kind: 'bush', x: bx, y: relief.ground(bx, bz) - 0.04, z: bz, size: 0.7 + 0.7 * hash(n + 24 + k), turn: hash(n + 26 + k) * 6.3, lean: 0 });
      }
    }
    if (!kind || relief.roadDistance(x, pz) < 1.5 || !keep(x, pz)) continue;
    const size = { mangrove: 0.75, palm: 0.95, broad: 1 }[kind] * (0.75 + 0.55 * hash(n + 3));
    const sunk = swamp ? 0.5 * smooth(2.3, 3.7, s) : 0; // tierra adentro solo asoma la copa
    list.push({ kind, x, y: Math.max(relief.ground(x, pz), -0.2) - 0.03 - sunk, z: pz, size, turn: hash(n + 4) * 6.3, lean: (hash(n + 5) - 0.5) * 0.16 });
  }
  // Islotes: copas superpuestas por toda la cúpula, que cuelgan sobre el agua en el borde.
  relief.groves.forEach((g, k) => {
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39996;
      const r = g.r * Math.sqrt((i + 0.5) / 260);
      const x = g.center[0] + Math.cos(a) * r;
      const z = g.center[1] + Math.sin(a) * r;
      const s = relief.shore(x, z);
      if (s < -0.12 || Math.hypot(x - g.clearing[0], z - g.clearing[1]) < 0.6) continue;
      const m = i + k * 500;
      const rim = s < 0.75;
      const kind = rim ? (hash(m + 0.3) < 0.88 ? 'bush' : 'mangrove') : s > 1.1 && hash(m + 0.3) < 0.62 ? 'broad' : 'bush';
      const size = rim ? 1 + 0.5 * hash(m + 0.7) : kind === 'broad' ? 0.7 + 0.8 * hash(m + 0.7) ** 2 : 1.2 + 0.5 * hash(m + 0.7);
      const sunk = kind === 'broad' ? 0.72 * size : kind === 'bush' ? 0.02 : 0.25;
      list.push({ kind, landmark: true, x, y: Math.max(relief.ground(x, z), 0) - sunk, z, size, turn: hash(m + 0.9) * 6.3, lean: (hash(m + 0.5) - 0.5) * 0.3 });
    }
  });
  return list;
}

export function createFoliage(trees, shared, canopy) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const kinds = Object.entries(SPECIES).map(([kind, { build, a, b }]) => {
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, side: THREE.DoubleSide,
      uniforms: { ...shared, uCanopy: { value: canopy }, uPass: passMode, uLeafA: { value: new THREE.Color(a) }, uLeafB: { value: new THREE.Color(b) } },
    });
    const mine = trees.filter((t) => t.kind === kind);
    for (const t of mine) {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.lean, t.turn, t.lean * 0.7);
      dummy.scale.setScalar(t.size);
      dummy.updateMatrix();
      t.matrix = dummy.matrix.clone();
    }
    const lists = { near: [], far: [] }; // los que tocan por distancia; se dibujan solo los que entran en la vista
    const mesh = (near, count) => {
      const m = new THREE.InstancedMesh(reorderGeometry(build(near)), material, Math.max(1, count));
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(m);
      return m;
    };
    const near = mesh(true, Math.min(400, mine.length));
    const far = mesh(false, Math.min(MAX, mine.length));
    far.layers.enable(REFLECTED);
    near.layers.enable(REFLECTED);
    return { mine, near, far, lists };
  });
  let last = null;
  let stale = true;
  const eye = { x: 1e9, z: 0, turn: new THREE.Quaternion(), lens: 0 };
  const sides = [new THREE.Vector3(), new THREE.Vector3()]; // bordes izquierdo y derecho de la vista, hacia dentro

  /** Escribe en la malla los árboles de la lista que asoman en la vista o en su reflejo en el agua. */
  function fill(mesh, list, { x: ex, y: ey, z: ez }) {
    let n = 0;
    for (const t of list) {
      const [dx, dy, dz] = [t.x - ex, t.y - ey, t.z - ez];
      const [mx, my] = [dx, t.y + ey]; // visto desde la cámara reflejada, con la vertical al revés
      const room = 2.6 * t.size + 0.6 + 0.09 * Math.hypot(dx, dz); // copa, más lo que la vista puede girar antes del próximo reparto
      let direct = true;
      let mirrored = true;
      for (const s of sides) {
        if (dx * s.x + dy * s.y + dz * s.z < -room) direct = false;
        if (mx * s.x - my * s.y + dz * s.z < -room) mirrored = false;
      }
      if (direct || mirrored) t.matrix.toArray(mesh.instanceMatrix.array, 16 * n++);
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, n * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    group,
    /** Reparte entre cerca y lejos según dónde está el barco. visible(árbol): expansión desbloqueada. */
    update(x, z, [near, far], visible, force = false) {
      if (!force && last && Math.hypot(x - last.x, z - last.z) < 1.5) return;
      last = { x, z };
      stale = true;
      for (const kind of kinds) {
        const { near: close, far: away } = kind.lists;
        close.length = away.length = 0;
        for (const t of kind.mine) { // un islote se dibuja aunque esté lejos: pelado no se reconoce
          const d = Math.hypot(t.x - x, t.z - z);
          if (d > (t.landmark ? 190 : t.kind === 'bush' ? far * 0.65 : far) || !visible(t)) continue;
          if (d < near && close.length < kind.near.instanceMatrix.count) close.push(t);
          else if (away.length < kind.far.instanceMatrix.count) away.push(t);
        }
      }
    },
    /** Una vez por fotograma, con la cámara colocada. Solo vuelve a repartir si se ha movido lo bastante. */
    aim(camera) {
      const { position, quaternion } = camera;
      const lens = camera.fov * camera.aspect;
      if (!stale && Math.hypot(position.x - eye.x, position.z - eye.z) < 0.5 && eye.turn.angleTo(quaternion) < 0.06 && Math.abs(lens - eye.lens) < 1) return;
      stale = false;
      Object.assign(eye, { x: position.x, z: position.z, lens });
      eye.turn.copy(quaternion);
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      sides[0].set(Math.cos(half), 0, -Math.sin(half)).applyQuaternion(quaternion);
      sides[1].set(-Math.cos(half), 0, -Math.sin(half)).applyQuaternion(quaternion);
      for (const { near, far, lists } of kinds) {
        fill(near, lists.near, position);
        fill(far, lists.far, position);
      }
    },
  };
}
