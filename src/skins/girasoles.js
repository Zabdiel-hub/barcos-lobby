// «Campo de Sol»: girasoles, margaritas y mariposas sobre turquesa. El nido queda en el corazón del girasol del toldo.
import { TAU, bristles, dice, dot, fill, ribbon, sheerLine } from './brush.js';

function petal(c, length, width, [base, mid, tip], random) {
  const bend = (random() - 0.5) * 0.24 * length;
  ribbon(c, (t) => [length * t, bend * t * t], (t) => width * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.75 * (1 - t ** 5), 18);
  const g = c.createLinearGradient(0, 0, length, 0);
  g.addColorStop(0.25, base);
  g.addColorStop(0.6, mid);
  g.addColorStop(1, tip);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = length * 0.011;
  c.strokeStyle = 'rgba(96,42,4,.55)';
  c.stroke();
  c.lineWidth = length * 0.009;
  for (const k of [-0.4, 0, 0.42]) {
    c.strokeStyle = k > 0.1 ? 'rgba(255,244,170,.55)' : 'rgba(170,78,6,.4)';
    c.beginPath();
    c.moveTo(length * 0.36, k * width);
    c.quadraticCurveTo(length * 0.65, k * width * 1.1 + bend * 0.4, length * 0.88, k * width * 0.4 + bend * 0.77);
    c.stroke();
  }
}

export function sunflower(c, x, y, r, random, { core = 0.4, squash = 1, turn = 0 } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(1, squash);
  c.save();
  c.shadowColor = 'rgba(2,30,30,.6)';
  c.shadowBlur = r * 0.3;
  c.shadowOffsetY = r * 0.12;
  dot(c, 0, 0, r * 0.75, '#8a4a08');
  c.restore();
  for (const [n, size, tones, shift] of [
    [19, 1, ['#8f3f03', '#d9790a', '#f2a413'], 0.5],
    [17, 0.93, ['#c25f05', '#ffb30d', '#ffd935'], 0],
  ]) {
    for (let i = 0; i < n; i++) {
      c.save();
      c.rotate(((i + shift + (random() - 0.5) * 0.4) / n) * TAU);
      petal(c, r * size * (0.9 + 0.14 * random()), r * 0.17, tones, random);
      c.restore();
    }
  }
  // Corazón: semillas en espiral.
  const R = r * core;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, '#4c4a12');
  g.addColorStop(0.35, '#2b1406');
  g.addColorStop(0.8, '#48200a');
  g.addColorStop(1, '#6e3209');
  dot(c, 0, 0, R, g);
  const seeds = Math.round(150 + r * 1.6);
  for (let i = 0; i < seeds; i++) {
    const t = Math.sqrt((i + 0.5) / seeds);
    const a = i * 2.39996;
    dot(c, Math.cos(a) * R * t, Math.sin(a) * R * t, R * (0.018 + 0.026 * t), t < 0.34 ? '#a09a35' : t < 0.68 ? (i % 2 ? '#1b0c04' : '#7a3d12') : (i % 3 ? '#e08c1a' : '#7c3a0c'));
  }
  c.restore();
}

function leaf(c, x, y, length, angle, random) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const bend = length * 0.16 * (random() < 0.5 ? -1 : 1);
  const spine = (t) => [length * t, bend * t * t];
  const wide = (t) => length * 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) ** 0.9 * (1 - t ** 4) * Math.sqrt(Math.min(1, t / 0.14));
  ribbon(c, spine, wide);
  const g = c.createLinearGradient(0, -length * 0.3, 0, length * 0.3);
  g.addColorStop(0, random.of(['#6fbe3a', '#4fa83c', '#83c83e']));
  g.addColorStop(1, '#14602f');
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(4,46,26,.75)';
  c.stroke();
  c.strokeStyle = 'rgba(206,238,130,.75)';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(length * 0.5, 0, length * 0.95, bend * 0.9);
  c.stroke();
  c.lineWidth = 0.8;
  for (let i = 1; i < 6; i++) for (const side of [-1, 1]) {
    const [px, py] = spine(i / 7);
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + length * 0.08, py + side * wide(i / 7) * 0.4, px + length * 0.15, py + side * wide(i / 7) * 0.78);
    c.stroke();
  }
  c.restore();
}

function daisy(c, x, y, r, random) {
  c.save();
  c.translate(x, y);
  c.rotate(random() * TAU);
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    ribbon(c, (t) => [r * t, 0], (t) => r * 0.17 * Math.sin(Math.PI * (0.15 + 0.8 * t)), 8);
    c.fillStyle = i % 2 ? '#ffffff' : '#dff1ee';
    c.fill();
  }
  dot(c, 0, 0, r * 0.3, '#f28a12');
  dot(c, -r * 0.07, -r * 0.07, r * 0.15, '#ffc93a');
  c.restore();
}

function butterfly(c, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    for (const [path, color] of [['M0 0C-.15 -.7 .5 -1.350 1 -1.150C1.350 -.85 .85 -.1 0 0Z', '#f4511e'], ['M0 0C-.45 -.05 -1.150 -.35 -1 -.8C-.75 -1.150 -.1 -.65 0 0Z', '#ff8a1f']]) {
      c.save();
      c.scale(r, r);
      const p = new Path2D(path);
      c.fillStyle = color;
      c.fill(p);
      c.lineWidth = 0.11;
      c.strokeStyle = '#1a0d08';
      c.stroke(p);
      c.restore();
    }
    for (const [px, py] of [[0.85, -1.08], [1.03, -0.9], [-0.9, -0.72]]) dot(c, px * r, py * r, r * 0.05, '#fff');
    c.restore();
  }
  ribbon(c, (t) => [r * (0.55 - 1.1 * t), 0], () => r * 0.06, 6);
  c.fillStyle = '#1a0d08';
  c.fill();
  c.restore();
}

/** Follaje al fondo y flores delante. flowers: [x, y, r, achatado]. */
function garden(c, w, h, random, flowers, leaves) {
  for (let i = 0; i < leaves; i++) leaf(c, random() * w, random.between(h * 0.45, h), random.between(60, 120), random.between(-2.7, -0.4), random);
  for (const [x, y, r] of flowers) for (let i = 0; i < 4; i++) leaf(c, x, y, r * 1.45, random() * TAU, random);
  for (const [x, y, r, squash = 1] of flowers) sunflower(c, x, y, r, random, { squash, turn: random() * TAU });
}

export default {
  id: 'girasoles', name: 'Campo de Sol',
  idea: 'Girasoles, margaritas y mariposas sobre turquesa; el nido del pelícano es el corazón de un girasol gigante.',
  lightName: 'dorada',
  light: [1, 0.68, 0.12],
  lamp: { metal: '#2f7d3a', glass: '#ffa800' },
  colors: { hullBlue: '#0f7f86', hullCream: '#ffc21f', interior: '#17807f', bench: '#e8920f', gunwale: '#f39a12', canopy: '#ffc21f', valance: '#2f7f35', tarp: '#17706c', post: '#4f8f2e', rope: '#f2c230', buoy: '#e2461c' },
  paint: {
    hull(c, w, h, hull) {
      const random = dice(4021);
      fill(c, w, h, [[0, '#5fd8d2'], [0.42, '#16a5a8'], [0.75, '#0b6a70'], [1, '#07424a']]);
      bristles(c, w, h, 1400, random, { alpha: 0.07 });
      garden(c, w, h, random, [
        [70, 312, 92], [262, 338, 78], [420, 290, 88], [610, 334, 84], [790, 296, 94], [985, 330, 82], [1160, 290, 98], [1345, 322, 88], [1520, 262, 112], [1712, 236, 98], [1862, 170, 74],
      ], 60);
      for (const [x, y, r] of [[165, 268, 22], [345, 380, 24], [520, 372, 20], [700, 262, 20], [890, 378, 24], [1070, 252, 19], [1252, 392, 25], [1430, 246, 20], [1620, 356, 25], [1795, 318, 22]]) daisy(c, x, y, r, random);
      butterfly(c, 1622, 128, 23, -0.5);
      butterfly(c, 1068, 380, 20, 0.4);
      butterfly(c, 520, 246, 18, -0.7);
      sheerLine(c, hull, 24, 5, '#fff2b0');
    },
    transom(c, w, h) {
      const random = dice(77);
      fill(c, w, h, [[0, '#4bcac6'], [1, '#0a5c62']]);
      bristles(c, w, h, 260, random);
      garden(c, w, h, random, [[280, 250, 62], [140, 278, 92], [420, 278, 92]], 14); // el timón tapa el centro
      daisy(c, 226, 372, 19, random);
      daisy(c, 334, 372, 19, random);
    },
    canopy(c, w, h) {
      const random = dice(911);
      fill(c, w, h, [[0, '#23b3b3'], [0.5, '#4fd0c8'], [1, '#23b3b3']]);
      bristles(c, w, h, 900, random, { alpha: 0.06, length: 220 });
      for (const [x, y, a] of [[850, 60, 3.6], [850, 560, 2.6], [1310, 60, -0.8], [1310, 560, 0.8], [800, 310, 3.1]]) leaf(c, x, y, 190, a, random);
      garden(c, w, h, random, [[150, 150, 120], [160, 470, 125], [420, 310, 140], [590, 110, 92], [600, 520, 95]], 0);
      sunflower(c, 1080, 310, 330, random, { core: 0.42 });
      for (const [x, y, r] of [[300, 80, 34], [310, 545, 36], [30, 310, 34], [735, 60, 30], [738, 562, 30]]) daisy(c, x, y, r, random);
      butterfly(c, 285, 300, 40, 0.3);
      butterfly(c, 730, 440, 34, -0.8);
    },
    valance(c, w, h) { // pétalos: seis por lado
      const random = dice(5);
      fill(c, w, h, [[0, '#0f7f3c'], [1, '#0a5a2c']]);
      for (const [from, width] of [[0, 1360], [1360, 620]]) for (let i = 0; i < 12; i++) {
        c.save();
        c.translate(from + ((i + 0.5) * width) / 12, -14);
        c.rotate(Math.PI / 2);
        petal(c, 112, width / 21, ['#d06a06', '#ffb30d', '#ffe04a'], random);
        c.restore();
      }
    },
    rail(c, w, h) {
      fill(c, w, h, [[0, '#ffb41c'], [1, '#e87d0c']]);
      for (let x = 20; x < w; x += 48) dot(c, x, h / 2, 7, '#7a2f06');
    },
  },
};
