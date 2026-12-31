// Lienzo de una skin: dónde se pinta cada parte del barco y qué punto del dibujo le toca a cada punto
// de la malla. Se pinta en milímetros reales sobre la superficie desplegada, así que nada queda estirado.
import * as THREE from '../three.js';
import { createDecalTexture, DECAL } from '../visual/decals.js';
import { LENGTH, hullHalf } from '../visual/hull.js';
import { sheerY } from '../visual/panga.js';

const [W, H] = [4096, 3072];
const EDGE = 8; // px que se pintan de más alrededor, para que al reducir no se cuele el vecino
/** px, px, ancho y alto en mm, px por mm. */
const PARTS = {
  hull: [0, 8, 1950, 560, 2.1],      // costado: x de popa a proa; los dos lados usan el mismo, en espejo
  canopy: [8, 1210, 1360, 620, 2],   // toldo desde arriba, con la proa a la derecha
  transom: [2760, 1210, 560, 400, 2], // espejo de popa, visto desde atrás
  valance: [8, 2480, 1980, 100, 2.05], // cenefa: 1360 mm de un costado y 620 de un frente
  rail: [0, 2712, 1950, 40, 2.1],    // borda
};
const TOP = 420; // mm: la línea de flotación en el lienzo del casco y de la popa

const STEPS = 400; // largo recorrido por la borda, no en línea recta: en la proa el casco se cierra
const arc = [0];
for (let i = 1; i <= STEPS; i++) arc.push(arc[i - 1] + Math.hypot(LENGTH / STEPS, hullHalf(i / STEPS) - hullHalf((i - 1) / STEPS)) * 1000);
const along = (s) => {
  const i = Math.min(STEPS - 1, Math.floor(s * STEPS));
  return arc[i] + (arc[i + 1] - arc[i]) * (s * STEPS - i);
};
/** Medidas del costado para pintar. top(x): altura de la borda en el lienzo. */
export const HULL = {
  length: arc[STEPS],
  water: TOP,
  top(x) {
    let i = 0;
    while (i < STEPS && arc[i] < x) i++;
    return TOP - sheerY(i / STEPS) * 1000;
  },
};

const uv = (part, x, y) => {
  const [px, py, , , k] = PARTS[part];
  return [(px + x * k) / W, 1 - (py + y * k) / H];
};
const at = {
  hull: (s, t, y) => uv('hull', along(s) - 130 * (1 - t) * s ** 6, TOP - y * 1000),
  transom: (x, y) => uv('transom', 280 + x * 1000, TOP - 40 - y * 1000),
  rail: (s, v) => uv('rail', along(s), v * 40),
  canopy: (u, v) => uv('canopy', v * 1360, u * 620),
  valance: (side, t, y) => uv('valance', side % 2 ? (side === 1 ? t : 1 - t) * 1360 : 1360 + t * 620, y * 1000),
  flag: (u, v) => [(2776 + u * 240) / W, 1 - (2060 + (1 - v) * 128) / H],
};

/**
 * Pinta una skin y la deja lista para panga.wear(). scale: tamaño del dibujo, 0..1.
 * rest(): se espera entre una parte y otra, para que el juego no dé un tirón.
 */
export async function createLook(design, { scale = 1, rest = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const c = canvas.getContext('2d');
  c.lineCap = c.lineJoin = 'round';
  c.scale(scale, scale);
  for (const [part, [px, py, w, h, k]] of Object.entries(PARTS)) {
    c.save();
    c.beginPath();
    c.rect(px - EDGE, py - EDGE, w * k + 2 * EDGE, h * k + 2 * EDGE);
    c.clip();
    c.translate(px, py);
    c.scale(k, k);
    design.paint[part](c, w, h, HULL);
    c.restore();
    if (rest) await rest();
  }
  const base = createDecalTexture();
  c.drawImage(base.image, DECAL.flag[0] * 512, 0, 128, 128, 2768, 2060, 256, 128);
  base.dispose();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.onUpdate = () => { canvas.width = canvas.height = 1; }; // ya está en la gráfica: suelta la copia
  const look = { at, texture, colors: design.colors, lamp: design.lamp, light: design.light, suits: {},
    dispose() {
      texture.dispose();
      for (const geometry of Object.values(look.suits)) geometry.dispose();
    } };
  return look;
}
