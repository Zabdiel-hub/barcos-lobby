// Pinceles compartidos por los diseños. Azar con semilla: cada skin sale siempre igual.
export const TAU = Math.PI * 2;
export function dice(seed) {
  let s = seed;
  const roll = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return Object.assign(roll, { of: (list) => list[Math.floor(roll() * list.length)], between: (a, b) => a + (b - a) * roll() });
}

export function fill(c, w, h, stops, across = false) {
  const g = across ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, 0, 0, h);
  stops.forEach(([t, color]) => g.addColorStop(t, color));
  c.fillStyle = g;
  c.fillRect(-20, -20, w + 40, h + 40);
}

/** Cinta de ancho variable alrededor de una línea. spine(t) -> [x, y] · width(t): medio ancho. */
export function ribbon(c, spine, width, n = 28) {
  const left = [];
  const right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = spine(t);
    const [ax, ay] = spine(Math.max(0, t - 0.01));
    const [bx, by] = spine(Math.min(1, t + 0.01));
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const w = width(t);
    left.push([x - ((by - ay) / d) * w, y + ((bx - ax) / d) * w]);
    right.unshift([x + ((by - ay) / d) * w, y - ((bx - ax) / d) * w]);
  }
  c.beginPath();
  [...left, ...right].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** Cerdas del pincel: rayas finas del mismo tono, más claras y más oscuras. */
export function bristles(c, w, h, count, random, { angle = 0, alpha = 0.06, length = 160 } = {}) {
  c.save();
  c.lineWidth = 0.9;
  for (let i = 0; i < count; i++) {
    const x = random() * w;
    const y = random() * h;
    const l = length * (0.3 + random());
    const a = angle + (random() - 0.5) * 0.12;
    c.strokeStyle = random() < 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.3})`;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + (random() - 0.5) * 5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  c.restore();
}

/** Línea paralela a la borda, `drop` mm por debajo. */
export function sheerLine(c, hull, drop, w, color) {
  c.beginPath();
  for (let x = -10; x <= 1960; x += 10) c.lineTo(x, hull.top(x) + drop);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
export function dot(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
