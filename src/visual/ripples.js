// Textura repetible de oleaje fino y espuma, horneada al arrancar.
// R, G = pendiente del agua en X y Z · B = altura · A = encaje de espuma.
import * as THREE from '../three.js';

const SIZE = 256;

function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Suma de ondas con vectores enteros (repetible) y energía decreciente, como un espectro de viento. */
function bakeWaves() {
  const rnd = random(4211);
  const height = new Float32Array(SIZE * SIZE);
  const slopeX = new Float32Array(SIZE * SIZE);
  const slopeZ = new Float32Array(SIZE * SIZE);
  const sine = Float32Array.from({ length: SIZE }, (_, i) => Math.sin((i / SIZE) * 2 * Math.PI));
  for (let w = 0; w < 72; w++) {
    const k = 2 + 26 * rnd() ** 1.7;
    const angle = 0.5 + (rnd() + rnd() + rnd() - 1.5) * 1.9; // dirección dominante con dispersión
    const kx = Math.round(Math.cos(angle) * k);
    const kz = Math.round(Math.sin(angle) * k);
    const n = Math.hypot(kx, kz);
    if (n === 0) continue;
    const amplitude = n ** -1.55;
    const phase = Math.floor(rnd() * SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const a = (((kx * x + kz * y + phase) % SIZE) + SIZE) % SIZE;
        const c = sine[(a + SIZE / 4) % SIZE] * amplitude;
        const i = y * SIZE + x;
        height[i] += sine[a] * amplitude;
        slopeX[i] += c * kx;
        slopeZ[i] += c * kz;
      }
    }
  }
  return [slopeX, slopeZ, height];
}

/** Bordes de celdas de Worley: los filamentos que deja la espuma al romperse. */
function bakeLace(cells, seed) {
  const rnd = random(seed);
  const points = Array.from({ length: cells * cells }, () => [rnd(), rnd()]);
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * cells;
      const v = (y / SIZE) * cells;
      const cx = Math.floor(u);
      const cy = Math.floor(v);
      let first = 9;
      let second = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const [px, py] = points[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          const d = Math.hypot(cx + i + px - u, cy + j + py - v);
          if (d < first) { second = first; first = d; } else if (d < second) second = d;
        }
      }
      out[y * SIZE + x] = 1 - Math.min(1, (second - first) * 1.5);
    }
  }
  return out;
}

export function createRippleTexture() {
  const waves = bakeWaves().map((channel) => {
    const peak = channel.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return channel.map((v) => (v / peak) * 0.5 + 0.5);
  });
  const coarse = bakeLace(9, 77);
  const fine = bakeLace(23, 991);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(waves[c][i] * 255);
    data[i * 4 + 3] = Math.round((coarse[i] * 0.6 + fine[i] * 0.4) * 255);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
