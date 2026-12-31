// «Marea de Medusas»: la noche en que brilla el Golfo Dulce. Medusas y plancton de neón sobre violeta.
import { TAU, bristles, dice, dot, fill, ribbon, sheerLine } from './brush.js';

const GLOW = [['#ff4fd0', '#ffd0f4'], ['#23e6ff', '#d6fbff'], ['#a266ff', '#eadcff'], ['#38ffc4', '#dcfff3'], ['#ff7a5c', '#ffe3d2']];

function halo(c, x, y, r, color, power = 0.5) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  const hex = (a) => color + Math.round(a * 255).toString(16).padStart(2, '0');
  g.addColorStop(0, hex(power));
  g.addColorStop(0.45, hex(power * 0.32));
  g.addColorStop(1, hex(0));
  dot(c, x, y, r, g);
}

/** Medusa que nada hacia arriba (-y); r = radio de la campana. */
function jelly(c, x, y, r, turn, [color, pale], random, reach = 3.2) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  halo(c, 0, 0, r * 2.3, color, 0.42);
  // Tentáculos: hilos finos que brillan.
  c.shadowColor = color;
  for (let i = 0; i < 13; i++) {
    const u = (i / 12) * 2 - 1;
    const length = r * reach * random.between(0.65, 1.1);
    const phase = random() * TAU;
    const wave = r * random.between(0.1, 0.24);
    c.beginPath();
    for (let k = 0; k <= 40; k++) {
      const t = k / 40;
      c.lineTo(u * r * (0.88 - 0.25 * t) + wave * t * Math.sin(phase + t * 9), r * 0.2 + length * t);
    }
    const g = c.createLinearGradient(0, r * 0.2, 0, length);
    g.addColorStop(0, pale);
    g.addColorStop(0.5, color);
    g.addColorStop(1, color + '00');
    c.strokeStyle = g;
    c.shadowBlur = 14;
    c.lineWidth = r * 0.03;
    c.stroke();
  }
  // Brazos con volantes.
  c.shadowBlur = 10;
  for (let i = 0; i < 4; i++) {
    const u = (i - 1.5) * 0.24;
    const phase = random() * TAU;
    const length = r * reach * 0.62 * random.between(0.8, 1.1);
    ribbon(c, (t) => [u * r + r * 0.17 * t * Math.sin(phase + t * 7), r * 0.1 + length * t], (t) => r * (0.13 * (1 - t) + 0.045 * Math.abs(Math.sin(t * 24 + phase)) * (1 - t * 0.6)), 60);
    const g = c.createLinearGradient(0, 0, 0, length);
    g.addColorStop(0, pale + 'dd');
    g.addColorStop(0.6, color + '99');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fill();
  }
  // Campana.
  const bell = new Path2D();
  bell.moveTo(-r, r * 0.12);
  bell.bezierCurveTo(-r * 1.05, -r * 0.95, -r * 0.45, -r * 1.12, 0, -r * 1.12);
  bell.bezierCurveTo(r * 0.45, -r * 1.12, r * 1.05, -r * 0.95, r, r * 0.12);
  for (let i = 0; i < 8; i++) {
    const a = r - (i * r) / 4;
    bell.quadraticCurveTo(a - r / 8, r * 0.36, a - r / 4, r * 0.12);
  }
  c.shadowBlur = 22;
  const g = c.createRadialGradient(-r * 0.2, -r * 0.55, r * 0.08, 0, -r * 0.25, r * 1.25);
  g.addColorStop(0, pale);
  g.addColorStop(0.35, color);
  g.addColorStop(0.8, color + 'b0');
  g.addColorStop(1, pale);
  c.fillStyle = g;
  c.fill(bell);
  c.shadowBlur = 0;
  c.lineWidth = r * 0.045;
  c.strokeStyle = pale;
  c.stroke(bell);
  c.save();
  c.clip(bell);
  c.lineWidth = r * 0.022;
  c.strokeStyle = pale + 'aa';
  for (let i = -3; i <= 3; i++) { // nervios
    c.beginPath();
    c.moveTo(0, -r * 1.12);
    c.quadraticCurveTo(i * r * 0.36, -r * 0.7, i * r * 0.29, r * 0.3);
    c.stroke();
  }
  for (const side of [-1, 1]) for (const k of [0.24, 0.52]) { // órganos en herradura
    c.beginPath();
    c.ellipse(side * r * k * 0.95, -r * 0.42 + k * r * 0.12, r * 0.13, r * 0.19, side * 0.35, 0, TAU);
    c.fillStyle = pale + '66';
    c.fill();
    c.lineWidth = r * 0.04;
    c.strokeStyle = '#ffffffcc';
    c.stroke();
  }
  c.restore();
  c.beginPath(); // reflejo húmedo
  c.ellipse(-r * 0.42, -r * 0.8, r * 0.2, r * 0.07, -0.6, 0, TAU);
  c.fillStyle = '#ffffffb0';
  c.fill();
  c.restore();
}
function plankton(c, random, count, area, size = 1) {
  c.save();
  for (let i = 0; i < count; i++) {
    const [x, y] = area(random);
    const [color, pale] = random.of(GLOW);
    const r = size * random.between(0.7, 2.6);
    halo(c, x, y, r * 5, color, 0.6);
    dot(c, x, y, r * 0.8, pale);
  }
  c.restore();
}
/** Corrientes de luz: líneas de puntos que serpentean. */
function current(c, random, points, color, spread) {
  for (let i = 0; i < 260; i++) {
    const t = random();
    const [x, y] = points(t);
    const off = (random() + random() - 1) * spread;
    dot(c, x + off * 0.3, y + off, random.between(0.5, 1.9), color + (random() < 0.4 ? 'ff' : '88'));
  }
}

export default {
  id: 'medusas', name: 'Marea de Medusas',
  idea: 'Medusas y plancton de neón sobre violeta: la noche en que brilla el agua del Golfo Dulce.',
  lightName: 'morada',
  light: [0.62, 0.2, 1],
  lamp: { metal: '#2a1a66', glass: '#7a14ff' },
  colors: { hullBlue: '#2a1470', hullCream: '#ff5fd2', interior: '#3a1f8c', bench: '#17b8cf', gunwale: '#e02fb4', canopy: '#2a1470', valance: '#17b8cf', tarp: '#3a1690', post: '#8a3df0', rope: '#38ffc4', buoy: '#ff4fd0' },
  paint: {
    hull(c, w, h, hull) {
      const random = dice(808);
      fill(c, w, h, [[0, '#7a2be0'], [0.4, '#4517ac'], [0.72, '#1d1478'], [1, '#0a0d3c']]);
      const warm = c.createLinearGradient(0, 0, w, 0);
      warm.addColorStop(0, 'rgba(8,150,200,.5)');
      warm.addColorStop(0.5, 'rgba(8,150,200,0)');
      warm.addColorStop(1, 'rgba(255,40,170,.55)');
      c.fillStyle = warm;
      c.fillRect(-10, -10, w + 20, h + 20);
      bristles(c, w, h, 1300, random, { alpha: 0.045, angle: 0.05 });
      for (let i = 0; i < 5; i++) current(c, random, (t) => [t * w, 330 + 20 * i + 34 * Math.sin(t * 9 + i * 1.3) - 60 * t * t], GLOW[i % 4][0], 12);
      plankton(c, random, 210, (r) => {
        const x = r() * w;
        return [x, r.between(hull.top(x) + 20, 450)];
      });
      // Nadan hacia la proa.
      const swarm = [
        [1690, 200, 74, 1.28, 0, 4.2], [1330, 296, 62, 1.42, 1, 4], [1010, 270, 56, 1.72, 2, 3.8], [1130, 372, 36, 1.35, 3, 3.5], [720, 322, 62, 1.38, 0, 3.8], [440, 280, 54, 1.7, 3, 3.6], [520, 378, 32, 1.4, 4, 3.4], [190, 320, 60, 1.45, 1, 3], [1500, 382, 36, 1.3, 4, 3.6],
      ];
      for (const [x, y, r, turn, tone, reach] of swarm) jelly(c, x, y, r, turn, GLOW[tone], random, reach);
      sheerLine(c, hull, 22, 9, '#23e6ff44');
      sheerLine(c, hull, 22, 4, '#8ff4ff');
    },
    transom(c, w, h) {
      const random = dice(44);
      fill(c, w, h, [[0, '#7a2be0'], [1, '#14104f']]);
      bristles(c, w, h, 220, random, { alpha: 0.05 });
      plankton(c, random, 60, (r) => [r() * w, r.between(140, 400)]);
      jelly(c, 135, 262, 60, -0.2, GLOW[1], random, 2.2); // el timón tapa el centro
      jelly(c, 425, 262, 60, 0.2, GLOW[0], random, 2.2);
      jelly(c, 280, 220, 34, 0, GLOW[3], random, 2.2);
    },
    canopy(c, w, h) {
      const random = dice(515);
      fill(c, w, h, [[0, '#4a1ac0'], [0.5, '#1f1280'], [1, '#4a1ac0']]);
      bristles(c, w, h, 800, random, { alpha: 0.045, length: 220 });
      const [cx, cy] = [1080, 310]; // remolino de luz alrededor del nido
      for (let arm = 0; arm < 6; arm++) {
        const color = GLOW[arm % 4][0];
        current(c, random, (t) => {
          const a = arm * (TAU / 6) + t * 3.4;
          const r = 165 + 520 * t;
          return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8];
        }, color, 16);
      }
      halo(c, cx, cy, 300, '#23e6ff', 0.55);
      plankton(c, random, 260, (r) => [r() * w, r() * h], 1.4);
      for (const [x, y, r, turn, tone] of [[560, 170, 92, 1.35, 0], [520, 450, 84, 1.75, 1], [240, 300, 100, 1.55, 3], [800, 520, 50, 1.3, 4], [820, 95, 48, 1.8, 2]]) jelly(c, x, y, r, turn, GLOW[tone], random, 3.2);
    },
    valance(c, w, h) { // tentáculos que cuelgan
      const random = dice(21);
      fill(c, w, h, [[0, '#6a22d8'], [1, '#1c1070']]);
      for (const [from, width] of [[0, 1360], [1360, 620]]) for (let i = 0; i < 30; i++) {
        const [color, pale] = GLOW[i % 4];
        const x = from + ((i + 0.5) * width) / 30;
        c.beginPath();
        for (let k = 0; k <= 16; k++) c.lineTo(x + 5 * Math.sin(k * 0.55 + i), k * 5.4);
        c.strokeStyle = color;
        c.lineWidth = 6;
        c.shadowColor = color;
        c.shadowBlur = 12;
        c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = pale;
        c.lineWidth = 2;
        c.stroke();
        dot(c, x + 5 * Math.sin(8.8 + i), 80, 4.5, pale);
      }
      plankton(c, random, 40, (r) => [r() * w, r() * 90]);
    },
    rail(c, w, h) {
      fill(c, w, h, [[0, '#17b8cf'], [0.5, '#8a3df0'], [1, '#ff3fc0']], true);
      for (let x = 14; x < w; x += 30) dot(c, x, h / 2, 3.4, '#ffffffcc');
    },
  },
};
