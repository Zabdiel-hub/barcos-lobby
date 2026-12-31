// Cubierta del bote compartido: por dónde se camina, dónde queda la borda y cómo se separan las
// personas. Ejes del barco: x = estribor, z = hacia popa. Sin gráficos.
import { LENGTH, hullHalf } from '../visual/hull.js';

export const FLOOR = 0.05;
export const BENCH = { top: 0.155, deep: 0.085, front: -0.44, back: 0.54 }; // bancas a los lados
export const POSTS = [-0.44, 0.78];
export const WALK = { front: -0.42, back: 0.44 };  // de proa a popa, delante de la banca del timón
const BODY = 0.062;             // radio de una persona
const SHOE = 0.052;             // lo que ocupa a cada lado
const EDGE = 0.045;             // a menos de esto del borde de la zona de paso se está junto a la borda
export const SEAT = { x: -0.105, z: 0.585, yaw: Math.PI - 0.22 }; // banca del timón
export const HELM = { x: -0.045, z: 0.44 };                       // de pie, delante de ella
const SPOTS = [{ x: 0.05, z: 0.3 }, { x: -0.05, z: -0.02 }, { x: 0.04, z: -0.3 }, { x: -0.06, z: 0.15 }, { x: 0.06, z: 0.02 }, { x: -0.03, z: -0.4 }];
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Hasta dónde llega el interior del casco a la altura de la banca. */
export const wallAt = (z) => (hullHalf(0.5 - z / LENGTH) - 0.026) * 0.965;
/** Borde interior de la banca. */
export const benchAt = (z) => wallAt(z) - BENCH.deep;
/** Lo más a un lado que puede estar alguien de pie. */
export const walkHalf = (z) => Math.max(0.012, benchAt(z) - SHOE);
/** Cuánto está sentada en la popa una persona, según dónde se encuentra. */
export const seated = (z) => smooth(HELM.z + 0.015, SEAT.z, z);

/** Deja un punto dentro de la zona de paso. */
export function keepIn(p) {
  p.z = clamp(p.z, WALK.front, WALK.back);
  const half = walkHalf(p.z);
  p.x = clamp(p.x, -half, half);
  return p;
}
/** Banda junto a la que se está: -1, 1, o 0 lejos de la borda. */
export function railSide(p) {
  return walkHalf(p.z) - Math.abs(p.x) < EDGE && p.x !== 0 ? Math.sign(p.x) : 0;
}

/**
 * Aparta a `me` de los demás: cada jugador mueve solo a su personaje. Nunca encierra: en un pasillo
 * estrecho rodea, y si no hay sitio se puede pasar empujando poco a poco.
 */
export function makeRoom(me, others, dt) {
  for (const o of others) {
    if (o.z > HELM.z + 0.05) continue; // sentado al timón, fuera del paso
    let dx = me.x - o.x;
    let dz = me.z - o.z;
    let d = Math.hypot(dx, dz);
    if (d >= BODY * 2) continue;
    if (d < 1e-4) [dx, dz, d] = [0, me.z > 0 ? -1 : 1, 1];
    const deep = BODY * 2 - Math.min(d, BODY * 2);
    const push = Math.min(deep, (0.25 + 6 * deep) * dt * 2);
    me.x += (dx / d) * push + Math.sign(dx || -o.x || 1) * push * 0.6;
    me.z += (dz / d) * push;
  }
  return keepIn(me);
}

/** Sitio libre para alguien que llega: el más alejado de los demás. */
export function freeSpot(others) {
  let best = SPOTS[0];
  let far = -1;
  for (const s of SPOTS) {
    const near = Math.min(9, ...others.map((o) => Math.hypot(o.x - s.x, o.z - s.z)));
    if (near > far + 1e-6) [best, far] = [s, near];
  }
  return keepIn({ ...best });
}
/** Sitio de salida del jugador número i. */
export const firstSpot = (i) => keepIn({ ...SPOTS[i % SPOTS.length] });
