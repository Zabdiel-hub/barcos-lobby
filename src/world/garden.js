// El jardín de la repisa de los pelícanos: las plantas que de verdad crecen al borde del manglar en Golfito, hoja por hoja.
// Helecho de manglar (Acrostichum aureum), verdolaga de playa (Sesuvium), pasto salado, bromelias, mangles jóvenes,
// palos de mar y hojarasca. Solo se dibuja de cerca.
import * as THREE from '../three.js';
import { CASTERS } from '../visual/living.js';
import { loadModels } from '../talk/index.js';
import { builder, leafMaterial, limb, packLeaves, sprig, unpackLeaves } from './foliage.js';
import { hash, smooth } from './noise.js';
import { standOn, topOf } from './rocks.js';

const REACH = 13; // se ve con la cámara a menos de esto
const CALL = 70;  // y a esta distancia se empieza a hacer, en otro hilo
const FINE = 2.4; // a menos de esto, cada hoja con toda su curva
const SPAN = 2.1; // trozo de suelo que hace falta, a cada lado
const GRID = 85;
const TAU = Math.PI * 2;
const GOLDEN = 2.39996;

/** Helecho de manglar: frondas largas de folíolos anchos; las fértiles, con la punta rojiza. */
function fern(b, [x, y, z], size, k) {
  const fronds = 8;
  for (let f = 0; f < fronds; f++) {
    const a = f * GOLDEN + k;
    const rise = 1.25 - 0.75 * (f / fronds);
    const long = size * (0.8 + 0.35 * hash(k + f));
    const at = (t) => {
      const out = long * (t * Math.cos(rise) + 0.35 * t * t);
      return [x + Math.cos(a) * out, y + long * (t * Math.sin(rise) - 0.42 * t * t), z + Math.sin(a) * out];
    };
    b.add(limb([at(0), at(0.35), at(0.7), at(1)], [0.0055 * size / 0.35, 0.0018], 5), 0, { tone: 0.7, sway: 0.4, open: 0.8 });
    const pairs = 13;
    for (let i = 0; i < pairs; i++) {
      const t = 0.2 + 0.8 * ((i + 0.5) / pairs);
      const p = at(t);
      const q = at(Math.min(1, t + 0.03));
      const along = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const m = Math.hypot(...along) || 1;
      const fertile = f < 3 && t > 0.72 ? 0.75 : 0;
      for (const s of i === pairs - 1 ? [0] : [-1, 1]) {
        const side = [-Math.sin(a) * s, 0.12, Math.cos(a) * s];
        const dir = side.map((c, j) => c + (along[j] / m) * (s ? 0.45 : 2));
        b.leaf(p, dir, [0, 1, 0], {
          long: size * 0.34 * Math.sin(Math.PI * (0.16 + 0.74 * t)) ** 0.7 * (0.9 + 0.2 * hash(k + f * 20 + i)), wide: size * 0.072, belly: 0.4, droop: 0.28, fold: 0.22, rows: 4,
          tone: 0.25 + 0.5 * hash(k + f + i * s), age: fertile + 0.25 * (f > 6 ? 1 : 0) * hash(k + i), gloss: 0.8, open: 0.5 + 0.5 * smooth(0.1, 0.6, t), sway: 0.8,
        });
      }
    }
  }
}

/** Mata de pasto: hojas finas que se doblan. */
function grass(b, [x, y, z], size, k) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + k;
    const lean = 0.15 + 0.75 * (i / n);
    b.leaf([x + Math.cos(a) * 0.012, y - 0.004, z + Math.sin(a) * 0.012], [Math.cos(a) * lean, 1, Math.sin(a) * lean], [Math.cos(a), 0.2, Math.sin(a)].map((c, j) => (j === 1 ? 1 : -c)), {
      long: size * (0.6 + 0.6 * hash(k + i)), wide: 0.0075, belly: 0.3, droop: 0.4 + 0.5 * hash(k * 2 + i), fold: 0.5, rows: 6, straight: 1, tone: 0.5 + 0.5 * hash(k + i * 3), age: hash(k + i * 5) < 0.2 ? 0.5 : 0.1, gloss: 0.35, open: 0.65, sway: 1.2,
    });
  }
}

/** Verdolaga de playa: tallos rojizos que se arrastran, con hojitas carnosas. ground(x, z) -> altura. */
function purslane(b, [x, z], size, k, ground) {
  for (let s = 0; s < 6; s++) {
    const a = s * GOLDEN + k;
    const path = Array.from({ length: 5 }, (_, i) => {
      const r = (size * i) / 4;
      const w = a + 0.5 * Math.sin(i * 1.7 + k + s);
      const p = [x + Math.cos(w) * r, 0, z + Math.sin(w) * r];
      p[1] = ground(p[0], p[2]) + 0.006 + 0.01 * (i % 2);
      return p;
    });
    b.add(limb(path, [0.0028, 0.0018], 4), 0, { tone: 0.3, open: 0.6 });
    for (let i = 0; i < 16; i++) {
      const t = ((i + 0.5) / 16) * 4;
      const c = Math.min(3, Math.floor(t));
      const p = path[c].map((v, j) => v + (path[c + 1][j] - v) * (t - c));
      const w = i * GOLDEN + k;
      b.leaf(p, [Math.cos(w), 0.9, Math.sin(w)], [0, 1, 0.2], { long: 0.021 + 0.01 * hash(k + s * 20 + i), wide: 0.0075, belly: 0.62, droop: 0.05, fold: 0.1, rows: 3, tone: 0.55 + 0.45 * hash(i + k), age: hash(k + i * 2 + s) < 0.12 ? 0.8 : 0.05, gloss: 0.9, straight: 1, open: 0.8, sway: 0.1 });
    }
  }
}

/** Bromelia: roseta de hojas acintadas con el centro encendido. */
function bromeliad(b, [x, y, z], size, k) {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + k;
    const q = i / n; // 0 dentro
    b.leaf([x + Math.cos(a) * 0.01, y, z + Math.sin(a) * 0.01], [Math.cos(a) * (0.25 + 1.2 * q), 1.1 - 0.8 * q, Math.sin(a) * (0.25 + 1.2 * q)], [-Math.cos(a), 0.9, -Math.sin(a)], {
      long: size * (0.45 + 0.6 * q), wide: size * 0.115, belly: 0.28, droop: 0.18 + 0.5 * q, fold: 0.45, rows: 6, straight: 1, tone: 0.35 + 0.5 * hash(i + k), age: q < 0.3 ? 0.95 : 0.1, gloss: 1, open: 0.55 + 0.45 * q, sway: 0.3,
    });
  }
}

/** Mangle joven: un tallo con pares de hojas y sus primeras raíces. */
function seedling(b, [x, y, z], size, k) {
  const tip = [x + 0.1 * size * (hash(k) - 0.5), y + size, z + 0.1 * size * (hash(k + 1) - 0.5)];
  b.add(limb([[x, y - 0.05, z], [x + 0.01, y + size * 0.5, z], tip], [0.0065, 0.003], 6), 0, { tone: 0.6, open: 0.8, sway: 0.2 });
  for (let i = 0; i < 4; i++) {
    const a = i * GOLDEN + k;
    b.add(limb([[x, y + size * 0.3, z], [x + Math.cos(a) * 0.035, y + size * 0.2, z + Math.sin(a) * 0.035], [x + Math.cos(a) * 0.055, y - 0.05, z + Math.sin(a) * 0.055]], [0.0035, 0.0025], 5), 0, { tone: 0.5, open: 0.7 });
  }
  for (const [t, n] of [[0.62, 4], [0.82, 5], [1, 7]]) sprig(b, [x + (tip[0] - x) * t, y + size * t, z + (tip[2] - z) * t], [0, 1, 0], k + t * 10, { leaves: n, long: 0.088, wide: 0.038, belly: 0.52, droop: 0.15, fold: 0.28, gloss: 1, old: 0.12, turn: 1.25, open: 0.75 + 0.25 * t, sway: 0.5 });
}

/** Lo que necesita el otro hilo: las rocas y el suelo de alrededor, en una rejilla. */
function plan({ clearing }, rocks, relief) {
  const sample = (f) => Array.from({ length: GRID * GRID }, (_, i) => +f(clearing[0] + ((i % GRID) / (GRID - 1) - 0.5) * 2 * SPAN, clearing[1] + (Math.floor(i / GRID) / (GRID - 1) - 0.5) * 2 * SPAN).toFixed(4));
  return { clearing, rocks, ground: sample(relief.ground), shore: sample(relief.shore) };
}
export function sculptGarden({ clearing, rocks, ground, shore }) {
  const read = (list) => (x, z) => {
    const at = (v, c) => Math.min(GRID - 1.001, Math.max(0, ((v - c) / (2 * SPAN) + 0.5) * (GRID - 1)));
    const [u, v] = [at(x, clearing[0]), at(z, clearing[1])];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const row = (k) => list[k * GRID + i] + (list[k * GRID + i + 1] - list[k * GRID + i]) * (u - i);
    return row(j) + (row(j + 1) - row(j)) * (v - j);
  };
  return packLeaves(build(clearing, rocks, { ground: read(ground), shore: read(shore) }));
}

function build(clearing, rocks, relief) {
  const b = builder(true);
  const ground = (x, z) => Math.max(relief.ground(x, z), -0.03);
  const onRock = (x, z) => rocks.find((r) => Math.hypot(x - r.x, z - r.z) < r.r * 1.12);
  const [cx, cz] = clearing;
  // Lo alto no crece delante de los pelícanos: taparía las fotos.
  const hides = (x, z) => rocks.slice(0, 4).some((r) => Math.abs(x - r.x) < 0.3 && z > r.z - 0.1);
  let k = 0;
  /** Prueba sitios alrededor de la repisa hasta reunir n. fit(orilla, distancia). */
  const scatter = (n, near, far, fit, place) => {
    for (let tries = 0, made = 0; made < n && tries < n * 14; tries++) {
      k++;
      const a = k * GOLDEN + hash(k);
      const r = near + (far - near) * Math.sqrt(hash(k + 0.5));
      const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
      if (onRock(x, z) || !fit(relief.shore(x, z), r, x, z)) continue;
      place([x, ground(x, z), z], k);
      made++;
    }
  };
  scatter(34, 0.35, 1.5, (s, r, x, z) => s > 0.22 && z < cz - 0.05 && !hides(x, z), (p, i) => fern(b, p, 0.3 + 0.16 * hash(i + 2), i));
  scatter(70, 0.15, 1.25, (s) => s > 0.05, (p, i) => grass(b, p, 0.1 + 0.1 * hash(i + 2), i));
  scatter(44, 0.1, 1.1, (s) => s > 0.0, (p, i) => purslane(b, [p[0], p[2]], 0.09 + 0.06 * hash(i), i, ground));
  scatter(13, 0.3, 1.3, (s, r, x, z) => s > -0.12 && s < 0.3 && !hides(x, z), (p, i) => seedling(b, p, 0.17 + 0.16 * hash(i + 3), i));
  scatter(7, 0.45, 1.0, (s, r, x, z) => s > 0.3 && z < cz - 0.1, (p, i) => bromeliad(b, p, 0.2 + 0.07 * hash(i), i));
  // Sotobosque: matas de hoja ancha que tapan la ladera de detrás.
  scatter(85, 0.45, 1.75, (s, r, x, z) => s > 0.25 && z < cz - 0.12 && !hides(x, z), ([x, y, z], i) => {
    const tall = 0.1 + 0.16 * hash(i + 4);
    for (let j = 0; j < 3; j++) {
      const a = j * GOLDEN + i;
      const top = [x + Math.cos(a) * tall * 0.5, y + tall * (1 - 0.22 * j), z + Math.sin(a) * tall * 0.5];
      b.add(limb([[x, y - 0.02, z], top], [0.004, 0.0025], 4), 0, { tone: 0.5, open: 0.5, sway: 0.3 });
      sprig(b, top, [Math.cos(a) * 0.4, 1, 0.35 + Math.sin(a) * 0.4], i + j * 7, { leaves: 6, long: 0.1 + 0.05 * hash(i + 6), wide: 0.05, belly: 0.5, droop: 0.3, fold: 0.22, gloss: 0.8, old: 0.02, turn: 1.3, open: 0.85, sway: 0.5 });
    }
  });
  // Sobre las rocas: pasto y verdolaga en las grietas del borde, y una bromelia en la que no usa nadie.
  rocks.forEach((rock, i) => {
    for (let j = 0; j < 4; j++) {
      const a = -0.6 - (j / 3) * 1.9 + 0.5 * hash(i * 5 + j); // por detrás
      const r = rock.r * 0.78;
      const p = [rock.x + Math.cos(a) * r, topOf(rock) - 0.022, rock.z + Math.sin(a) * r];
      if (j % 2) grass(b, p, 0.06 + 0.05 * hash(i + j), i * 9 + j); else purslane(b, [p[0], p[2]], 0.05, i * 7 + j, (x, z) => (Math.hypot(x - rock.x, z - rock.z) < rock.r * 0.85 ? standOn(rock, x - rock.x, z - rock.z) + 0.004 : p[1]));
    }
    if (i > 3) bromeliad(b, [rock.x, standOn(rock), rock.z - rock.r * 0.25], 0.15, i * 3);
  });
  // Palos que trajo la marea.
  for (const [a, r, long, thick, turn] of [[2.7, 0.55, 0.62, 0.026, 0.4], [0.35, 0.72, 0.5, 0.02, 2.2], [1.9, 0.85, 0.36, 0.014, 1.2]]) {
    const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r * 0.6 - 0.1];
    const at = (t, up = 0) => { const q = [x + Math.cos(turn) * long * (t - 0.5), 0, z + Math.sin(turn) * long * (t - 0.5) + 0.03 * Math.sin(t * 5)]; q[1] = ground(q[0], q[2]) + thick * 0.6 + up; return q; };
    b.add(limb([at(0), at(0.3, 0.012), at(0.65, 0.008), at(1, 0.03)], [thick, thick * 0.5], 10), 0, { tone: 0.95, open: 0.8 });
    b.add(limb([at(0.55), at(0.7, 0.07), at(0.78, 0.15)], [thick * 0.5, thick * 0.15], 7), 0, { tone: 0.9, open: 0.9 });
  }
  // Hojarasca en el suelo.
  scatter(130, 0.1, 1.2, (s) => s > 0.05, (p, i) => {
    const w = hash(i) * TAU;
    b.leaf([p[0], p[1] + 0.006, p[2]], [Math.cos(w), 0.12 * (hash(i + 1) - 0.3), Math.sin(w)], [0.3 * (hash(i + 2) - 0.5), 1, 0.3 * (hash(i + 3) - 0.5)], { long: 0.055 + 0.04 * hash(i + 4), wide: 0.03, belly: 0.55, droop: -0.15, fold: 0.3, tone: 0.5, age: 0.7 + 0.5 * hash(i + 5), gloss: 0.2, open: 0.7, sway: 0 });
  });
  return b.build();
}

/** ledges: [{ grove, rocks, expansion }]. */
export function createGarden(relief, shared, canopy, ledges) {
  const group = new THREE.Group();
  const spots = ledges.map((ledge) => ({ ...ledge, called: false, mesh: null }));
  let open = () => true;
  return {
    group,
    show(isOpen) { open = isOpen; },
    /** Una vez por fotograma, con la cámara colocada. */
    aim({ position }) {
      for (const spot of spots) {
        const away = Math.hypot(spot.grove.clearing[0] - position.x, spot.grove.clearing[1] - position.z);
        const on = away < REACH && open(spot.expansion);
        if (!spot.called && away < CALL && open(spot.expansion)) {
          spot.called = true;
          const id = `garden ${JSON.stringify(plan(spot.grove, spot.rocks, relief))}`;
          loadModels([id])[id].then((data) => {
            // Una sola copia, pero por instancias: así usa el mismo shader que los árboles.
            const dress = leafMaterial(shared, canopy, 0x1f3a12, 0x5d7a2a, true);
            [spot.mesh, spot.light] = unpackLeaves(data).map((geometry) => {
              const mesh = new THREE.InstancedMesh(geometry, dress, 1);
              mesh.setMatrixAt(0, new THREE.Matrix4());
              mesh.visible = false;
              group.add(mesh);
              return mesh;
            });
          }).catch((error) => console.warn('La isla, sin su jardín.', error));
        }
        if (!spot.mesh) continue;
        // La versión ligera da siempre la sombra; y se ve ella misma si la cámara no está encima.
        const close = away < FINE;
        spot.mesh.visible = on && close;
        spot.light.visible = on;
        spot.light.layers.set(CASTERS);
        if (!close) spot.light.layers.enable(0);
      }
    },
  };
}
