// «Canto de Ballenas»: jorobadas del Golfo Dulce con su cría, rayos de luz y la red de burbujas con la que cazan.
import { TAU, bristles, dice, dot, fill, ribbon, sheerLine } from './brush.js';

const between = (a, b, t) => a + (b - a) * t;
/** Curva suave que pasa por unos puntos. */
function through(path, points, start = true) {
  if (start) path.moveTo(...points[0]);
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    path.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
}
const shape = (...runs) => {
  const path = new Path2D();
  runs.forEach((points, i) => through(path, points, i === 0));
  path.closePath();
  return path;
};

function bubble(c, x, y, r) {
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.6, 'rgba(150,235,255,.16)');
  g.addColorStop(1, 'rgba(215,250,255,.8)');
  dot(c, x, y, r, g);
  dot(c, x - r * 0.35, y - r * 0.38, r * 0.2, '#ffffff');
}
/** Rayos de sol que bajan desde la superficie. */
function rays(c, w, h, random, count, lean) {
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const x = ((i + random()) / count) * w * 1.1;
    const wide = random.between(14, 52);
    const g = c.createLinearGradient(0, 120, 0, h * 0.86);
    g.addColorStop(0, `rgba(190,255,240,${random.between(0.08, 0.22).toFixed(2)})`);
    g.addColorStop(1, 'rgba(120,230,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + wide, 0);
    c.lineTo(x + wide * 2.4 - lean, h);
    c.lineTo(x - wide * 0.6 - lean, h);
    c.fill();
  }
  c.restore();
}
/** Ondas del canto: arcos que salen de la cabeza. */
function song(c, x, y, r, turn, count) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (let i = 0; i < count; i++) {
    c.beginPath();
    c.arc(0, 0, r * (1 + i * 0.42), -0.5, 0.5);
    c.lineWidth = r * (0.12 - i * 0.012);
    c.strokeStyle = `rgba(255,214,120,${(0.95 - i * 0.17).toFixed(2)})`;
    c.stroke();
  }
  c.restore();
}

/** Jorobada de perfil que nada hacia +x. long: mm · bend: cuánto arquea el cuerpo. */
function humpback(c, x, y, long, turn, bend, random, calf = false) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const at = (u, v) => [(u - 0.55) * long, (v + bend * (u - 0.55) ** 2) * long];
  const run = (list) => list.map(([u, v]) => at(u, v));
  const back = run([[0.05, -0.012], [0.16, -0.028], [0.27, -0.06], [0.335, -0.098], [0.365, -0.092], [0.46, -0.118], [0.6, -0.13], [0.72, -0.118], [0.8, -0.096], [0.9, -0.066], [0.98, -0.022], [1, 0.004]]);
  const belly = run([[1, 0.004], [0.975, 0.038], [0.9, 0.078], [0.8, 0.108], [0.68, 0.12], [0.54, 0.106], [0.4, 0.072], [0.26, 0.036], [0.14, 0.016], [0.05, 0.01]]);
  const body = shape(back, belly);
  const tones = calf ? ['#9fcfe4', '#4d8db8', '#1f527f'] : ['#79b4d6', '#2f6d9f', '#123a66'];

  // Cola: dos lóbulos en escorzo, con el borde de atrás ondulado.
  const fluke = (up) => {
    const lobe = shape(run([[0.085, 0], [0.03, up * 0.05], [-0.055, up * 0.128], [-0.115, up * 0.158]]), run([[-0.115, up * 0.158], [-0.098, up * 0.11], [-0.072, up * 0.082], [-0.07, up * 0.052], [-0.036, up * 0.03], [-0.03, 0], [0.085, 0]]));
    const g = c.createLinearGradient(...at(0.06, 0), ...at(-0.1, up * 0.15));
    g.addColorStop(0, tones[1]);
    g.addColorStop(1, up < 0 ? tones[0] : tones[2]);
    c.fillStyle = g;
    c.fill(lobe);
    c.lineWidth = long * 0.005;
    c.strokeStyle = 'rgba(205,244,255,.7)';
    c.stroke(lobe);
  };
  // Aleta larguísima, blanca, con nudos en el borde de delante.
  const fin = (near) => {
    const [du, dv, k] = near ? [0, 0, 1] : [0.05, -0.035, 0.8];
    const spot = (u, v) => at(0.7 + du + (u - 0.7) * k, 0.07 + dv + (v - 0.07) * k);
    const lead = Array.from({ length: 19 }, (_, i) => {
      const t = i / 18;
      return spot(0.735 - 0.12 * t - 0.17 * t * t, 0.07 + 0.255 * t - 0.055 * t * t + (i % 2 ? 0.0065 : -0.002) * (1 - t * 0.5));
    });
    const trail = [spot(0.445, 0.27), spot(0.51, 0.215), spot(0.575, 0.15), spot(0.645, 0.075)];
    const path = shape(lead, trail);
    const g = c.createLinearGradient(...spot(0.7, 0.07), ...spot(0.45, 0.28));
    g.addColorStop(0, near ? '#b9d9e6' : tones[1]);
    g.addColorStop(0.35, near ? '#f4fbff' : '#6f9fbe');
    g.addColorStop(1, near ? '#d5edf5' : '#8fb8d0');
    c.fillStyle = g;
    if (near) {
      c.shadowColor = 'rgba(2,16,40,.55)';
      c.shadowBlur = long * 0.04;
      c.shadowOffsetY = long * 0.02;
    }
    c.fill(path);
    c.shadowColor = 'transparent';
    c.lineWidth = long * 0.004;
    c.strokeStyle = 'rgba(12,37,71,.6)';
    c.stroke(path);
  };
  fin(false);
  fluke(-1);
  c.save(); // halo que la separa del agua
  c.shadowColor = 'rgba(120,240,255,.75)';
  c.shadowBlur = long * 0.05;
  const g = c.createLinearGradient(0, -0.13 * long, 0, 0.12 * long);
  g.addColorStop(0, tones[0]);
  g.addColorStop(0.42, tones[1]);
  g.addColorStop(1, tones[2]);
  c.fillStyle = g;
  c.fill(body);
  c.restore();
  fluke(1);

  c.save();
  c.clip(body);
  // Garganta y vientre claros, con sus surcos.
  const throat = shape(run([[1.01, 0.012], [0.92, 0.03], [0.82, 0.05], [0.7, 0.06], [0.55, 0.08], [0.3, 0.05]]), run([[0.3, 0.05], [0.5, 0.17], [0.8, 0.17], [1.02, 0.09], [1.01, 0.012]]));
  const pale = c.createLinearGradient(...at(0.7, 0.03), ...at(0.7, 0.13));
  pale.addColorStop(0, '#9cc6d8');
  pale.addColorStop(1, '#f2fbff');
  c.fillStyle = pale;
  c.fill(throat);
  for (let i = 0; i < 11; i++) {
    const v = i / 10;
    const line = new Path2D();
    through(line, run([[0.985 - 0.03 * v, 0.02 + 0.03 * v], [0.88, 0.043 + 0.055 * v], [0.76, 0.06 + 0.06 * v], [0.62, 0.071 + 0.046 * v], [0.47 + 0.05 * v, 0.079 + 0.02 * v]]));
    c.lineWidth = long * 0.0042;
    c.strokeStyle = 'rgba(22,66,104,.62)';
    c.stroke(line);
  }
  // Luz ondulada sobre el lomo.
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 46; i++) {
    const u = random.between(0.1, 0.95);
    const v = random.between(-0.13, -0.035);
    c.beginPath();
    c.moveTo(...at(u, v));
    c.quadraticCurveTo(...at(u + 0.03, v + random.between(-0.02, 0.02)), ...at(u + 0.065, v + random.between(-0.006, 0.006)));
    c.lineWidth = long * random.between(0.002, 0.006);
    c.strokeStyle = `rgba(150,240,255,${random.between(0.14, 0.42).toFixed(2)})`;
    c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 26; i++) dot(c, ...at(random.between(0.2, 0.9), random.between(-0.09, 0.03)), long * random.between(0.0014, 0.0036), 'rgba(225,246,255,.55)'); // marcas
  // Lomo a contraluz.
  const edge = new Path2D();
  through(edge, back.slice(2));
  c.lineWidth = long * 0.014;
  c.strokeStyle = 'rgba(190,250,255,.8)';
  c.stroke(edge);
  c.restore();

  // Boca, ojo y nudos de la cabeza.
  const mouth = new Path2D();
  through(mouth, run([[0.995, 0.006], [0.94, 0.004], [0.88, 0.014], [0.835, 0.036], [0.815, 0.05]]));
  c.lineWidth = long * 0.006;
  c.strokeStyle = '#071a33';
  c.stroke(mouth);
  const [ex, ey] = at(0.808, 0.022);
  dot(c, ex, ey, long * 0.0105, '#a9cfe0');
  dot(c, ex, ey, long * 0.0078, '#04101f');
  dot(c, ex + long * 0.002, ey - long * 0.0028, long * 0.0026, '#ffffff');
  for (const [u, v] of [[0.97, -0.018], [0.94, -0.032], [0.91, -0.045], [0.88, -0.056], [0.95, -0.012], [0.91, -0.02], [0.87, -0.03], [0.955, 0.022], [0.92, 0.03]]) {
    dot(c, ...at(u, v), long * 0.0062, tones[2]);
    dot(c, ...at(u + 0.001, v - 0.002), long * 0.0042, '#8fc4dc');
  }
  fin(true);
  c.restore();
}

/** Cola levantada, vista desde atrás. wide: mm de punta a punta. */
function tail(c, x, y, wide, foot = 0.42) {
  c.save();
  c.translate(x, y);
  const k = wide / 2;
  const half = (s) => {
    const p = ([a, b]) => [s * a * k, b * k];
    const lobe = shape(
      [[0, -0.36], [0.05, -0.42], [0.2, -0.5], [0.33, -0.48], [0.46, -0.56], [0.6, -0.53], [0.74, -0.6], [0.88, -0.56], [1, -0.62]].map(p),
      [[1, -0.62], [0.93, -0.42], [0.74, -0.24], [0.46, -0.13], [0.2, -0.04], [0.1, foot * 0.45], [0.13, foot], [0, foot]].map(p),
    );
    const g = c.createLinearGradient(0, -0.6 * k, s * 0.5 * k, 0.1 * k);
    g.addColorStop(0, '#4f93bf');
    g.addColorStop(0.5, '#1c4a78');
    g.addColorStop(1, '#0b2141');
    c.fillStyle = g;
    c.fill(lobe);
    c.save();
    c.clip(lobe);
    // Dibujo blanco de la cola: cada ballena tiene el suyo.
    c.fillStyle = 'rgba(238,250,255,.94)';
    c.fill(shape([[0.2, -0.38], [0.4, -0.42], [0.62, -0.43], [0.84, -0.5]].map(p), [[0.84, -0.5], [0.72, -0.31], [0.5, -0.22], [0.27, -0.17], [0.2, -0.38]].map(p)));
    c.lineWidth = k * 0.012;
    c.strokeStyle = 'rgba(20,62,100,.55)';
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(...p([0.12 + i * 0.03, -0.1 - i * 0.012]));
      c.quadraticCurveTo(...p([0.3 + i * 0.09, -0.24 - i * 0.015]), ...p([0.34 + i * 0.12, -0.46 - i * 0.015]));
      c.stroke();
    }
    c.restore();
    c.lineWidth = k * 0.022;
    c.strokeStyle = '#bdf4ff';
    c.stroke(lobe);
  };
  half(-1);
  half(1);
  c.restore();
}

/** Ballena desde arriba, con las aletas abiertas, que nada hacia +x. */
function above(c, x, y, long, turn, random) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.shadowColor = 'rgba(1,14,38,.6)';
  c.shadowBlur = long * 0.05;
  c.shadowOffsetX = -long * 0.02;
  c.shadowOffsetY = long * 0.03;
  for (const s of [-1, 1]) {
    const p = ([u, v]) => [(u - 0.5) * long, s * v * long];
    const lead = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      return p([0.73 - 0.05 * t - 0.2 * t * t, 0.07 + 0.29 * t + (i % 2 ? 0.006 : -0.002)]);
    });
    const fin = shape(lead, [[0.47, 0.35], [0.54, 0.25], [0.6, 0.15], [0.63, 0.07]].map(p));
    const g = c.createLinearGradient(...p([0.7, 0.08]), ...p([0.48, 0.36]));
    g.addColorStop(0, '#2a6592');
    g.addColorStop(0.3, '#e6f6fc');
    g.addColorStop(1, '#bfe2ee');
    c.fillStyle = g;
    c.fill(fin);
    const lobe = shape([[0.09, 0], [0.05, 0.05], [-0.01, 0.12], [-0.05, 0.17]].map(p), [[-0.05, 0.17], [-0.045, 0.1], [-0.02, 0.06], [0.005, 0.0], [0.09, 0]].map(p));
    c.fillStyle = '#1c4a78';
    c.fill(lobe);
  }
  const side = [[0.02, 0.012], [0.15, 0.028], [0.35, 0.068], [0.55, 0.1], [0.7, 0.104], [0.82, 0.088], [0.93, 0.058], [1, 0.012]];
  const body = shape(side.map(([u, v]) => [(u - 0.5) * long, v * long]), [...side].reverse().map(([u, v]) => [(u - 0.5) * long, -v * long]));
  const g = c.createLinearGradient(0, -0.1 * long, 0, 0.1 * long);
  g.addColorStop(0, '#15395f');
  g.addColorStop(0.45, '#4488b4');
  g.addColorStop(1, '#0d2849');
  c.fillStyle = g;
  c.fill(body);
  c.shadowColor = 'transparent';
  c.save();
  c.clip(body);
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 80; i++) { // red de luz del agua
    const u = random.between(-0.5, 0.45) * long;
    const v = random.between(-0.09, 0.09) * long;
    c.beginPath();
    c.moveTo(u, v);
    c.quadraticCurveTo(u + 0.03 * long, v + random.between(-0.03, 0.03) * long, u + 0.07 * long, v + random.between(-0.02, 0.02) * long);
    c.lineWidth = long * random.between(0.002, 0.006);
    c.strokeStyle = `rgba(140,238,255,${random.between(0.12, 0.4).toFixed(2)})`;
    c.stroke();
  }
  c.restore();
  c.lineWidth = long * 0.006;
  c.strokeStyle = 'rgba(190,250,255,.75)';
  c.stroke(body);
  for (const s of [-1, 1]) { // respiradero y nudos
    c.beginPath();
    c.ellipse(0.21 * long, s * 0.008 * long, 0.014 * long, 0.004 * long, s * 0.3, 0, TAU);
    c.fillStyle = '#061730';
    c.fill();
    for (const [u, v] of [[0.3, 0.05], [0.35, 0.045], [0.4, 0.035], [0.45, 0.02]]) dot(c, u * long, s * v * long, 0.0055 * long, '#a5d6e8');
  }
  for (const u of [0.28, 0.33, 0.38, 0.43]) dot(c, u * long, 0, 0.0055 * long, '#a5d6e8');
  c.restore();
}

export default {
  id: 'ballenas', name: 'Canto de Ballenas',
  idea: 'Jorobadas con su cría entre rayos de sol, como las que llegan cada año al Golfo Dulce.',
  lightName: 'azul mar',
  light: [0.2, 0.62, 1],
  lamp: { metal: '#f0b64a', glass: '#0a7dff' },
  colors: { hullBlue: '#0b2f66', hullCream: '#ffd277', interior: '#12617f', bench: '#f0b64a', gunwale: '#ffc65c', canopy: '#0e5a94', valance: '#ffc65c', tarp: '#0c4a80', post: '#e9f6fa', rope: '#ffd277', buoy: '#ff7a4d' },
  paint: {
    hull(c, w, h, hull) {
      const random = dice(1207);
      fill(c, w, h, [[0, '#3fe0d8'], [0.4, '#1cbcd9'], [0.6, '#1286c6'], [0.78, '#0a4a94'], [1, '#07204f']]);
      rays(c, w, h, random, 22, 130);
      bristles(c, w, h, 1100, random, { alpha: 0.045, angle: 0.04 });
      for (let i = 0; i < 90; i++) { // corrientes
        const x = random() * w;
        const y = random.between(200, 520);
        const l = random.between(60, 220);
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + l * 0.3, y - 9, x + l * 0.7, y + 9, x + l, y);
        c.lineWidth = random.between(0.8, 2.6);
        c.strokeStyle = `rgba(170,250,255,${random.between(0.1, 0.3).toFixed(2)})`;
        c.stroke();
      }
      humpback(c, 318, 306, 490, 0.02, 0.1, random);
      humpback(c, 1262, 303, 650, -0.06, -0.12, random);
      humpback(c, 742, 318, 250, -0.14, -0.1, random, true);
      song(c, 1610, 250, 40, -0.12, 4);
      for (let i = 0; i < 80; i++) {
        const t = random();
        const x = between(620, 1840, t);
        bubble(c, x, random.between(hull.top(x) + 34, 430), random.between(1.6, 7.5) * (random() < 0.12 ? 1.7 : 1));
      }
      sheerLine(c, hull, 20, 17, '#0a3f86');
      sheerLine(c, hull, 20, 9, '#ffc65c');
    },
    transom(c, w, h) {
      const random = dice(61);
      fill(c, w, h, [[0, '#ffd277'], [0.3, '#ff9a62'], [0.47, '#f4727a'], [0.5, '#1597c4'], [1, '#07305f']]); // atardecer
      bristles(c, w, h, 240, random, { alpha: 0.05 });
      tail(c, 280, 292, 410, 0.36); // el timón tapa el centro: ahí va el tronco de la cola
      for (let i = 0; i < 90; i++) dot(c, 280 + (random() + random() - 1) * 210, 336 + random.between(-16, 12), random.between(1.5, 6), 'rgba(240,252,255,.85)');
    },
    canopy(c, w, h) {
      const random = dice(332);
      fill(c, w, h, [[0, '#0a4c96'], [0.5, '#129fce'], [1, '#0a4c96']]);
      c.save(); // malla de luz del fondo
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 520; i++) {
        const [x, y, r] = [random() * w, random() * h, random.between(12, 34)];
        const a = random() * TAU;
        c.beginPath();
        c.arc(x, y, r, a, a + random.between(0.8, 2.2));
        c.lineWidth = random.between(1, 3.2);
        c.strokeStyle = `rgba(150,245,255,${random.between(0.08, 0.26).toFixed(2)})`;
        c.stroke();
      }
      c.restore();
      bristles(c, w, h, 700, random, { alpha: 0.04, length: 200 });
      const [cx, cy] = [1080, 310]; // red de burbujas alrededor del nido
      const g = c.createRadialGradient(cx, cy, 90, cx, cy, 290);
      g.addColorStop(0, 'rgba(180,255,250,.75)');
      g.addColorStop(1, 'rgba(120,240,255,0)');
      dot(c, cx, cy, 290, g);
      for (let i = 0; i < 230; i++) {
        const t = i / 229;
        const a = t * TAU * 2.1 + 2.6;
        const r = 165 + 110 * t + random.between(-9, 9);
        bubble(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, random.between(3, 11));
      }
      above(c, 440, 288, 700, 0.05, random);
      above(c, 330, 520, 290, -0.12, random);
      for (let i = 0; i < 40; i++) bubble(c, random() * 780, random() * h, random.between(1.6, 5));
    },
    valance(c, w, h) { // olas con espuma
      fill(c, w, h, [[0, '#ffd277'], [1, '#ff9a62']]);
      for (const [y, size, color, foam] of [[34, 1, '#19b9d8', '#e9fdff'], [56, 1, '#0c6cb4', '#a8efff']]) for (const [from, width, count] of [[0, 1360, 22], [1360, 620, 10]]) {
        const step = width / count;
        const wave = new Path2D();
        wave.moveTo(from, 130);
        for (let i = 0; i < count; i++) {
          const x = from + i * step;
          wave.lineTo(x, y + 16);
          wave.bezierCurveTo(x + step * 0.35, y + 14, x + step * 0.4, y - 16 * size, x + step * 0.72, y - 14 * size);
          wave.bezierCurveTo(x + step * 0.95, y - 12, x + step * 0.92, y + 6, x + step * 0.74, y + 3);
          wave.bezierCurveTo(x + step * 0.8, y + 14, x + step * 0.92, y + 16, x + step, y + 16);
        }
        wave.lineTo(from + width, 130);
        c.fillStyle = color;
        c.fill(wave);
        c.lineWidth = 3.4;
        c.strokeStyle = foam;
        c.stroke(wave);
      }
    },
    rail(c, w, h) {
      fill(c, w, h, [[0, '#ffc65c'], [1, '#ffb040']], true);
      for (let x = 0; x < w; x += 26) {
        ribbon(c, (t) => [x + 26 * t, h / 2 + 5 * Math.sin(t * TAU)], () => 2.2, 16);
        c.fillStyle = '#0b4f8f';
        c.fill();
      }
    },
  },
};
