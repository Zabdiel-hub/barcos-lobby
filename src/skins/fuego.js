// «Lengua de Fuego»: llamas que nacen en la proa y se estiran hacia popa sobre negro.
import { TAU, bristles, dice, dot, fill, ribbon, sheerLine } from './brush.js';

/** Una lengua: nace en (x, y) y se estira hacia -x con un latigazo. */
function lick(c, x, y, length, width, curl, phase) {
  ribbon(c, (t) => [x - length * t, y + curl * (Math.sin(phase + t * 5.2) - Math.sin(phase)) * t ** 0.8],
    (t) => width * (1 - t) ** 0.85 * Math.min(1, t / 0.34) ** 0.9 * (0.8 + 0.32 * Math.sin(phase * 2 + t * 6)), 40);
}
const heat = [ // de fuera adentro: color, largo, grueso
  ['#7a0d06', 1, 1], ['#c81c08', 0.86, 0.8], ['#f04a0a', 0.72, 0.62], ['#ff8a12', 0.57, 0.45], ['#ffc42a', 0.42, 0.3], ['#fff0a0', 0.27, 0.16],
];
function flame(c, x, y, length, width, curl, phase) {
  heat.forEach(([color, l, w], i) => {
    lick(c, x, y, length * l, width * w, curl * l, phase);
    if (!i) {
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(255,90,20,.55)';
      c.stroke();
    }
    c.fillStyle = color;
    c.fill();
  });
}
/** Humo rojo y fuego de aerógrafo debajo de las lenguas: muchas pasadas transparentes que se suman. */
function airbrush(c, random, count, place) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const { x, y, length, width, hot } = place(random);
    lick(c, x, y, length, width, width * random.between(0.5, 1.6), random() * TAU);
    c.fillStyle = hot > 0.72 ? 'rgba(120,70,8,.32)' : hot > 0.4 ? 'rgba(110,32,3,.32)' : 'rgba(70,8,3,.36)';
    c.fill();
  }
  c.restore();
}
function sparks(c, random, count, area) {
  c.save();
  c.shadowBlur = 9;
  c.shadowColor = '#ff6a10';
  for (let i = 0; i < count; i++) {
    const [x, y] = area(random);
    const r = random.between(0.9, 2.8);
    ribbon(c, (t) => [x - t * r * 7, y + t * r * 1.5], (t) => r * (1 - t), 6);
    c.fillStyle = random.of(['#ffd24a', '#ff9a20', '#ff5a10', '#fff2b0']);
    c.fill();
  }
  c.restore();
}

export default {
  id: 'fuego', name: 'Lengua de Fuego',
  idea: 'Llamas pintadas que nacen en la proa y corren hacia popa sobre negro carbón, con brasas sueltas.',
  lightName: 'roja anaranjada',
  light: [1, 0.24, 0.05],
  lamp: { metal: '#1a1614', glass: '#ff2000' },
  colors: { hullBlue: '#140b0a', hullCream: '#ff9a18', interior: '#5e130c', bench: '#1d1615', gunwale: '#d3260c', canopy: '#140d0c', valance: '#c4200b', tarp: '#380b08', post: '#a81f0d', rope: '#ff8a1a', buoy: '#ffb01e' },
  paint: {
    hull(c, w, h, hull) {
      const random = dice(1313);
      fill(c, w, h, [[0, '#1d0b09'], [0.55, '#120808'], [1, '#0b0505']]);
      bristles(c, w, h, 1500, random, { alpha: 0.045 });
      const L = hull.length;
      const low = (x) => hull.top(x);
      airbrush(c, random, 300, (r) => {
        const x = L + 40 - r() ** 1.5 * 1500;
        const near = 1 - (L - x) / 1500;
        return { x, y: r.between(low(Math.min(x, L)) - 10, 470), length: r.between(160, 420) * (0.5 + near), width: r.between(8, 30), hot: near * r.between(0.6, 1.1) };
      });
      // Fuego macizo en la proa: cada color retrocede un poco más.
      for (const [i, back] of [330, 270, 205, 145, 90, 42].entries()) {
        c.beginPath();
        c.moveTo(L + 60, -10);
        for (let y = -10; y <= 560; y += 6) c.lineTo(L - back * (0.8 + 0.28 * Math.sin(y * 0.034 + i * 0.5) + 0.14 * Math.sin(y * 0.09 + i)), y);
        c.lineTo(L + 60, 560);
        c.fillStyle = heat[i][0];
        c.fill();
      }
      // Lenguas: las largas pegadas a la borda y al agua, las cortas en medio.
      const tongues = [];
      for (let i = 0; i < 27; i++) {
        const x = L - 60 - random() ** 1.25 * 1180;
        const top = low(x);
        tongues.push([x, random.between(top + 14, 455), random.between(300, 560) * (0.55 + 0.55 * (x / L)), random.between(24, 42), random.between(14, 30), random() * TAU]);
      }
      tongues.sort((a, b) => a[0] - b[0]);
      for (const t of tongues) flame(c, ...t);
      for (const [y, len, wide] of [[70, 420, 30], [150, 700, 44], [238, 820, 50], [326, 700, 46], [410, 780, 46]]) flame(c, L - 60, y, len, wide, 22, y * 0.021);
      sparks(c, random, 95, (r) => {
        const x = r.between(20, L - 200);
        return [x, r.between(low(x) + 8, 430)];
      });
      sheerLine(c, hull, 24, 4.5, '#ffb01e');
    },
    transom(c, w, h) {
      const random = dice(99);
      fill(c, w, h, [[0, '#1a0a08'], [1, '#0b0505']]);
      bristles(c, w, h, 240, random, { alpha: 0.05 });
      c.save(); // aquí las llamas suben
      c.translate(0, h);
      c.rotate(Math.PI / 2);
      airbrush(c, random, 130, (r) => ({ x: 20, y: -r() * w, length: r.between(90, 270), width: r.between(8, 24), hot: r() }));
      for (let i = 0; i < 17; i++) {
        const u = (i + 0.5) / 17;
        flame(c, 20, -u * w, (150 + 95 * Math.sin(i * 2.4)) * (0.75 + 0.4 * Math.sin(Math.PI * u)), 22, 12, i * 1.7);
      }
      c.restore();
      sparks(c, random, 40, (r) => [r() * w, r.between(150, 300)]);
    },
    canopy(c, w, h) {
      const random = dice(606);
      fill(c, w, h, [[0, '#1c0c0a'], [0.5, '#0f0807'], [1, '#1c0c0a']]);
      bristles(c, w, h, 900, random, { alpha: 0.05, length: 220 });
      airbrush(c, random, 380, (r) => {
        const x = w + 20 - r() ** 1.6 * 900;
        return { x, y: r() * h, length: r.between(180, 460), width: r.between(12, 40), hot: (x / w) * r.between(0.5, 1.1) };
      });
      const tongues = [];
      for (let i = 0; i < 19; i++) tongues.push([w - random() ** 1.4 * 620, random() * h, random.between(320, 600), random.between(30, 54), random.between(18, 40), random() * TAU]);
      tongues.sort((a, b) => a[0] - b[0]);
      for (const t of tongues) flame(c, ...t);
      for (let i = 0; i < 9; i++) flame(c, w + 30, ((i + 0.5) / 9) * h, 520 + 260 * Math.sin(i * 2.1), 46, 26, i * 1.3);
      sparks(c, random, 130, (r) => [r.between(20, w * 0.75), r() * h]);
    },
    valance(c, w, h) {
      fill(c, w, h, [[0, '#1c0907'], [0.45, '#3a0a06'], [0.8, '#a81c08'], [1, '#ff8a12']]);
      c.save();
      c.translate(0, 112); // suben desde el borde
      c.rotate(Math.PI / 2);
      for (const [from, width] of [[0, 1360], [1360, 620]]) for (let i = 0; i < 24; i++) flame(c, 0, -(from + ((i + 0.5) * width) / 24), i % 2 ? 78 : 106, width / 42, 7, i * 1.9);
      c.restore();
    },
    rail(c, w, h) {
      fill(c, w, h, [[0, '#1a0f0d'], [0.45, '#8c1408'], [0.8, '#ff7a14'], [1, '#ffd23c']], true);
      for (let x = 0; x < 900; x += 60) dot(c, x + 20, h / 2, 5, '#ff8a1a');
    },
  },
};
