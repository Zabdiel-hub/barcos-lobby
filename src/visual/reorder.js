// Ordena los triángulos para que la gráfica aproveche los vértices que acaba de calcular. No cambia la imagen: son los
// mismos triángulos en otro orden (algoritmo «tipsify», de Sander, Nehab y Barczak).
const CACHE = 20; // vértices que la gráfica recuerda

/** index: tres por triángulo · count: vértices. Devuelve un índice nuevo del mismo tipo. */
export function reorder(index, count) {
  const faces = index.length / 3;
  const start = new Uint32Array(count + 1); // triángulos que usan cada vértice, uno detrás de otro
  for (const v of index) start[v + 1]++;
  for (let v = 0; v < count; v++) start[v + 1] += start[v];
  const fill = start.slice();
  const uses = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i++) uses[fill[index[i]]++] = (i / 3) | 0;
  const live = new Uint32Array(count);
  for (let v = 0; v < count; v++) live[v] = start[v + 1] - start[v];
  const stamp = new Int32Array(count);
  const done = new Uint8Array(faces);
  const out = new index.constructor(index.length);
  const recent = []; // por si no queda ningún vecino con triángulos pendientes
  let n = 0;
  let time = CACHE + 1;
  let scan = 0;
  let hub = count ? index[0] : -1;
  while (hub >= 0) {
    const near = [];
    for (let k = start[hub]; k < start[hub + 1]; k++) {
      const face = uses[k];
      if (done[face]) continue;
      done[face] = 1;
      for (let j = 0; j < 3; j++) {
        const v = index[face * 3 + j];
        out[n++] = v;
        near.push(v);
        recent.push(v);
        live[v]--;
        if (time - stamp[v] > CACHE) stamp[v] = time++;
      }
    }
    hub = -1;
    let best = -1;
    for (const v of near) {
      if (!live[v]) continue;
      const age = time - stamp[v];
      const score = age + 2 * live[v] <= CACHE ? age : 0; // el más antiguo que aún estará al terminar su abanico
      if (score > best) {
        best = score;
        hub = v;
      }
    }
    while (hub < 0 && recent.length) {
      const v = recent.pop();
      if (live[v]) hub = v;
    }
    for (; hub < 0 && scan < count; scan++) if (live[scan]) hub = scan;
  }
  return out;
}

/** Ordena una geometría y la devuelve. */
export function reorderGeometry(geometry) {
  const { index } = geometry;
  index.array = reorder(index.array, geometry.attributes.position.count);
  index.needsUpdate = true;
  return geometry;
}
