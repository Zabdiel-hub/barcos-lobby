// «Espíritu del Jaguar»: homenaje al arte de las máscaras talladas del sur de Costa Rica. Máscara, plumas,
// ranas, esferas y grecas son dibujo propio: no copian ninguna pieza ni a ningún artista.
import { TAU, bristles, dice, dot, fill, ribbon, sheerLine } from './brush.js';

const INK = '#17100e';
const [TEAL, RED, ORANGE, YELLOW, GREEN, CREAM] = ['#0fa3a0', '#cf2a1c', '#f2861b', '#ffc832', '#3f9b3a', '#fbeecb'];

function shape(c, d, color, line = 0.045) {
  const p = new Path2D(d);
  c.fillStyle = color;
  c.fill(p);
  if (!line) return;
  c.lineWidth = line;
  c.strokeStyle = INK;
  c.stroke(p);
}
function spiral(c, x, y, r, turns, width, color, flip = 1, start = 0) {
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = start + flip * t * turns * TAU;
    c.lineTo(x + Math.cos(a) * r * (1 - 0.9 * t), y + Math.sin(a) * r * (1 - 0.9 * t));
  }
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
/** Pluma en +x: caña, barbas cortadas y ojo en la punta. */
function feather(c, length, width, [base, mid, tip], bend = 0) {
  const spine = (t) => [length * t, bend * length * t * t];
  const wide = (t) => width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)) ** 0.7 * (1 - t ** 9);
  ribbon(c, spine, wide);
  const g = c.createLinearGradient(0, 0, length, 0);
  for (const [t, color] of [[0, base], [0.42, base], [0.46, mid], [0.72, mid], [0.76, tip], [1, tip]]) g.addColorStop(t, color);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = width * 0.17;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = width * 0.09;
  for (let i = 1; i < 9; i++) for (const side of [-1, 1]) {
    const [x, y] = spine(i / 10);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + width * 0.55, y + side * wide(i / 10) * 0.8);
    c.strokeStyle = 'rgba(23,16,14,.38)';
    c.stroke();
  }
  c.beginPath();
  for (let i = 0; i <= 10; i++) c.lineTo(...spine(i / 11));
  c.lineWidth = width * 0.13;
  c.strokeStyle = CREAM;
  c.stroke();
}
const plumes = [[TEAL, YELLOW, RED], [RED, ORANGE, YELLOW], [GREEN, CREAM, TEAL], ['#234a9c', TEAL, YELLOW]];

/** Máscara de jaguar de frente; r = medio alto en mm. */
function mask(c, x, y, r, { crown = true } = {}) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  if (crown) {
    for (const [n, length, from, to] of [[17, 1.95, -3.75, 0.6], [14, 1.55, -3.6, 0.46]]) for (let i = 0; i < n; i++) {
      c.save();
      c.rotate(from + ((to - from) * i) / (n - 1));
      c.translate(0.45, 0);
      feather(c, length - 0.45, 0.155, plumes[(i + n) % 4], 0);
      c.restore();
    }
  }
  const half = (draw) => {
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      draw();
      c.restore();
    }
  };
  half(() => {
    shape(c, 'M.42 -.78C.5 -1.200 .98 -1.180 1.020 -.82C1.040 -.6 .9 -.44 .74 -.42Z', ORANGE, 0.06);
    shape(c, 'M.58 -.76C.64 -.98 .88 -.98 .9 -.78C.9 -.66 .82 -.58 .74 -.56Z', RED, 0.035);
  });
  // Cara tallada.
  shape(c, 'M0 -1C.56 -1 .92 -.66 .92 -.16C.92 .22 .84 .5 .62 .78C.44 1 .2 1.080 0 1.080C-.2 1.080 -.44 1 -.62 .78C-.84 .5 -.92 .22 -.92 -.16C-.92 -.66 -.56 -1 0 -1Z', ORANGE, 0.075);
  c.save();
  const face = c.createRadialGradient(0, -0.2, 0.1, 0, 0, 1.1);
  face.addColorStop(0, 'rgba(255,214,70,.75)');
  face.addColorStop(1, 'rgba(200,60,10,.3)');
  c.fillStyle = face;
  c.fill(new Path2D('M0 -.96C.54 -.96 .88 -.64 .88 -.16C.88 .22 .8 .48 .6 .74C.42 .96 .2 1.040 0 1.040C-.2 1.040 -.42 .96 -.6 .74C-.8 .48 -.88 .22 -.88 -.16C-.88 -.64 -.54 -.96 0 -.96Z'));
  c.restore();
  // Frente: rombo escalonado.
  shape(c, 'M0 -.94L.1 -.84L.1 -.76L.2 -.76L.2 -.66L.1 -.66L.1 -.56L0 -.46L-.1 -.56L-.1 -.66L-.2 -.66L-.2 -.76L-.1 -.76L-.1 -.84Z', TEAL, 0.035);
  shape(c, 'M0 -.82L.08 -.71L0 -.6L-.08 -.71Z', YELLOW, 0.025);
  half(() => {
    for (const [mx, my, mr] of [[0.36, -0.82, 0.075], [0.56, -0.66, 0.085], [0.75, -0.4, 0.075], [0.82, -0.12, 0.065], [0.8, 0.14, 0.065], [0.3, -0.62, 0.055]]) { // rosetas
      dot(c, mx, my, mr, INK);
      dot(c, mx + 0.01, my, mr * 0.45, '#b8480f');
    }
    shape(c, 'M.1 -.34C.24 -.62 .62 -.6 .78 -.3C.6 -.42 .34 -.4 .16 -.22Z', TEAL, 0.04); // ceja
    shape(c, 'M.17 -.12C.26 -.36 .56 -.36 .68 -.12C.56 .08 .28 .08 .17 -.12Z', CREAM, 0.05); // ojo
    dot(c, 0.42, -0.14, 0.135, GREEN);
    dot(c, 0.42, -0.14, 0.1, YELLOW);
    shape(c, 'M.42 -.27C.47 -.18 .47 -.1 .42 -.01C.37 -.1 .37 -.18 .42 -.27Z', INK, 0);
    dot(c, 0.455, -0.19, 0.022, '#fff');
    spiral(c, 0.63, 0.32, 0.15, 1.8, 0.045, RED, 1, 2.4);
  });
  // Hocico, boca y colmillos.
  shape(c, 'M0 .3C.2 .24 .5 .3 .52 .52C.5 .84 .26 .96 0 .96C-.26 .96 -.5 .84 -.52 .52C-.5 .3 -.2 .24 0 .3Z', CREAM, 0.05);
  shape(c, 'M-.42 .56C-.2 .5 .2 .5 .42 .56C.38 .8 .2 .88 0 .88C-.2 .88 -.38 .8 -.42 .56Z', '#8c1410', 0.045);
  shape(c, 'M-.2 .84C-.14 .68 .14 .68 .2 .84C.1 .88 -.1 .88 -.2 .84Z', '#f0564a', 0.02);
  for (const tx of [-0.15, -0.05, 0.05, 0.15]) shape(c, `M${tx - 0.047} .525L${tx + 0.047} .525L${tx + 0.036} .62L${tx - 0.036} .62Z`, '#fff', 0.018);
  half(() => {
    shape(c, 'M.21 .53L.35 .545C.35 .66 .31 .76 .27 .8C.23 .74 .21 .64 .21 .53Z', '#fff', 0.028);
    shape(c, 'M.12 .86L.2 .845C.2 .77 .18 .72 .165 .69C.13 .74 .12 .8 .12 .86Z', '#fff', 0.022);
    for (const [wx, wy] of [[0.25, 0.4], [0.36, 0.43], [0.3, 0.48]]) dot(c, wx, wy, 0.018, INK);
  });
  shape(c, 'M-.2 .16C-.1 .08 .1 .08 .2 .16C.2 .28 .08 .37 0 .4C-.08 .37 -.2 .28 -.2 .16Z', RED, 0.045);
  shape(c, 'M-.07 -.28L.07 -.28L.12 .1L-.12 .1Z', YELLOW, 0.035);
  for (const sy of [-0.2, -0.1, 0]) shape(c, `M-.06 ${sy}L.06 ${sy}L0 ${sy + 0.06}Z`, RED, 0.018);
  // Gubia: vetas talladas.
  c.lineWidth = 0.012;
  c.strokeStyle = 'rgba(70,20,5,.35)';
  for (let i = 0; i < 9; i++) half(() => {
    c.beginPath();
    c.moveTo(0.12 + i * 0.07, -0.93 + i * i * 0.007);
    c.quadraticCurveTo(0.24 + i * 0.075, -0.8, 0.2 + i * 0.08, -0.62 + i * 0.02);
    c.stroke();
  });
  c.restore();
}

/** Rana geométrica vista desde arriba. */
function frog(c, x, y, r, body, spots, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(r, r);
  for (const [w, color] of [[0.27, INK], [0.17, body]]) {
    c.lineWidth = w;
    c.strokeStyle = color;
    for (const side of [-1, 1]) for (const d of ['M.2 -.2L.68 -.5L.6 -.92', 'M.2 .32L.82 .18L.74 .82L1 .92']) {
      c.save();
      c.scale(side, 1);
      c.stroke(new Path2D(d));
      c.restore();
    }
  }
  shape(c, 'M0 -.86C.36 -.86 .46 -.5 .42 -.1C.4 .34 .26 .66 0 .7C-.26 .66 -.4 .34 -.42 -.1C-.46 -.5 -.36 -.86 0 -.86Z', body, 0.07);
  for (const side of [-1, 1]) {
    dot(c, side * 0.27, -0.72, 0.17, INK);
    dot(c, side * 0.27, -0.72, 0.11, YELLOW);
    dot(c, side * 0.27, -0.72, 0.045, INK);
    spiral(c, side * 0.17, 0.02, 0.15, 1.6, 0.05, spots, side, 1);
  }
  shape(c, 'M0 .24L.1 .38L0 .54L-.1 .38Z', spots, 0.03);
  c.restore();
}
/** Esfera de piedra, como las del Diquís, dentro de un sol. */
function sphere(c, x, y, r) {
  for (let i = 0; i < 16; i++) {
    c.save();
    c.translate(x, y);
    c.rotate((i / 16) * TAU);
    c.scale(r, r);
    shape(c, 'M.72 -.15L1.080 0L.72 .15Z', i % 2 ? YELLOW : RED, 0.045);
    c.restore();
  }
  dot(c, x, y, r * 0.76, INK);
  const g = c.createRadialGradient(x - r * 0.25, y - r * 0.28, 0, x, y, r * 0.7);
  g.addColorStop(0, '#fff2cf');
  g.addColorStop(0.5, '#c9b48a');
  g.addColorStop(1, '#6d5b44');
  dot(c, x, y, r * 0.69, g);
  spiral(c, x, y, r * 0.42, 2, r * 0.075, INK, 1, 0.5);
}
/** Greca escalonada con gancho, de paso `p` y alto `h`. */
function fret(c, x0, x1, p, h, y, back, front) {
  for (let x = x0; x < x1; x += p) {
    c.save();
    c.translate(typeof x === 'number' ? x : 0, typeof y === 'function' ? y(x + p / 2) : y);
    c.fillStyle = back;
    c.fillRect(-0.4, 0, p + 0.8, h);
    c.fillStyle = front;
    const s = p / 6;
    const t = h / 5;
    c.beginPath();
    for (const [a, b] of [[0, 5], [0, 4], [1, 4], [1, 3], [2, 3], [2, 1], [5, 1], [5, 3], [4, 3], [4, 2], [3, 2], [3, 5]]) c.lineTo(a * s, b * t);
    c.closePath();
    c.fill();
    c.restore();
  }
}
function triangles(c, x, y0, y1, w, tones) {
  const n = Math.round((y1 - y0) / w);
  const step = (y1 - y0) / n;
  c.fillStyle = INK;
  c.fillRect(x - 3, y0, w + 6, y1 - y0);
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(x, y0 + i * step);
    c.lineTo(x + w, y0 + (i + 0.5) * step);
    c.lineTo(x, y0 + (i + 1) * step);
    c.fillStyle = tones[i % tones.length];
    c.fill();
  }
}

export default {
  id: 'jaguar', name: 'Espíritu del Jaguar',
  idea: 'Máscara de jaguar con penacho en la proa, y ranas, esferas de piedra y grecas a lo largo: homenaje, con dibujo propio, a las máscaras del sur de Costa Rica.',
  lightName: 'verde esmeralda',
  light: [0.34, 0.86, 0.44],
  lamp: { metal: '#17100e', glass: '#00d23c' },
  colors: { hullBlue: '#0c7f80', hullCream: '#ffc832', interior: '#0b5d62', bench: '#cf2a1c', gunwale: '#cf2a1c', canopy: '#cf2a1c', valance: '#17100e', tarp: '#0b5d62', post: '#f2861b', rope: '#ffc832', buoy: '#cf2a1c' },
  paint: {
    hull(c, w, h, hull) {
      const random = dice(2718);
      fill(c, w, h, [[0, '#19b7b0'], [0.6, '#0c8b8d'], [1, '#07555c']]);
      bristles(c, w, h, 1500, random, { alpha: 0.07 });
      // Cuadros hacia popa.
      const top = (x) => hull.top(x) + 48;
      const panels = [['frog', RED], ['sphere', '#234a9c'], ['frog', GREEN], ['sphere', RED], ['frog', '#234a9c']];
      panels.forEach(([what, color], i) => {
        const x = 34 + i * 184;
        c.fillStyle = color;
        c.fillRect(x, top(x), 156, 420 - top(x) + 40);
        const cx = x + 78;
        const cy = (top(cx) + 418) / 2;
        for (const [dx, dy] of [[-62, -62], [62, -62], [-62, 62], [62, 62]]) spiral(c, cx + dx, cy + dy, 13, 1.7, 3.6, YELLOW, dx * dy > 0 ? 1 : -1, 1);
        if (what === 'frog') frog(c, cx, cy + 4, 66, [YELLOW, ORANGE, TEAL][i / 2], [RED, INK, INK][i / 2]); else sphere(c, cx, cy, 68);
        triangles(c, x + 160, top(x), 440, 20, [YELLOW, ORANGE, CREAM]);
      });
      // Olas en espiral bajo la proa.
      for (let i = 0; i < 9; i++) {
        const x = 1000 + i * 108;
        spiral(c, x, 408, 44, 1.6, 11, INK, -1, Math.PI);
        spiral(c, x, 408, 44, 1.6, 6.5, i % 2 ? CREAM : YELLOW, -1, Math.PI);
      }
      // Penacho largo que cae hacia popa, y otro corto hacia la proa.
      const [mx, my, mr] = [1452, 296, 116];
      for (const [n, reach, wide] of [[9, 500, 21], [8, 400, 19]]) for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        c.save();
        c.translate(mx - 40, my - 78 + u * 150);
        c.rotate(Math.PI + 0.2 - 0.44 * u);
        feather(c, reach * (0.84 + 0.16 * Math.sin(Math.PI * u)), wide, plumes[(i * 3 + n) % 4], 0.05 - 0.1 * u);
        c.restore();
      }
      for (let i = 0; i < 8; i++) {
        c.save();
        c.translate(mx + 40, my - 60 + i * 16);
        c.rotate(-0.72 + i * 0.12);
        feather(c, 410 - i * 12, 21, plumes[(i + 1) % 4], 0.02);
        c.restore();
      }
      mask(c, mx, my, mr);
      fret(c, -6, 1960, 42, 24, (x) => hull.top(x) + 18, INK, YELLOW);
      sheerLine(c, hull, 17, 4, CREAM);
      sheerLine(c, hull, 44, 4, CREAM);
    },
    transom(c, w, h) {
      const random = dice(31);
      fill(c, w, h, [[0, '#cf2a1c'], [1, '#7d140e']]);
      bristles(c, w, h, 260, random, { alpha: 0.07 });
      for (const side of [-1, 1]) { // el timón tapa el centro
        mask(c, 280 + side * 142, 270, 74, { crown: false });
        spiral(c, 280 + side * 48, 208, 13, 1.7, 3.6, YELLOW, side, 1);
      }
    },
    canopy(c, w, h) {
      const random = dice(1492);
      fill(c, w, h, [[0, '#d9331f'], [0.5, '#c02217'], [1, '#d9331f']]);
      const [cx, cy] = [1080, 310]; // el nido
      const rays = 40;
      for (let i = 0; i < rays; i++) { // sol escalonado
        c.save();
        c.translate(cx, cy);
        c.rotate((i / rays) * TAU);
        c.beginPath();
        for (const [a, b] of [[0, 0], [1150, -90], [1150, 90]]) c.lineTo(a, b);
        c.fillStyle = [TEAL, RED, ORANGE, RED][i % 4];
        c.fill();
        c.restore();
      }
      for (const [r, color] of [[305, INK], [297, YELLOW], [270, INK], [263, TEAL]]) dot(c, cx, cy, r, color);
      for (let i = 0; i < 24; i++) {
        c.save();
        c.translate(cx, cy);
        c.rotate((i / 24) * TAU);
        c.beginPath();
        for (const [a, b] of [[196, -23], [258, 0], [196, 23]]) c.lineTo(a, b);
        c.fillStyle = i % 2 ? CREAM : ORANGE;
        c.fill();
        c.restore();
      }
      dot(c, cx, cy, 196, INK);
      dot(c, cx, cy, 189, RED);
      c.fillStyle = INK;
      c.fillRect(700, 0, 12, h);
      fill2(c, 40, 46, 660, h - 92, '#0b6f74');
      bristles(c, w, h, 1000, random, { alpha: 0.06, length: 220 });
      c.save(); // máscara grande: se lee mirando hacia la proa
      c.translate(350, 330);
      c.rotate(Math.PI / 2);
      for (let i = 0; i < 1; i++) mask(c, 0, 20, 150);
      c.restore();
      fret(c, 0, w, 56, 34, 4, INK, YELLOW);
      c.save();
      c.translate(0, h);
      c.scale(1, -1);
      fret(c, 0, w, 56, 34, 4, INK, YELLOW);
      c.restore();
    },
    valance(c, w, h) {
      fill(c, w, h, [[0, '#17100e'], [1, '#17100e']]);
      for (const [from, width] of [[0, 1360], [1360, 620]]) {
        const p = width / 24;
        for (let i = 0; i < 24; i++) {
          const x = from + i * p;
          c.beginPath();
          for (const [a, b] of [[0.06, 3], [0.94, 3], [0.94, 26], [0.76, 26], [0.76, 48], [0.62, 48], [0.62, 68], [0.38, 68], [0.38, 48], [0.24, 48], [0.24, 26], [0.06, 26]]) c.lineTo(x + a * p, b);
          c.fillStyle = [YELLOW, TEAL, RED, CREAM][i % 4];
          c.fill();
          dot(c, x + p / 2, 18, Math.min(8, p * 0.22), INK);
        }
      }
    },
    rail(c, w, h) {
      fill(c, w, h, [[0, '#d9331f'], [1, '#a81c12']]);
      for (let x = 0; x < w; x += 36) {
        c.beginPath();
        for (const [a, b] of [[0, 34], [18, 6], [36, 34]]) c.lineTo(x + a, b);
        c.fillStyle = (x / 36) % 2 ? YELLOW : CREAM;
        c.fill();
      }
    },
  },
};
function fill2(c, x, y, w, h, color) {
  c.fillStyle = INK;
  c.fillRect(x - 10, y - 10, w + 20, h + 20);
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
