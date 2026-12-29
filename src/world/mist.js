// Neblina agarrada a las cimas: tiñe la selva alta y se asoma por encima de las crestas en jirones suaves.
import * as THREE from '../three.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { hash } from './noise.js';

export const MIST = {
  low: 19,      // altura, en unidades del juego, a la que empieza (unos 220 m reales)
  high: 40,     // altura a la que ya es cerrada
  amount: 0.6,  // 0 la quita
};
const f = (n) => n.toFixed(3);

/** hillMist(color, punto): necesita COMMON_GLSL. */
export const MIST_GLSL = /* glsl */ `
vec3 mistColor() { return mix(uSkyHaze, uSkyGlow, 0.18 * uSkyTune.x) * 1.08; }
vec3 hillMist(vec3 c, vec3 p) {
  if (p.y < ${f(MIST.low * 0.5)}) return c;
  float a = textureLod(uNoise, p.xz * 0.011 + vec2(uTime * 0.0016, uTime * 0.0007), 0.0).r;
  float b = textureLod(uNoise, p.xz * 0.034 + vec2(-uTime * 0.0022, uTime * 0.0013) + p.y * 0.012, 0.0).g;
  float drop = (a - 0.5) * 13.0 + (b - 0.5) * 7.0 + 4.0 * uWeather.z; // los jirones bajan por las vaguadas
  float k = ramp(${f(MIST.low)}, ${f(MIST.high)}, p.y + drop) * ${f(MIST.amount)};
  return mix(c, mistColor(), k);
}`;

const vertexShader = /* glsl */ `
attribute vec4 aPuff; // x, y, z, ancho
attribute vec2 aLook; // azar, fuerza
varying vec2 vUv;
varying vec2 vLook;
varying vec3 vWorld;
uniform float uTime;
void main() {
  vec3 root = aPuff.xyz;
  root.x += sin(uTime * 0.021 + aLook.x * 40.0) * 2.5;
  root.z += cos(uTime * 0.017 + aLook.x * 23.0) * 2.0;
  vec3 away = cameraPosition - root;
  vec3 right = normalize(vec3(away.z, 0.0, -away.x) + 1e-5);
  vWorld = root + right * position.x * aPuff.w + vec3(0.0, position.y * aPuff.w * 0.36, 0.0);
  vWorld += normalize(away) * 3.0; // por delante de la ladera
  vUv = position.xy * 2.0;
  vLook = aLook;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const fragmentShader = /* glsl */ `
varying vec2 vUv;
varying vec2 vLook;
varying vec3 vWorld;
${COMMON_GLSL}
${MIST_GLSL}
void main() {
  vec2 q = vec2(vUv.x * 0.21, vUv.y * 0.09) + vLook.x * 7.0;
  float a = texture(uNoise, q + vec2(uTime * 0.0021, 0.0)).r;
  float b = texture(uNoise, q * 2.7 - vec2(uTime * 0.0034, uTime * 0.001)).g;
  float body = 1.0 - length(vUv * vec2(1.0, 1.0 + 0.3 * a));
  float k = ramp(0.0, 0.75, body + (a - 0.5) * 0.7 + (b - 0.5) * 0.45) * ramp(0.0, 0.3, body);
  k *= vLook.y * (0.75 + 0.35 * uWeather.z) * ramp(14.0, 34.0, distance(cameraPosition, vWorld));
  if (k < 0.004) discard;
  gl_FragColor = vec4(mistColor(), k);
}`;

/** Jirones sobre las cimas más altas de cada zona. */
export function createMist(relief, shared) {
  const { bounds } = relief;
  const STEP = 9;
  const list = [];
  for (let z = bounds.z + STEP; z < bounds.z + bounds.depth - STEP; z += STEP) for (let x = bounds.x + STEP; x < bounds.x + bounds.width - STEP; x += STEP) {
    if (relief.shore(x, z) < 6) continue;
    const y = relief.ground(x, z);
    if (y < MIST.low + 3) continue;
    // Solo en crestas: más alto que la mayoría de lo que tiene alrededor.
    let higher = 0;
    for (let i = 0; i < 8; i++) if (relief.ground(x + Math.cos(i * 0.785) * 11, z + Math.sin(i * 0.785) * 11) > y) higher++;
    if (higher > 3) continue;
    const n = x * 3.7 + z * 1.3;
    if (hash(n) > 0.8) continue;
    list.push([x, y + (hash(n + 0.4) - 0.35) * 2.2, z, 20 + 16 * hash(n + 0.7), hash(n + 0.9), 0.6 + 0.35 * hash(n + 0.2)]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(0, 4))), 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(4))), 2));
  g.instanceCount = list.length;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = list.length > 0 && MIST.amount > 0;
  return mesh;
}
