// Selva de los cerros: miles de árboles de verdad en la silueta, cada uno una lámina que mira a la cámara
// con su volumen (normales) dibujado en una textura. De cerca, en la orilla, están los de foliage.js.
import * as THREE from '../three.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { MIST_GLSL } from './mist.js';
import { REFLECTED } from './terrain.js';
import { clamp, hash, noise, smooth } from './noise.js';

const CELL = 192;      // píxeles por árbol en la textura
const COLUMNS = 4;
const ROWS = 2;
const SPACING = 0.74;  // unidades entre árboles
const FROM = 1.7;      // de la orilla hacia dentro; más afuera, los árboles con hojas de foliage.js
// [distancia, parte de los árboles, tamaño]: lejos, menos y más grandes.
const LEVELS = [[38, 1, 1], [80, 0.55, 1.2], [170, 0.22, 1.7]];

// Siluetas de la selva húmeda. Copa: [x, y, ancho, alto, ramilletes, tamaño del ramillete]; trunk: base visible.
const KINDS = [
  { crowns: [[0.5, 0.48, 0.34, 0.4, 190, 0.062]] },                                                       // redondo
  { crowns: [[0.5, 0.62, 0.42, 0.28, 150, 0.06], [0.36, 0.4, 0.26, 0.26, 70, 0.058], [0.67, 0.4, 0.24, 0.26, 66, 0.058]] }, // ancho
  { crowns: [[0.5, 0.54, 0.26, 0.44, 170, 0.058]] },                                                      // alto
  { crowns: [[0.34, 0.44, 0.24, 0.34, 100, 0.056], [0.64, 0.6, 0.27, 0.33, 120, 0.058], [0.52, 0.26, 0.32, 0.24, 80, 0.056]] }, // irregular
  { trunk: 0.62, crowns: [[0.5, 0.79, 0.32, 0.17, 95, 0.05], [0.4, 0.67, 0.19, 0.1, 28, 0.045]] },         // emergente, tronco claro
  { trunk: 0.5, crowns: [[0.45, 0.71, 0.26, 0.23, 80, 0.05], [0.67, 0.55, 0.17, 0.14, 34, 0.045]] },       // emergente ralo
  { crowns: [[0.5, 0.36, 0.43, 0.33, 190, 0.058]] },                                                      // bajo y tupido
  { crowns: [[0.4, 0.52, 0.29, 0.42, 130, 0.06], [0.69, 0.36, 0.22, 0.3, 70, 0.056]] },                    // doble
];

/** Pendiente (RG), luz propia (B; casi 0 = tronco) y recorte (A) de cada silueta. */
function createTreeTexture() {
  const W = CELL * COLUMNS;
  const H = CELL * ROWS;
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set([128, 128, 110, 0], i * 4);
  KINDS.forEach(({ crowns, trunk }, k) => {
    const ox = (k % COLUMNS) * CELL;
    const oy = Math.floor(k / COLUMNS) * CELL;
    const depth = new Float32Array(CELL * CELL).fill(-9);
    const put = (x, y, nx, ny, light) => {
      const o = ((oy + y) * W + ox + x) * 4;
      data[o] = 127.5 + 127 * clamp(nx, -1, 1);
      data[o + 1] = 127.5 + 127 * clamp(ny, -1, 1);
      data[o + 2] = 255 * light;
      data[o + 3] = 255;
    };
    const stick = (ax, ay, bx, by, r0, r1) => {
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const r = (r0 + (r1 - r0) * t) * CELL;
        const cx = (ax + (bx - ax) * t) * CELL;
        const y = Math.round((ay + (by - ay) * t) * CELL);
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) if (x > 1 && x < CELL - 2 && y >= 0 && y < CELL) put(x, y, (x - cx) / r * 0.9, 0.1, 0.02);
      }
    };
    if (trunk) {
      stick(0.5, 0, 0.49, trunk, 0.022, 0.013);
      for (const [cx, cy, rx] of crowns) for (const s of [-1, 0.2, 1]) stick(0.49, trunk * 0.82, cx + s * rx * 0.6, cy, 0.011, 0.005);
    }
    let n = k * 200;
    for (const [cx, cy, rx, ry, count, size] of crowns) for (let i = 0; i < count; i++) {
      // Ramilletes repartidos por la cara visible de un elipsoide.
      const a = i * 2.39996;
      const out = Math.sqrt((i + 0.5) / count);
      const front = Math.sqrt(1 - out * out);
      const bx = (cx + Math.cos(a) * out * (rx - size * 0.6) + (hash(n) - 0.5) * 0.03) * CELL;
      const by = (cy + Math.sin(a) * out * (ry - size * 0.5) + (hash(n + 0.3) - 0.5) * 0.03) * CELL;
      const r = size * (0.75 + 0.6 * hash(n + 0.6)) * CELL;
      const z0 = front * rx * CELL + (hash(n + 0.8) - 0.5) * 26;
      n++;
      for (let y = Math.max(1, Math.floor(by - r)); y <= Math.min(CELL - 2, by + r); y++) for (let x = Math.max(2, Math.floor(bx - r)); x <= Math.min(CELL - 3, bx + r); x++) {
        const dx = (x - bx) / r;
        const dy = (y - by) / (r * 0.8);
        const leaf = noise(x * 0.42 + k * 50, y * 0.42);
        const fine = noise(x * 0.9 + k * 70, y * 0.9 + 9);
        const d = Math.hypot(dx, dy) + (leaf - 0.5) * 0.9 + (fine - 0.5) * 0.75;
        if (d >= 1) continue;
        const bulge = Math.sqrt(1 - Math.max(0, d) ** 2);
        const z = z0 + bulge * r * 0.8;
        if (z <= depth[y * CELL + x]) continue;
        depth[y * CELL + x] = z;
        // La luz entra por arriba de cada ramillete; entre ellos y al pie queda sombra.
        const gx = (x / CELL - cx) / rx;
        const gy = (y / CELL - cy) / ry;
        const light = (0.12 + 0.88 * bulge) * (0.62 + 0.38 * smooth(-0.9, 0.7, gy + dy * 0.35)) * (0.6 + 0.8 * fine) * (0.8 + 0.4 * hash(n + 0.1));
        put(x, y, gx * 0.55 + dx * 0.5 + (leaf - 0.5) * 0.7, gy * 0.5 + dy * 0.55 + (fine - 0.5) * 0.7 + 0.12, clamp(light, 0.16, 1));
      }
    }
  });
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
attribute vec4 aTree; // x, y, z, alto
attribute vec3 aLook; // silueta, tono, espejo (-1 o 1)
uniform float uGrow;
varying vec3 vWorld;
varying vec2 vUv;
varying vec2 vTone;
varying vec3 vRight;
void main() {
  vec3 root = aTree.xyz;
  vec3 away = cameraPosition - root;
  vec3 right = normalize(vec3(away.z, 0.0, -away.x) + 1e-5);
  float size = aTree.w * uGrow;
  vWorld = root + right * position.x * size * 1.05 + vec3(0.0, position.y * size, 0.0);
  vRight = right;
  vec2 q = vec2(position.x * aLook.z + 0.5, position.y);
  float row = floor(aLook.x / ${COLUMNS}.0 + 0.01);
  vUv = (vec2(aLook.x - row * ${COLUMNS}.0, row) + q) / vec2(${COLUMNS}.0, ${ROWS}.0);
  vTone = vec2(aLook.y, aLook.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
varying vec2 vTone;
varying vec3 vRight;
uniform sampler2D uTrees;
${COMMON_GLSL}
${MIST_GLSL}
void main() {
  vec4 t = texture(uTrees, vUv);
  // De cerca, hojas sueltas: rompen el borde y el volumen de los ramilletes.
  float close = ramp(34.0, 9.0, distance(cameraPosition, vWorld));
  vec2 tile = vUv * vec2(${COLUMNS}.0, ${ROWS}.0);
  float leaves = texture(uNoise, tile * 2.3 + vTone.x * 5.0).a * 0.5 + texture(uNoise, tile * 5.1 + vTone.x * 9.0).b * 0.5;
  if (t.a < 0.42 + (leaves - 0.35) * 0.9 * close) discard;
  t.b *= 1.0 + (leaves - 0.5) * 1.5 * close * step(0.12, t.b);
  vec2 s = t.rg * 2.0 - 1.0;
  s.x *= vTone.y;
  vec3 front = vec3(-vRight.z, 0.0, vRight.x);
  if (dot(front, cameraPosition - vWorld) < 0.0) front = -front;
  vec3 n = normalize(vRight * s.x + vec3(0.0, s.y + 0.25, 0.0) + front * sqrt(max(0.05, 1.0 - dot(s, s))));
  float tone = vTone.x;
  vec4 broad = texture(uNoise, vWorld.xz * 0.017 + 0.2);
  // Verdes profundos; de vez en cuando una copa amarillenta, y alguna rojiza.
  vec3 leaf = mix(vec3(0.016, 0.040, 0.013), vec3(0.047, 0.088, 0.022), fract(tone * 7.3) * 0.65 + 0.35 * broad.r);
  leaf = mix(leaf, vec3(0.095, 0.120, 0.030), ramp(0.8, 0.95, tone) * 0.8);
  leaf = mix(leaf, vec3(0.105, 0.066, 0.034), ramp(0.975, 0.98, tone) * 0.55);
  float bark = ramp(0.12, 0.05, t.b);
  vec3 albedo = mix(leaf * (0.25 + 1.05 * t.b), vec3(0.23, 0.21, 0.17), bark);
  albedo *= 1.0 - 0.2 * uWeather.y;
  float ndl = dot(n, uSun);
  float sun = clamp((ndl + 0.2) / 1.2, 0.0, 1.0);
  float open = mix(0.3 + 0.8 * t.b, 0.8, bark);
  vec3 ambient = mix(vec3(0.03, 0.04, 0.026) * uWaterLight, uAmbient, n.y * 0.5 + 0.5);
  vec3 lit = albedo * (uSunColor * sun * open * 0.85 + ambient * open);
  vec3 v = normalize(cameraPosition - vWorld);
  lit += albedo * uSunColor * pow(max(dot(-v, uSun), 0.0), 3.0) * t.b * 0.5;
  gl_FragColor = vec4(hillMist(lit, vWorld), 1.0);
}`;

/** keep(x, z): sitio libre de casas. */
export function createForest(relief, shared, tiles, keep) {
  const group = new THREE.Group();
  const uniforms = { ...shared, uTrees: { value: createTreeTexture() }, uGrow: { value: 1 } };
  const materials = LEVELS.map(([, , grow]) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { ...uniforms, uGrow: { value: grow } } }));
  const quad = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]);

  function plant({ x0, z0, size }) {
    const list = [];
    const side = Math.round(size / SPACING);
    const step = size / side;
    // En lo empinado cabe más ladera por casilla: hasta tres árboles, para que no queden calvas.
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) for (let more = 0; more < 3; more++) {
      const n = Math.round(x0 * 3.1) * 131 + Math.round(z0 * 2.7) * 17 + j * side + i + more * 7919.37;
      if (more) {
        const cx = x0 + (i + 0.5) * step;
        const cz = z0 + (j + 0.5) * step;
        const slope = Math.hypot(relief.ground(cx + 0.6, cz) - relief.ground(cx - 0.6, cz), relief.ground(cx, cz + 0.6) - relief.ground(cx, cz - 0.6)) / 1.2;
        if (slope < 0.45 + 0.55 * more) break;
      }
      const x = x0 + (i + 0.5 + (hash(n) - 0.5) * 0.95) * step;
      const z = z0 + (j + 0.5 + (hash(n + 0.21) - 0.5) * 0.95) * step;
      if (relief.shore(x, z) + relief.bluff(x, z) * 1.2 < FROM || relief.groveAt(x, z)) continue;
      const mud = relief.mud(x, z);
      if (mud > 0.3 && relief.shore(x, z) < 7.5) continue;
      if (relief.roadDistance(x, z) < 1.9 || !keep(x, z)) continue;
      const pick = hash(n + 0.47);
      const flat = mud > 0.3;
      const kind = flat ? (pick < 0.5 ? 6 : 0) : pick < 0.2 ? 0 : pick < 0.38 ? 1 : pick < 0.5 ? 2 : pick < 0.66 ? 3 : pick < 0.71 ? 4 : pick < 0.75 ? 5 : pick < 0.88 ? 6 : 7;
      const tall = [1.35, 1.5, 1.7, 1.55, 2.3, 2.1, 1.1, 1.55][kind] * (0.75 + 0.5 * hash(n + 0.66)) * (flat ? 0.7 : 1);
      list.push([x, relief.ground(x, z) - 0.16 * tall, z, tall, kind, hash(n + 0.83), hash(n + 0.91) < 0.5 ? -1 : 1, hash(n + 0.12)]);
    }
    return list.sort((a, b) => a[7] - b[7]); // al azar: con menos árboles siguen repartidos
  }

  function build(tile) {
    const list = plant(tile);
    if (!list.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.slice(0, 4))), 4));
    g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.slice(4, 7))), 3));
    const low = Math.min(...list.map((t) => t[1]));
    const high = Math.max(...list.map((t) => t[1] + t[3] * 1.75));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tile.x, (low + high) / 2, tile.z), Math.hypot(tile.size * 0.71 + 2, (high - low) / 2));
    const mesh = new THREE.Mesh(g, materials[0]);
    mesh.layers.enable(REFLECTED);
    mesh.userData.total = list.length;
    group.add(mesh);
    return mesh;
  }

  const plots = tiles.map((t) => ({ x0: t.x0, z0: t.z0, x: t.x, z: t.z, size: (t.x - t.x0) * 2, mesh: undefined }));
  return {
    group,
    /** Cuántos árboles tiene cada parcela según la distancia. Planta una parcela por llamada, para no dar tirones. */
    update(x, z, reach, all = false) {
      let built = false;
      for (const p of plots) {
        const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.size / 2), Math.max(0, Math.abs(z - p.z) - p.size / 2));
        const level = LEVELS.findIndex(([far]) => d < far * reach);
        if (level < 0) {
          if (p.mesh) p.mesh.visible = false;
          continue;
        }
        if (p.mesh === undefined) {
          if (built && !all) continue;
          p.mesh = build(p);
          built = true;
        }
        if (!p.mesh) continue;
        p.mesh.visible = true;
        p.mesh.material = materials[level];
        p.mesh.geometry.instanceCount = Math.ceil(p.mesh.userData.total * LEVELS[level][1]);
      }
    },
  };
}
