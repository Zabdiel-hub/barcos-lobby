// Curvas de nivel de una rejilla (marching squares). Devuelve lazos cerrados con el lado alto a la izquierda.
// Aristas de cada celda: 0 arriba, 1 derecha, 2 abajo, 3 izquierda. Cada caso dice de cuál a cuál va el trazo.
const CASES = [
  [], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2],
  [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], [],
];

/** data: W x H valores por filas. El borde cuenta como bajo, para que todos los lazos se cierren. */
export function contours(data, W, H, level) {
  const n = W * H;
  const at = (i, j) => (i <= 0 || j <= 0 || i >= W - 1 || j >= H - 1 ? Math.min(data[j * W + i], level - 1e-3) : data[j * W + i]);
  const next = new Int32Array(n * 2).fill(-1); // arista horizontal: j*W+i · vertical: n + j*W+i
  const starts = [];
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const code = (at(i, j) >= level ? 1 : 0) + (at(i + 1, j) >= level ? 2 : 0) + (at(i + 1, j + 1) >= level ? 4 : 0) + (at(i, j + 1) >= level ? 8 : 0);
    const way = CASES[code];
    if (!way.length) continue;
    const o = j * W + i;
    const edge = [o, n + o + 1, o + W, n + o];
    for (let k = 0; k < way.length; k += 2) {
      next[edge[way[k]]] = edge[way[k + 1]];
      starts.push(edge[way[k]]);
    }
  }
  const loops = [];
  for (const first of starts) {
    if (next[first] < 0) continue;
    const loop = [];
    for (let e = first; next[e] >= 0;) {
      const down = e >= n;
      const i = (e % n) % W;
      const j = Math.floor((e % n) / W);
      const a = at(i, j);
      const b = down ? at(i, j + 1) : at(i + 1, j);
      const t = (level - a) / (b - a);
      loop.push(down ? i : i + t, down ? j + t : j);
      const to = next[e];
      next[e] = -1;
      e = to;
    }
    loops.push(loop);
  }
  return loops;
}

/** Quita los puntos que no cambian la forma más de `tolerance` (Douglas-Peucker). Menos trazo, misma medida. */
export function simplify(loop, tolerance) {
  const n = loop.length / 2;
  const keep = new Uint8Array(n);
  let far = 0; // en un lazo cerrado, los extremos son el inicio y su punto más lejano
  for (let i = 1, best = 0; i < n; i++) {
    const d = Math.hypot(loop[i * 2] - loop[0], loop[i * 2 + 1] - loop[1]);
    if (d > best) [best, far] = [d, i];
  }
  keep[0] = keep[far] = 1;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = loop[a * 2];
    const ay = loop[a * 2 + 1];
    const dx = loop[(b % n) * 2] - ax;
    const dy = loop[(b % n) * 2 + 1] - ay;
    const long = dx * dx + dy * dy || 1;
    let worst = tolerance * tolerance; // distancias al cuadrado: sin raíz va varias veces más rápido
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = loop[i * 2] - ax;
      const py = loop[i * 2 + 1] - ay;
      const t = Math.min(1, Math.max(0, (px * dx + py * dy) / long));
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > worst) [worst, at] = [d, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return loop.filter((_, k) => keep[k >> 1]);
}
