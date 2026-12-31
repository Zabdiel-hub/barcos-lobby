// Levanta el plano de la bahía a partir del mismo relieve que usan el 3D y los choques:
// lo que se ve en el mapa mide lo mismo que lo que se navega.
import { clamp, noise, smooth } from '../world/noise.js';
import { contours, simplify } from './contours.js';

export const STEP = 0.5;     // unidades por píxel: unos 11 m reales
const INTERVAL = 50;         // m entre curvas de nivel
const SEA = [[0, 0x4f9aa0], [0.16, 0x2c7389], [0.45, 0x1c4f74], [1, 0x12305a]];
const LAND = [[0, 0x6fa075], [0.1, 0x4f8a69], [0.35, 0x377358], [0.7, 0x2b6152], [1, 0x567f66]];
const SAND = [218, 196, 146];
const SWAMP = [104, 122, 66];
const SWAMP_WATER = [62, 112, 104];

const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
function ramp(stops) {
  const list = stops.map(([t, c]) => [t, rgb(c)]);
  return (t) => {
    let i = 1;
    while (i < list.length - 1 && t > list[i][0]) i++;
    const [a, p] = list[i - 1];
    const [b, q] = list[i];
    const k = clamp((t - a) / (b - a), 0, 1);
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  };
}
const seaColor = ramp(SEA);
const landColor = ramp(LAND);
const paper = (W, H) => Object.assign(document.createElement('canvas'), { width: W, height: H });

/** Generador: cede el paso en cada fila para repartir el trabajo entre fotogramas. Devuelve el plano. */
export function* survey(relief) {
  const { bounds } = relief;
  const W = Math.floor(bounds.width / STEP) + 1;
  const H = Math.floor(bounds.depth / STEP) + 1;
  const shore = new Float32Array(W * H);
  const sea = new ImageData(W, H);
  const land = new ImageData(W, H);
  const deepest = seaColor(1);
  const slope = 14 * relief.scale; // cuánto marca la luz las laderas
  const put = (image, o, [r, g, b], k) => {
    image.data[o] = r * k;
    image.data[o + 1] = g * k;
    image.data[o + 2] = b * k;
    image.data[o + 3] = 255;
  };
  const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  for (let j = 0; j < H; j++) {
    const z = bounds.z + j * STEP;
    for (let i = 0; i < W; i++) {
      const x = bounds.x + i * STEP;
      const n = j * W + i;
      const o = n * 4;
      const s = (shore[n] = relief.shore(x, z));
      if (s < -14.2) { // mar abierto: sin detalle que calcular
        put(sea, o, deepest, 1);
        continue;
      }
      const grain = noise(x * 1.9 + 7, z * 1.9);
      if (s < 1) {
        const mud = relief.mud(x, z);
        const color = seaColor(clamp(-s / 14, 0, 1));
        put(sea, o, blend(color, SWAMP_WATER, 0.7 * mud * smooth(-6, -1, s)), 0.97 + 0.06 * grain);
      }
      if (s > -1) { // un poco más allá de la orilla: el borde nítido lo recorta el trazado
        const mud = relief.mud(x, z);
        const h = relief.metres(x, z);
        const light = clamp(1 + ((relief.metres(x + 1.2, z) - h) + (relief.metres(x, z + 1.2) - h)) * slope * 0.02, 0.62, 1.32); // luz del noroeste
        let color = landColor(clamp(h / 420, 0, 1));
        color = blend(color, SWAMP, smooth(0.3, 0.7, mud));
        color = blend(color, SAND, smooth(1.3, 0.5, s) * (1 - smooth(0.2, 0.5, mud)));
        const trees = 0.84 + 0.2 * grain + 0.12 * noise(x * 0.5, z * 0.5 + 40);
        put(land, o, color, light * (s < 1 ? 1 : trees));
      }
    }
    yield;
  }
  const toCanvas = (image) => {
    const canvas = paper(W, H);
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas;
  };
  const seaPicture = toCanvas(sea);
  yield;
  const landPicture = toCanvas(land);
  yield;

  function* trace(loops, step, tolerance) {
    const path = new Path2D();
    for (const full of loops) {
      const loop = simplify(full, tolerance / step);
      for (let k = 0; k < loop.length; k += 2) path[k ? 'lineTo' : 'moveTo'](bounds.x + loop[k] * step, bounds.z + loop[k + 1] * step);
      path.closePath();
      yield;
    }
    return path;
  }
  const coast = yield* trace(contours(shore, W, H, 0), STEP, 0.05);
  yield;

  // Curvas de nivel, en la rejilla de los datos.
  const { columns: C, rows: R, cell } = relief;
  const height = new Float32Array(C * R);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const x = bounds.x + i * cell;
    const z = bounds.z + j * cell;
    height[j * C + i] = relief.shore(x, z) > 0 ? relief.metres(x, z) : 0;
  }
  const hills = [];
  for (let level = INTERVAL; level < 450; level += INTERVAL) {
    hills.push({ level, path: yield* trace(contours(height, C, R, level), cell, 0.15) });
    yield;
  }

  // Neblina de lo que falta por descubrir.
  const FW = Math.ceil(W / 2);
  const FH = Math.ceil(H / 2);
  const mist = new ImageData(FW, FH);
  for (let j = 0; j < FH; j++) {
    for (let i = 0; i < FW; i++) {
      const wx = i * 0.018 + 1.4 * noise(i * 0.011, j * 0.011 + 9);
      const wz = j * 0.026 + 1.4 * noise(i * 0.012 + 5, j * 0.012);
      const v = 0.55 * noise(wx, wz) + 0.28 * noise(wx * 2.3 + 3, wz * 2.3) + 0.17 * noise(wx * 5.1, wz * 5.1 + 8);
      const t = smooth(0.2, 0.8, v);
      const o = (j * FW + i) * 4;
      mist.data[o] = 108 + 84 * t;
      mist.data[o + 1] = 130 + 74 * t;
      mist.data[o + 2] = 143 + 68 * t;
      mist.data[o + 3] = 246;
    }
    if (j % 4 === 0) yield;
  }
  const fog = paper(FW, FH);
  fog.getContext('2d').putImageData(mist, 0, 0);
  return { sea: seaPicture, land: landPicture, coast, hills, fog, width: W * STEP, depth: H * STEP };
}

/** Neblina con lo ya descubierto abierto, de bordes difusos. */
export function clearFog(fog, discovery) {
  const { columns: W, rows: H, seen } = discovery;
  let mask = Float32Array.from(seen);
  for (let pass = 0; pass < 3; pass++) {
    const soft = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let sum = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) sum += mask[clamp(j + b, 0, H - 1) * W + clamp(i + a, 0, W - 1)];
      soft[j * W + i] = sum / 9;
    }
    mask = soft;
  }
  const small = paper(W, H);
  const image = new ImageData(W, H);
  for (let i = 0; i < mask.length; i++) {
    const ragged = (noise((i % W) * 0.45, Math.floor(i / W) * 0.45) - 0.5) * 0.5;
    image.data[i * 4 + 3] = 255 * smooth(0.12, 0.75, mask[i] + ragged * mask[i] * (1 - mask[i]) * 4);
  }
  small.getContext('2d').putImageData(image, 0, 0);
  const out = paper(fog.width, fog.height);
  const c = out.getContext('2d');
  c.drawImage(fog, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, 0, 0, out.width, out.height);
  return out;
}
