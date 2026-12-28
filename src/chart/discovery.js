// Lo que el jugador ha visto de la bahía. Una casilla por cada 55 m reales; se guarda en este navegador.
const KEY = 'pesca.mapa';
const CELL = 2.5;          // unidades del juego
export const SIGHT = 20;   // unidades que se descubren alrededor del barco: unos 440 m reales

/** relief: forma de la bahía · limits: barreras fijas en unidades del juego, [[ax, az], [bx, bz]] · storage: como localStorage. */
export function createDiscovery(relief, limits, storage) {
  const { bounds } = relief;
  const W = Math.ceil(bounds.width / CELL);
  const H = Math.ceil(bounds.depth / CELL);
  const seen = new Uint8Array(W * H);
  const center = (i) => [bounds.x + ((i % W) + 0.5) * CELL, bounds.z + (Math.floor(i / W) + 0.5) * CELL];
  const index = (x, z) => {
    const i = Math.floor((x - bounds.x) / CELL);
    const j = Math.floor((z - bounds.z) / CELL);
    return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
  };

  try { // un bit por casilla, en base64
    const [size, text] = (storage.getItem(KEY) ?? '').split(':');
    if (size === `${W}x${H}`) {
      const bytes = atob(text);
      for (let i = 0; i < seen.length; i++) seen[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
    }
  } catch { /* sin guardado, o estropeado: se empieza de nuevo */ }

  // Agua a la que se puede llegar: es lo que cuenta para el porcentaje.
  const reachable = new Uint8Array(W * H);
  const cuts = ([ax, az], [bx, bz], p, q) => {
    const side = (x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
    const other = (x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
    return side(...p) * side(...q) < 0 && other(ax, az) * other(bx, bz) < 0;
  };
  const queue = [index(0, 0)];
  let total = 0;
  while (queue.length) {
    const i = queue.pop();
    if (reachable[i]) continue;
    const p = center(i);
    if (relief.shore(...p) > -0.4) continue;
    reachable[i] = 1;
    total++;
    const steps = [[i % W > 0, -1], [i % W < W - 1, 1], [i >= W, -W], [i < W * (H - 1), W]];
    for (const [ok, d] of steps) if (ok && !reachable[i + d] && !limits.some(([a, b]) => cuts(a, b, p, center(i + d)))) queue.push(i + d);
  }
  let known = 0;
  for (let i = 0; i < seen.length; i++) known += seen[i] & reachable[i];

  let last = null;
  let dirty = false;
  function save() {
    if (!dirty) return;
    dirty = false;
    let bytes = '';
    for (let i = 0; i < seen.length; i += 8) {
      let b = 0;
      for (let k = 0; k < 8; k++) b |= (seen[i + k] ?? 0) << k;
      bytes += String.fromCharCode(b);
    }
    try { storage.setItem(KEY, `${W}x${H}:${btoa(bytes)}`); } catch { /* sin almacenamiento */ }
  }

  return {
    cell: CELL, columns: W, rows: H, seen,
    /** 0..1 de la bahía navegable. */
    get share() { return known / total; },
    isSeen: (x, z) => seen[index(x, z)] === 1,
    save,
    /** Descubre lo que rodea al barco. Barato: solo trabaja si se ha movido. */
    look(x, z) {
      if (last && Math.hypot(x - last[0], z - last[1]) < 1) return;
      last = [x, z];
      const r = Math.ceil(SIGHT / CELL);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const o = index(x + i * CELL, z + j * CELL);
        if (o < 0 || seen[o]) continue;
        const [cx, cz] = center(o);
        if (Math.hypot(cx - x, cz - z) > SIGHT) continue;
        seen[o] = 1;
        known += reachable[o];
        dirty = true;
      }
    },
  };
}
