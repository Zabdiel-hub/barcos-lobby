// Ruido fBm procedural horneado al arrancar en una textura repetible.
// Muestrearla cuesta mucho menos por píxel que calcular el ruido en el shader.
import * as THREE from '../three.js';

const SIZE = 256;

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise periódico con octavas; fx/fy distintos dan vetas estiradas. */
function bakeChannel(seed, fx, fy, octaves) {
  const out = new Float32Array(SIZE * SIZE);
  const rnd = random(seed);
  let amplitude = 1;
  for (let o = 0; o < octaves; o++, fx *= 2, fy *= 2, amplitude *= 0.5) {
    const lattice = Float32Array.from({ length: fx * fy }, rnd);
    for (let y = 0; y < SIZE; y++) {
      const v = (y / SIZE) * fy;
      const y0 = Math.floor(v);
      const ty = v - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const row0 = y0 * fx;
      const row1 = ((y0 + 1) % fy) * fx;
      for (let x = 0; x < SIZE; x++) {
        const u = (x / SIZE) * fx;
        const x0 = Math.floor(u);
        const x1 = (x0 + 1) % fx;
        const tx = u - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const top = lattice[row0 + x0] * (1 - sx) + lattice[row0 + x1] * sx;
        const bottom = lattice[row1 + x0] * (1 - sx) + lattice[row1 + x1] * sx;
        out[y * SIZE + x] += amplitude * (top * (1 - sy) + bottom * sy);
      }
    }
  }
  let min = Infinity;
  let max = -Infinity;
  for (const v of out) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return out.map((v) => (v - min) / (max - min));
}

/** R, G: fBm suave · B: fBm fino · A: vetas a lo largo de X (madera, chorretones). */
export function createNoiseTexture() {
  const channels = [
    bakeChannel(11, 4, 4, 5),
    bakeChannel(29, 4, 4, 5),
    bakeChannel(47, 16, 16, 4),
    bakeChannel(83, 4, 32, 3),
  ];
  const data = new Uint8Array(SIZE * SIZE * 4);
  channels.forEach((channel, c) => channel.forEach((v, i) => { data[i * 4 + c] = v * 255; }));
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
