// Árboles de la orilla: almendros, palmeras de coco, mangle y matorral. Una malla cercana y otra lejana de cada uno,
// repartidas en la gráfica por instancias; en la isla de los pelícanos, además, una muy de cerca con cada hoja modelada. De lejos, la textura de copas del terreno hace el resto.
import * as THREE from '../three.js';
import { reorder, reorderGeometry } from '../visual/reorder.js';
import { loadModels } from '../talk/index.js';
import { passMode } from '../visual/solidMaterial.js';
import { surface } from '../visual/geometry.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { REFLECTED } from './terrain.js';
import { hash, smooth } from './noise.js';
import { rehearse } from './rehearse.js';

const PART = { bark: 0, leaf: 1, frond: 2, blob: 3, blade: 4 };
const CLOSE = 6.5; // a menos de esto de la cámara, los árboles de la isla llevan cada hoja
const FINE = 1.4;  // y a menos de esto, con toda su curva
const CALL = 70;   // a esta distancia se empiezan a hacer
const MOST = 70;   // y como mucho estos de cada especie
const MAX = 3200;

const vertexShader = /* glsl */ `
attribute vec2 aPart; // tipo, vaivén
attribute float aTone;
#ifdef CLOSE
  attribute vec4 aLeaf; // cielo que ve, edad (amarillea y enrojece), brillo, nervios a lo largo
  varying vec4 vLeaf;
#endif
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
  #ifdef CLOSE
    vLeaf = aLeaf;
  #else
  p *= smoothstep(0.9, 2.0, distance(root, cameraPosition.xz)); // no tapa la vista si queda encima de la cámara
  #endif
  vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
  float gust = sin(uTime * 1.3 + root.x * 0.7 + root.y * 0.4) + 0.5 * sin(uTime * 3.1 + world.x * 3.0 + world.z * 2.0);
  #ifdef CLOSE
    gust = gust * 0.45 + 0.3 * sin(uTime * 4.3 + world.x * 21.0 + world.z * 17.0);
  #endif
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
#ifdef CLOSE
varying vec4 vLeaf;
uniform sampler2D uShade;
uniform mat4 uShadeMatrix;
uniform vec4 uShadeTune;
// La sombra de los pelícanos y de las plantas: la misma de los seres vivos (src/visual/living.js).
float softShadow(vec3 p) {
  vec3 q = (uShadeMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (min(q.x, q.y) < 0.02 || max(q.x, q.y) > 0.98 || q.z > 1.0) return 1.0;
  vec2 t = q.xy * uShadeTune.x - 0.5;
  vec2 f = fract(t);
  ivec2 b = ivec2(floor(t));
  float sum = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    float w = (x < 0 ? 1.0 - f.x : x > 1 ? f.x : 1.0) * (y < 0 ? 1.0 - f.y : y > 1 ? f.y : 1.0);
    sum += w * step(q.z - 0.0022, texelFetch(uShade, b + ivec2(x, y), 0).r);
  }
  return mix(1.0, sum / 9.0, uShadeTune.y);
}
vec3 bump(vec3 n, float height) {
  vec3 dx = dFdx(vWorld);
  vec3 dy = dFdy(vWorld);
  vec3 r1 = cross(dy, n);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(height) * r1 + dFdy(height) * cross(n, dx));
  return normalize(max(abs(det), 1e-9) * n - g);
}
#endif
void main() {
  #ifdef CLOSE
    if (uPass == 3) { gl_FragColor = vec4(1.0); return; }
  #endif
  if (uPass == 1 && vWorld.y < -0.02) discard;
  int part = int(vPart + 0.5);
  vec3 n = normalize(vNormalW);
  vec3 albedo;
  float leafy = 1.0;
  float open = 1.0;
  float gloss = 0.0;
  float veil = 1.0; // cuánta luz deja pasar la hoja
  #ifdef CLOSE
  open = vLeaf.x;
  vec2 speck = vWorld.xz + vWorld.y * vec2(0.7, 1.3);
  if (part == ${PART.blade}) {
    // Una hoja: nervio central, nervios laterales, manchas, bordes secos y cara de abajo más pálida.
    float k = abs(vUv.x - 0.5) * 2.0;
    float fine = ramp(0.32, 0.08, fwidth(vUv.y) * 8.0);
    float rib = ramp(0.11, 0.03, k) * ramp(1.02, 0.7, vUv.y);
    float vein = mix(ramp(0.13, 0.03, abs(fract(vUv.y * 8.0 - k * 1.5) - 0.5)) * ramp(1.0, 0.6, k), ramp(0.3, 0.1, abs(fract(k * 4.0) - 0.5)) * 0.5, vLeaf.w) * fine;
    vec4 blot = texture(uNoise, vUv * vec2(0.16, 0.3) + vTone * 7.0);
    vec4 grain = texture(uNoise, speck * 5.0);
    albedo = mix(uLeafA, uLeafB, clamp(vTone * 0.8 + 0.35 * (blot.r - 0.5) + 0.15 * vUv.y, 0.0, 1.0)) * (0.82 + 0.36 * grain.b);
    vec3 old = mix(vec3(0.42, 0.34, 0.045), vec3(0.36, 0.06, 0.02), ramp(0.6, 1.0, vLeaf.y));
    albedo = mix(albedo, old * (0.7 + 0.6 * blot.b), ramp(0.25, 0.75, vLeaf.y + 0.5 * (blot.r - 0.5) + 0.2 * k * vLeaf.y));
    float dry = ramp(0.66, 0.74, blot.g * 0.7 + 0.22 * k * vUv.y + 0.16 * vLeaf.y);
    albedo = mix(albedo, vec3(0.13, 0.085, 0.035), dry * 0.75);
    albedo = mix(albedo, albedo * 1.35 + vec3(0.012, 0.018, 0.003), 0.75 * rib + 0.32 * vein);
    if (!gl_FrontFacing) { n = -n; albedo = mix(albedo, vec3(dot(albedo, vec3(0.4))) * vec3(0.95, 1.15, 0.62), 0.3); }
    gloss = vLeaf.z * (1.0 - dry) * (gl_FrontFacing ? 1.0 : 0.35);
    veil = 1.0 - 0.45 * vein - 0.5 * rib;
    n = bump(n, (-vein * 0.0009 - rib * 0.0014 + grain.b * 0.0006) * fine);
    open *= 0.62 + 0.38 * ramp(0.0, 0.5, vUv.y);
  } else
  #endif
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
    #ifdef CLOSE
      albedo *= 0.3; // el interior de la copa, en penumbra tras las hojas
      open *= 0.45;
    #endif
  } else {
    float bark = texture(uNoise, vec2(vUv.y * 0.8, vUv.x * 2.0) + vTone).a;
    albedo = mix(vec3(0.05, 0.04, 0.03), vec3(0.19, 0.165, 0.13), bark);
    #ifdef CLOSE
      // Corteza: fibras a lo largo, grietas, lentejuelas claras y líquenes.
      float fibre = texture(uNoise, vec2(vUv.y * 2.0 + vTone, vUv.x * 5.0)).a;
      vec4 patchy = texture(uNoise, speck * 2.6);
      vec4 grit = texture(uNoise, speck * 11.0);
      albedo = mix(vec3(0.055, 0.042, 0.032), vec3(0.24, 0.2, 0.155), fibre * 0.65 + grit.b * 0.35) * (0.7 + 0.5 * patchy.r);
      albedo = mix(albedo, vec3(0.3, 0.31, 0.25) * (0.7 + 0.5 * grit.r), ramp(0.58, 0.66, patchy.b) * 0.65);
      albedo = mix(albedo, vec3(0.07, 0.085, 0.025), ramp(0.5, 0.75, patchy.g + 0.35 * n.y) * 0.5);
      albedo *= 1.0 - 0.45 * ramp(0.14, 0.0, vWorld.y); // húmedo junto al agua
      n = bump(n, fibre * 0.006 + grit.b * 0.0015);
      gloss = 0.25 * ramp(0.14, 0.0, vWorld.y);
    #endif
    leafy = 0.0;
  }
  if (!gl_FrontFacing && part == ${PART.frond}) n = -n;
  albedo *= 1.0 - 0.2 * uWeather.y;
  vec3 v = normalize(cameraPosition - vWorld);
  float ndl = dot(n, uSun);
  float shadow = 1.0;
  #ifdef CLOSE
    shadow = softShadow(vWorld + n * 0.004);
    float through = max(-ndl, 0.0) * leafy * veil * shadow * vLeaf.x;
  #endif
  float sun = mix(max(ndl, 0.0), clamp((ndl + 0.35) / 1.35, 0.0, 1.0), leafy) * vShade * shadow;
  #ifdef CLOSE
    sun = max(ndl, 0.0) * shadow * mix(0.3, 1.0, vLeaf.x);
  #endif
  vec3 ambient = mix(vec3(0.035, 0.045, 0.03) * uWaterLight, uAmbient, n.y * 0.5 + 0.5) * vShade * open;
  vec3 lit = albedo * (uSunColor * sun * 0.8 + ambient);
  lit += albedo * vec3(1.25, 1.1, 0.5) * uSunColor * leafy * pow(max(dot(-v, uSun), 0.0), 2.0) * 0.45 * vShade; // hojas a contraluz
  lit += uSunColor * leafy * pow(max(dot(n, normalize(v + uSun)), 0.0), 24.0) * 0.03;
  #ifdef CLOSE
    lit += albedo * vec3(1.25, 1.6, 0.42) * uSunColor * through * 0.6; // el sol de detrás enciende la hoja
    vec3 h = normalize(v + uSun);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    lit += uSunColor * gloss * shadow * vLeaf.x * (pow(max(dot(n, h), 0.0), 46.0) * 0.2 + pow(max(dot(n, h), 0.0), 9.0) * 0.03);
    lit += skyColor(vec3(0.0, 1.0, 0.0)) * gloss * fres * 0.5 * max(n.y, 0.0) * open;
  #endif
  gl_FragColor = vec4(lit, 1.0);
}`;


const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const m = Math.hypot(...a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };

/** Une piezas con sus atributos. Con `close`, también los de cada hoja. */
export function builder(close = false) {
  const data = { position: [], normal: [], uv: [], aPart: [], aTone: [], aLeaf: [] };
  const index = [];
  const coarse = []; // lo mismo con la mitad de triángulos por hoja, para la segunda fila
  return {
    add(geometry, part, { sway = 0, tone = 0.5, round = null, open = 1 } = {}) {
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
        if (close) data.aLeaf.push(open, 0, 0, 0);
      }
      const count = geometry.index.count;
      for (let i = 0; i < count; i++) {
        index.push(geometry.index.getX(i) + base);
        if (close) coarse.push(geometry.index.getX(i) + base);
      }
      geometry.dispose();
    },
    /**
     * Una hoja modelada, de `base` hacia `dir`, con la cara hacia `face`. droop: cuánto cae la punta; fold: cuánto se
     * pliega por el nervio; belly: dónde es más ancha, 0..1; round: centro de la copa, para que la luz la trate como un volumen.
     */
    leaf(base, dir, face, { long, wide, droop = 0.25, fold = 0.25, belly = 0.5, rows = 4, tone = 0.5, age = 0, gloss = 1, straight = 0, open = 1, sway = 1, round = null, twist = 0 }) {
      const D = unit(dir);
      let S = unit(cross(D, face));
      let N = cross(S, D);
      if (twist) {
        const [c, s] = [Math.cos(twist), Math.sin(twist)];
        [S, N] = [S.map((v, i) => v * c + N[i] * s), N.map((v, i) => v * c - S[i] * s)];
      }
      const from = data.position.length / 3;
      const power = Math.log(0.5) / Math.log(belly);
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const half = (wide / 2) * Math.max(0.05, Math.sin(Math.PI * Math.min(0.985, 0.03 + 0.97 * v) ** power) ** 0.8);
        const sink = -droop * long * v * v;
        const slope = -2 * droop * v;
        for (let i = -1; i <= 1; i++) {
          const up = sink + Math.abs(i) * half * fold;
          const p = [0, 1, 2].map((a) => base[a] + D[a] * long * v * (1 - 0.25 * droop * v) + S[a] * half * i + N[a] * up);
          data.position.push(...p);
          let n = [0, 1, 2].map((a) => N[a] - D[a] * slope - S[a] * i * fold);
          if (round) {
            const r = unit(sub(p, round));
            n = unit(n).map((c, a) => c * 0.75 + r[a] * 0.25);
          }
          data.normal.push(...unit(n));
          data.uv.push((i + 1) / 2, v);
          data.aPart.push(PART.blade, sway * (0.5 + 0.5 * v));
          data.aTone.push(tone);
          data.aLeaf.push(open, age, gloss, straight);
        }
        if (j) for (let i = 0; i < 2; i++) {
          const c = from + (j - 1) * 3 + i;
          index.push(c, c + 1, c + 3, c + 1, c + 4, c + 3);
          if (j % 2 === 0) coarse.push(c - 3, c - 2, c + 3, c - 2, c + 4, c + 3);
        }
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      const sizes = { position: 3, normal: 3, uv: 2, aPart: 2, aTone: 1, aLeaf: 4 };
      for (const [name, values] of Object.entries(data)) if (values.length) g.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name]));
      g.setIndex(index);
      if (close) g.userData.coarse = coarse;
      return g;
    },
  };
}
export function limb(points, radii, sides = 6) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return surface(points.length * 2, sides, (u, v) => {
    const c = path.getPoint(u);
    const r = radii[0] + (radii[1] - radii[0]) * u;
    const a = v * Math.PI * 2;
    return [c.x + Math.cos(a) * r, c.y, c.z - Math.sin(a) * r];
  });
}
/** Ramita con sus hojas en roseta, en la punta. El resto de opciones, la forma de cada hoja. */
export function sprig(b, at, axis, k, { leaves, long, wide, open = 1, round = null, turn = 1.15, old = 0.06, red = false, ...shape }) {
  const A = unit(axis);
  const side = unit(cross(A, Math.abs(A[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const other = cross(A, side);
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.39996 + k;
    const lean = turn * (0.62 + 0.5 * ((i + 0.5) / leaves)); // las de dentro, más cerradas
    const out = side.map((c, j) => c * Math.cos(a) + other[j] * Math.sin(a));
    const dir = out.map((c, j) => c * Math.sin(lean) + A[j] * Math.cos(lean));
    const size = 0.78 + 0.4 * hash(k * 3 + i);
    const age = hash(k * 7 + i * 1.7) < old ? 0.45 + 0.25 * hash(k + i) + (red && hash(k + i * 3) < 0.6 ? 0.4 : 0) : 0.12 * hash(k + i * 2);
    b.leaf(at, dir, A, {
      ...shape, long: long * size, wide: wide * size, age, round, tone: 0.1 + 0.8 * hash(k * 5 + i),
      open: open * (1 - 0.28 * (i / leaves)), twist: (hash(k * 2 + i) - 0.5) * 0.7,
    });
  }
}
/** Copa: masas ovaladas; cerca, cubiertas de ramilletes; muy de cerca (spec), de ramitas con hojas. */
function crown(b, masses, cards, size, seed, spec = null) {
  masses.forEach(([x, y, z, rx, ry], m) => {
    const center = new THREE.Vector3(x, y - ry * 0.5, z);
    const shaped = new THREE.SphereGeometry(1, cards ? 8 : 12, cards ? 6 : 9);
    const p = shaped.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const lump = (spec ? 0.72 : cards ? 0.8 : 1) * (1 + 0.16 * Math.sin(px * 5 + m * 2 + seed) * Math.sin(pz * 6 + seed) + 0.08 * Math.sin(py * 9 + px * 4));
      p.setXYZ(i, x + px * rx * lump, y + py * ry * lump, z + pz * rx * lump);
    }
    b.add(shaped, PART.blob, { sway: 0.6, tone: cards ? 0.15 : 0.5, round: center, open: 0.3 });
    for (let i = 0; i < cards; i++) {
      const k = seed * 31 + m * 97 + i;
      const up = 1 - 1.55 * ((i + 0.5) / cards);
      const a = i * 2.39996 + hash(k);
      const r = Math.sqrt(Math.max(0, 1 - up * up));
      const out = 0.88 + 0.22 * hash(k + 5);
      if (spec) {
        const dir = [Math.cos(a) * r, up + 0.35, Math.sin(a) * r].map((c, j) => c + (hash(k + 11 + j) - 0.5) * 0.9);
        const at = [x + Math.cos(a) * r * rx * out, y + up * ry * out, z + Math.sin(a) * r * rx * out];
        sprig(b, at, dir, k, { ...spec, round: center.toArray(), open: 0.3 + 0.7 * smooth(-0.9, 0.5, up) * (0.65 + 0.35 * smooth(0.9, 1.06, out)) });
        if (i % 3 === 0) b.add(limb([[x + Math.cos(a) * r * rx * 0.55, y + up * ry * 0.55, z + Math.sin(a) * r * rx * 0.55], at], [0.008, 0.004], 4), PART.bark, { sway: 0.8, open: 0.5 });
        continue;
      }
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateX(-Math.PI / 2 + (hash(k + 1) - 0.5) * 1.5).rotateZ((hash(k + 2) - 0.5) * 1.5).rotateY(hash(k + 3) * 6.3);
      card.translate(x + Math.cos(a) * r * rx * out, y + up * ry * out, z + Math.sin(a) * r * rx * out);
      b.add(card, PART.leaf, { sway: 1, tone: hash(k + 4), round: center });
    }
  });
}

// Hojas de cada especie, en medidas del árbol: almendro de playa (enrojecen antes de caer), mangle rojo y matorral.
const LEAVES = {
  broad: { leaves: 8, long: 0.15, wide: 0.075, belly: 0.66, droop: 0.22, fold: 0.16, gloss: 0.8, old: 0.022, red: true },
  mangrove: { leaves: 7, long: 0.1, wide: 0.043, belly: 0.52, droop: 0.12, fold: 0.3, gloss: 1, old: 0.02, turn: 1.0 },
  bush: { leaves: 7, long: 0.082, wide: 0.036, belly: 0.48, droop: 0.3, fold: 0.25, gloss: 0.7, old: 0.008 },
};

// near: false de lejos, true de cerca, 2 con cada hoja.
function broadTree(near) {
  const close = near === 2;
  const b = builder(close);
  const masses = [[0, 1.35, 0, 0.75, 0.42], [0.55, 1.15, 0.2, 0.55, 0.34], [-0.5, 1.2, 0.3, 0.55, 0.32], [0.05, 1.1, -0.55, 0.55, 0.34]];
  if (near) {
    b.add(limb([[0, -0.2, 0], [0.03, 0.4, 0.02], [0, 0.85, 0], [0.03, 1.3, 0]], [0.085, 0.045]), PART.bark);
    for (const [x, y, z] of masses.slice(1)) b.add(limb([[0.01, 0.6, 0], [x * 0.5, 0.85, z * 0.5], [x, y, z]], [0.045, 0.018], 5), PART.bark);
  } else b.add(limb([[0, -0.2, 0], [0, 1.2, 0]], [0.08, 0.05], 4), PART.bark);
  crown(b, masses, close ? 120 : near ? 38 : 13, near ? 0.42 : 0.66, 1, close ? LEAVES.broad : null);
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
  const close = near === 2;
  const b = builder(close);
  const roots = close ? 17 : near ? 11 : 5;
  for (let i = 0; i < roots; i++) { // raíces zancudas
    const a = i * 2.39996;
    const r = 0.26 + 0.34 * hash(i + 20);
    const y = 0.26 + 0.24 * hash(i + 40);
    b.add(limb([[Math.cos(a) * 0.03, y, Math.sin(a) * 0.03], [Math.cos(a) * r * 0.6, y * 0.85, Math.sin(a) * r * 0.6], [Math.cos(a) * r, -0.35, Math.sin(a) * r]], [0.02, 0.013], close ? 9 : near ? 5 : 3), PART.bark);
  }
  if (close) for (let i = 0; i < 16; i++) { // propágulos: las vainas verdes que cuelgan y germinan en el árbol
    const a = i * 2.39996;
    const [x, y, z] = [Math.cos(a) * (0.25 + 0.4 * hash(i + 60)), 0.68 + 0.2 * hash(i + 70), Math.sin(a) * (0.25 + 0.4 * hash(i + 60))];
    b.leaf([x, y, z], [0.1 * (hash(i) - 0.5), -1, 0.1 * (hash(i + 9) - 0.5)], [1, 0, 0], { long: 0.13 + 0.05 * hash(i + 80), wide: 0.012, belly: 0.6, droop: 0.06, fold: 0.5, tone: 0.9, age: 0.25, gloss: 0.6, straight: 1, sway: 0.7 });
  }
  b.add(limb([[0, 0.25, 0], [0.05, 0.7, 0.03], [0, 1.05, 0]], [0.045, 0.025], 5), PART.bark);
  crown(b, [[0, 1.0, 0, 0.6, 0.36], [0.4, 0.82, 0.22, 0.48, 0.3], [-0.38, 0.86, 0.15, 0.46, 0.3], [0.02, 0.8, -0.42, 0.46, 0.3]], close ? 125 : near ? 34 : 11, near ? 0.32 : 0.52, 7, close ? LEAVES.mangrove : null);
  return b.build();
}

/** Matorral que cierra el bosque a ras de suelo. */
function bush(near) {
  const close = near === 2;
  const b = builder(close);
  crown(b, [[0, 0.2, 0, 0.46, 0.3], [0.36, 0.14, 0.2, 0.34, 0.22], [-0.3, 0.16, 0.26, 0.36, 0.24]].slice(0, near ? 3 : 2), close ? 110 : near ? 30 : 7, near ? 0.3 : 0.5, 13, close ? LEAVES.bush : null);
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
      if (s < -0.12 || Math.hypot(x - g.clearing[0], z - g.clearing[1]) < 0.92) continue; // ahí va el jardín de la repisa (garden.js)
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

/** Una planta con sus hojas, en datos que pasan de un hilo a otro. */
export function packLeaves(geometry) {
  const attributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, itemSize }]) => [name, [array, itemSize]]));
  const count = geometry.attributes.position.count;
  return { attributes, index: reorder(geometry.index.array, count), coarse: reorder(Uint32Array.from(geometry.userData.coarse), count), lean: [] };
}
export const sculptTree = (kind) => packLeaves(SPECIES[kind].build(2));
/** Las dos mallas, con los mismos vértices: [entera, con la mitad de triángulos]. */
export function unpackLeaves({ attributes, index, coarse }) {
  const shared = Object.entries(attributes).map(([name, [array, size]]) => [name, new THREE.BufferAttribute(array, size)]);
  return [index, coarse].map((list) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of shared) geometry.setAttribute(name, attribute);
    return geometry.setIndex(new THREE.BufferAttribute(list, 1));
  });
}

/** close: para las mallas con cada hoja modelada. */
export function leafMaterial(shared, canopy, a, b, close = false) {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.DoubleSide, defines: close ? { CLOSE: '' } : {},
    uniforms: { ...shared, uCanopy: { value: canopy }, uPass: passMode, uLeafA: { value: new THREE.Color(a) }, uLeafB: { value: new THREE.Color(b) } },
  });
}

export function createFoliage(trees, shared, canopy) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const kinds = Object.entries(SPECIES).map(([kind, { build, a, b }]) => {
    const material = leafMaterial(shared, canopy, a, b);
    const mine = trees.filter((t) => t.kind === kind);
    for (const t of mine) {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.lean, t.turn, t.lean * 0.7);
      dummy.scale.setScalar(t.size);
      dummy.updateMatrix();
      t.matrix = dummy.matrix.clone();
    }
    const lists = { near: [], far: [] }; // los que tocan por distancia; se dibujan solo los que entran en la vista
    const instances = (geometry, count, dress = material) => {
      const m = new THREE.InstancedMesh(geometry, dress, Math.max(1, count));
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(m);
      return m;
    };
    const mesh = (near, count) => instances(reorderGeometry(build(near)), count);
    const near = mesh(true, Math.min(400, mine.length));
    const far = mesh(false, Math.min(MAX, mine.length));
    far.layers.enable(REFLECTED);
    near.layers.enable(REFLECTED);
    // Los de la isla, hoja por hoja: se hacen en otro hilo la primera vez que la cámara se acerca.
    const special = mine.filter((t) => t.landmark);
    const kindOf = { mine, near, far, lists, special, close: null, called: !special.length, call() {
      kindOf.called = true;
      loadModels([`leaf ${kind}`])[`leaf ${kind}`].then((data) => {
        const dress = leafMaterial(shared, canopy, a, b, true);
        const [whole, half] = unpackLeaves(data);
        const echo = instances(near.geometry, Math.min(MOST, special.length)); // en el agua basta con las de cartas
        echo.layers.set(REFLECTED);
        kindOf.close = { fine: instances(whole, Math.min(24, special.length), dress), medium: instances(half, Math.min(MOST, special.length), dress), echo };
        stale = true;
      }).catch((error) => console.warn('Los árboles de la isla, sin hojas modeladas.', error));
    } };
    return kindOf;
  });
  if (trees.some((t) => t.landmark)) {
    const leaf = builder(true);
    leaf.leaf([0, 0, 0], [1, 0, 0], [0, 1, 0], { long: 1, wide: 1 });
    group.add(rehearse(new THREE.InstancedMesh(leaf.build(), leafMaterial(shared, canopy, 0, 0, true), 1)));
  }
  let last = null;
  let stale = true;
  const eye = { x: 1e9, z: 0, turn: new THREE.Quaternion(), lens: 0 };
  const sides = [new THREE.Vector3(), new THREE.Vector3()]; // bordes izquierdo y derecho de la vista, hacia dentro

  /** Escribe en la malla los árboles de la lista que asoman en la vista o en su reflejo en el agua. */
  function fill(mesh, list, { x: ex, y: ey, z: ez }, tight = false) {
    let n = 0;
    for (const t of list) {
      const [dx, dy, dz] = [t.x - ex, t.y - ey, t.z - ez];
      const [mx, my] = [dx, t.y + ey]; // visto desde la cámara reflejada, con la vertical al revés
      const room = (tight ? 1.15 * t.size + 0.15 : 2.6 * t.size + 0.6) + 0.09 * Math.hypot(dx, dz); // copa, más lo que la vista puede girar antes del próximo reparto
      let direct = true;
      let mirrored = !tight;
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
      for (const kind of kinds) {
        const { near, far, lists, special } = kind;
        let rest = lists.near;
        const away = (t) => Math.hypot(t.x - position.x, t.z - position.z);
        if (!kind.called && away(special[0]) < CALL) kind.call();
        if (kind.close) {
          const fine = special.filter((t) => away(t) < CLOSE && rest.includes(t)).sort((a, b) => away(a) - away(b)).slice(0, MOST); // de delante atrás: lo tapado no se pinta
          const first = Math.min(24, fine.filter((t) => away(t) < FINE + 0.5 * t.size).length);
          fill(kind.close.fine, fine.slice(0, first), position, true);
          fill(kind.close.medium, fine.slice(first), position, true);
          fill(kind.close.echo, fine, position);
          rest = rest.filter((t) => !fine.includes(t));
        }
        fill(near, rest, position);
        fill(far, lists.far, position);
      }
    },
  };
}
