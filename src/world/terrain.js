// Terreno por losas con tres niveles de detalle. La losa fina se crea cuando el barco se acerca.
import * as THREE from '../three.js';
import { passMode } from '../visual/solidMaterial.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { MIST_GLSL } from './mist.js';
import { SEA_FLOOR } from './relief.js';
import { clamp, smooth } from './noise.js';

export const REFLECTED = 2;  // capa: se refleja en el agua, pero no se ve a través de ella
const CELLS = 24;            // celdas del mapa por losa
const LEVELS = [[48, 0], [24, 1], [8, 2]]; // [divisiones, nivel]
const SKIRT = 0.8;

const vertexShader = /* glsl */ `
attribute vec4 aLand; // orilla, manglar, claro, cerro sobre la orilla
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec4 vLand;
void main() {
  vWorld = position;
  vNormalW = normal;
  vLand = aLand;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec4 vLand;
uniform sampler2D uCanopy;
uniform int uPass;
${COMMON_GLSL}
${MIST_GLSL}
void main() {
  if (uPass == 1 && vWorld.y < -0.02) discard;
  vec3 n = normalize(vNormalW);
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition - vWorld);
  vec4 broad = texture(uNoise, p * 0.021 + 0.2);
  vec4 mid = texture(uNoise, p * 0.23);
  vec4 fine = texture(uNoise, p * 1.3);
  float bluff = min(vLand.w, 1.0);
  float grove = ramp(1.1, 1.5, vLand.w);
  float shore = vLand.x + (mid.r - 0.5) * 0.7 + (broad.g - 0.5) * 0.7 + bluff * 0.75 + grove * 0.3;

  // Selva: copas a dos tamaños, con huecos oscuros entre ellas.
  // En las laderas la textura se proyecta de lado: desde arriba saldría estirada.
  vec3 side = pow(abs(n), vec3(3.0));
  side /= side.x + side.y + side.z;
  vec4 a = texture(uCanopy, p / 12.0) * side.y + texture(uCanopy, vWorld.xy / 12.0) * side.z + texture(uCanopy, vWorld.zy / 12.0) * side.x;
  vec4 crown = a;
  vec3 leaf = mix(vec3(0.014, 0.035, 0.011), vec3(0.045, 0.082, 0.021), crown.a * 0.7 + 0.3 * broad.r);
  leaf = mix(leaf, vec3(0.085, 0.1, 0.03), ramp(0.8, 0.98, a.a) * 0.5);
  leaf *= 0.28 + 0.95 * crown.b;
  leaf *= 0.86 + 0.28 * fine.b;
  vec3 jungleN = normalize(n + vec3(1.0 - 2.0 * crown.r, 0.0, 1.0 - 2.0 * crown.g) * 0.95);

  // Suelo: arena oscura en la playa, barro en el manglar, hierba en los claros, roca en lo empinado.
  vec3 sand = vec3(0.3, 0.235, 0.15) * (0.75 + 0.35 * mid.g + 0.22 * fine.b);
  vec3 mudColor = vec3(0.062, 0.05, 0.034) * (0.7 + 0.6 * mid.r);
  vec3 grass = mix(vec3(0.075, 0.115, 0.028), vec3(0.13, 0.125, 0.05), mid.b * 0.6 + broad.r * 0.3) * (0.75 + 0.5 * fine.b);
  vec3 rock = vec3(0.12, 0.105, 0.085) * (0.5 + 0.9 * fine.b);
  float swamp = ramp(0.15, 0.5, vLand.y);
  sand = mix(sand, rock * 1.15, bluff * ramp(0.25, 0.6, mid.b + fine.r * 0.3));
  vec3 soil = mix(mix(sand, mudColor, swamp), grass, ramp(0.8, 1.6, shore) * (1.0 - swamp));
  float wild = ramp(1.15 + 1.15 * swamp, 2.0 + 1.3 * swamp, shore) * (1.0 - ramp(0.35, 0.65, vLand.z + (mid.b - 0.5) * 0.3));
  float steep = ramp(0.86, 0.72, n.y) * ramp(2.6, 1.0, shore) * (1.0 - grove);
  soil = mix(soil, rock, steep);
  soil *= 1.0 - 0.6 * grove * ramp(0.35, 0.75, shore); // sombra bajo las copas del islote
  float wet = ramp(0.1, 0.02, vWorld.y);
  soil *= 1.0 - 0.45 * wet;

  wild = max(wild, swamp * ramp(0.3, 0.8, shore) * ramp(35.0, 60.0, dist)); // de lejos, el manglar es verde aunque no quepan sus árboles
  vec3 albedo = mix(soil, leaf, wild);
  vec3 soilN = normalize(n + vec3(fine.r - 0.5, 0.0, fine.g - 0.5) * 0.35 * ramp(24.0, 6.0, dist));
  vec3 nn = normalize(mix(soilN, jungleN, wild));
  albedo *= 1.0 - 0.22 * uWeather.y;

  float ndl = dot(nn, uSun);
  float sun = mix(max(ndl, 0.0), clamp((ndl + 0.25) / 1.25, 0.0, 1.0), wild);
  float occluded = mix(1.0, 0.35 + 0.65 * crown.b, wild);
  vec3 ambient = mix(vec3(0.035, 0.045, 0.03) * uWaterLight, uAmbient, nn.y * 0.5 + 0.5);
  vec3 lit = albedo * (uSunColor * sun * 0.8 + ambient * occluded);
  // Hojas a contraluz.
  vec3 v = normalize(cameraPosition - vWorld);
  lit += albedo * uSunColor * wild * pow(max(dot(-v, uSun), 0.0), 3.0) * crown.b * 0.5;
  lit += skyColor(reflect(-v, vec3(0.0, 1.0, 0.0))) * wet * (1.0 - wild) * 0.1;
  gl_FragColor = vec4(hillMist(lit, vWorld), 1.0);
}`;

export function createTerrain(relief, shared, canopy) {
  const { bounds, cell, columns, rows } = relief;
  const size = cell * CELLS;
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, uCanopy: { value: canopy }, uPass: passMode } });
  const group = new THREE.Group();
  const tiles = [];

  function geometry(x0, z0, n) {
    const step = size / n;
    const side = n + 3; // una fila de más por lado para las normales
    const h = new Float32Array(side * side);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) h[j * side + i] = relief.ground(x0 + (i - 1) * step, z0 + (j - 1) * step);
    const position = [];
    const normal = [];
    const land = [];
    const index = [];
    const vertex = (i, j, drop) => {
      const c = Math.min(n, Math.max(0, i));
      const r = Math.min(n, Math.max(0, j));
      const o = (r + 1) * side + c + 1;
      const x = x0 + c * step;
      const z = z0 + r * step;
      position.push(x, h[o] - drop, z);
      const nx = (h[o - 1] - h[o + 1]) / (2 * step);
      const nz = (h[o - side] - h[o + side]) / (2 * step);
      const l = Math.hypot(nx, 1, nz);
      normal.push(nx / l, 1 / l, nz / l);
      land.push(relief.shore(x, z), relief.mud(x, z), smooth(3.4, 1.6, relief.roadDistance(x, z)), relief.bluff(x, z));
    };
    // El borde baja en faldón para tapar la junta con losas de otro nivel.
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) vertex(i, j, i < 0 || j < 0 || i > n || j > n ? SKIRT : 0);
    const row = n + 3;
    for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) {
      const a = j * row + i;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('aLand', new THREE.Float32BufferAttribute(land, 4));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  }

  for (let r = 0; r * CELLS < rows - 1; r++) for (let c = 0; c * CELLS < columns - 1; c++) {
    const x0 = bounds.x + c * size;
    const z0 = bounds.z + r * size;
    let top = -Infinity;
    for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) top = Math.max(top, relief.shore(x0 + (i / 12) * size, z0 + (j / 12) * size));
    if (top < -1.2) continue; // solo agua
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.layers.enable(REFLECTED);
    group.add(mesh);
    tiles.push({ mesh, x0, z0, x: x0 + size / 2, z: z0 + size / 2, levels: [], level: -1 });
  }

  function show(tile, level) {
    if (tile.level === level) return;
    tile.levels[level] ??= geometry(tile.x0, tile.z0, LEVELS[level][0]);
    tile.mesh.geometry = tile.levels[level];
    tile.level = level;
  }

  return {
    group, material, tiles,
    /** reach: distancias de cambio [fina, media]. Crea como mucho una losa por llamada, para no dar tirones. */
    update(x, z, reach, all = false) {
      let built = false;
      for (const tile of tiles) {
        const d = Math.hypot(Math.max(0, Math.abs(x - tile.x) - size / 2), Math.max(0, Math.abs(z - tile.z) - size / 2));
        const want = d < reach[0] ? 0 : d < reach[1] ? 1 : 2;
        if (want === tile.level) continue;
        if (!tile.levels[want] && tile.level >= 0 && built && !all) continue;
        if (!tile.levels[want]) built = true;
        show(tile, want);
      }
    },
  };
}

/** Mapa de la bahía para el shader del agua: fondo, altura del terreno, barro y distancia a la orilla. */
export function createBayTexture(relief) {
  const { bounds, columns: W, rows: H, cell } = relief;
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = bounds.x + i * cell;
    const z = bounds.z + j * cell;
    const g = relief.ground(x, z);
    const o = (j * W + i) * 4;
    data[o] = 255 * clamp(-g / SEA_FLOOR, 0, 1);
    data[o + 1] = 255 * clamp(g / 32, 0, 1);
    data[o + 2] = 255 * relief.mud(x, z);
    data[o + 3] = 255 * clamp(relief.shore(x, z) / 12 + 0.5, 0, 1);
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  // uv = (p - origen) * escala, con medio téxel para caer en los centros.
  const rect = new THREE.Vector4(bounds.x - cell / 2, bounds.z - cell / 2, 1 / (W * cell), 1 / (H * cell));
  return { texture, rect };
}
