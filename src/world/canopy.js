// Textura repetible de copas de árbol vistas desde arriba: pendiente (RG), altura (B) y tono (A).
// Con ella los cerros lejanos parecen selva sin dibujar miles de árboles.
import * as THREE from '../three.js';
import { hash, smooth } from './noise.js';

const SIZE = 256;
const CELLS = 13;

export function createCanopyTexture() {
  const height = new Float32Array(SIZE * SIZE);
  const tone = new Float32Array(SIZE * SIZE);
  const crown = (i, j) => {
    const n = ((j + CELLS) % CELLS) * CELLS + ((i + CELLS) % CELLS);
    return [i + 0.5 + (hash(n) - 0.5) * 0.8, j + 0.5 + (hash(n + 300) - 0.5) * 0.8, 0.55 + hash(n + 600) * 0.5, hash(n + 900), hash(n + 1200) * 6];
  };
  const crowns = [];
  for (let j = -2; j <= CELLS + 1; j++) for (let i = -2; i <= CELLS + 1; i++) crowns[(j + 2) * (CELLS + 4) + i + 2] = crown(i, j);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = (x / SIZE) * CELLS;
    const v = (y / SIZE) * CELLS;
    let best = 0;
    let shade = 0.5;
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
      const [cx, cz, r, t, turn] = crowns[(j + 2) * (CELLS + 4) + i + 2];
      const dx = u - cx;
      const dz = v - cz;
      const a = Math.atan2(dz, dx) + turn;
      const d = Math.hypot(dx, dz) / (r * (1 + 0.1 * Math.sin(a * 5) + 0.07 * Math.sin(a * 9 + 2)));
      if (d >= 1) continue;
      const h = Math.sqrt(1 - d * d) * (0.55 + 0.45 * t) + 0.09 * Math.sin(dx * 21 + turn) * Math.sin(dz * 19 + turn * 2);
      if (h > best) {
        best = h;
        shade = t;
      }
    }
    height[y * SIZE + x] = best;
    tone[y * SIZE + x] = shade;
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const o = (y * SIZE + x) * 4;
    data[o] = 127.5 + 127 * Math.max(-1, Math.min(1, (at(x + 1, y) - at(x - 1, y)) * 2.2));
    data[o + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, (at(x, y + 1) - at(x, y - 1)) * 2.2));
    data[o + 2] = 255 * smooth(0, 1.05, at(x, y));
    data[o + 3] = 255 * tone[y * SIZE + x];
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
