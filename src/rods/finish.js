// Pinta la textura de una caña: cuatro franjas a lo largo (x) y alrededor (y).
// 0: la vara entera · 1: el atado decorativo de la base · 2: mango trasero · 3: portacarretes y mango delantero
import * as THREE from '../three.js';

const W = 2048;
const ROW = 256;
export const ROWS = 4;

function seeded(s) {
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixed = (a, b, t) => {
  const [p, q] = [hex(a), hex(b)];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`;
};

/** Pinta dentro de una franja; lo que se sale por arriba vuelve por abajo, para que no haya costura. */
function band(ctx, row, paint) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, row * ROW, W, ROW);
  ctx.clip();
  for (const shift of [0, -ROW, ROW]) {
    ctx.save();
    ctx.translate(0, row * ROW + shift);
    paint(ctx, seeded(row * 977 + 131));
    ctx.restore();
  }
  ctx.restore();
}
function fill(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, W, 0);
  stops.forEach(([t, c]) => g.addColorStop(t, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, ROW);
}
function specks(ctx, random, count, colors, size, from = 0, to = W) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(random() * colors.length)];
    const r = size * (0.4 + random());
    ctx.beginPath();
    ctx.ellipse(from + random() * (to - from), random() * ROW, r, r * (1 + 2 * random()), 0, 0, 6.3);
    ctx.fill();
  }
}

/** Hilo atado: vueltas juntas, cada una con su brillo. */
function threads(ctx, random, pick, pitch = 5) {
  for (let x = 0; x < W; x += pitch) {
    for (let y = 0; y < ROW; y += 4) {
      ctx.fillStyle = pick(x, y);
      ctx.fillRect(x, y, pitch, 4.5);
    }
    const g = ctx.createLinearGradient(x, 0, x + pitch, 0);
    g.addColorStop(0, 'rgba(0,0,0,.42)');
    g.addColorStop(0.45, 'rgba(255,255,255,.16)');
    g.addColorStop(1, 'rgba(0,0,0,.42)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pitch, ROW);
  }
}
/** Rombos cruzados, el adorno clásico de las cañas hechas a mano. colors: del centro hacia fuera. */
function diamonds(ctx, random, ground, colors, count = 7, wide = 6) {
  const step = W / count;
  threads(ctx, random, (x, y) => {
    const u = Math.abs((((x / step) % 1) + 1) % 1 - 0.5) * 2;     // 0 en el centro del rombo
    const v = Math.abs(((y / ROW) * 2) % 1 - 0.5) * 2;             // dos rombos por vuelta
    const d = Math.abs(u + v - 1) * 22;
    const i = Math.floor(d / (wide / 3));
    if (i < colors.length) return colors[i];
    return u + v < 0.42 ? colors[(Math.floor((u + v) * 14)) % colors.length] : ground;
  });
}
/** Sarga de carbono 2×2. */
function weave(ctx, size, dark = '#0b0c0e', light = '#3b4045') {
  for (let x = 0, i = 0; x < W; x += size, i++) for (let y = 0, j = 0; y < ROW; y += size, j++) {
    const along = (i + j) % 4 < 2;
    const g = along ? ctx.createLinearGradient(x, y, x, y + size) : ctx.createLinearGradient(x, y, x + size, y);
    g.addColorStop(0, dark);
    g.addColorStop(0.5, along ? light : mixed(dark, light, 0.35));
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size + 0.5, size + 0.5);
  }
}
/** Madera noble: vetas largas y onduladas con zonas oscuras. */
function timber(ctx, random, [dark, light], figure = 1) {
  fill(ctx, [[0, mixed(dark, light, 0.62)], [0.35, mixed(dark, light, 0.8)], [0.7, mixed(dark, light, 0.55)], [1, mixed(dark, light, 0.75)]]);
  for (let i = 0; i < 210; i++) {
    const y = random() * ROW;
    const a = 3 + random() * 12 * figure;
    const k = 0.002 + random() * 0.0035;
    const p = random() * 6.3;
    ctx.strokeStyle = random() < 0.72 ? dark : light;
    ctx.globalAlpha = 0.07 + 0.38 * random() ** 2;
    ctx.lineWidth = 0.6 + random() * 3.4;
    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 24) ctx.lineTo(x, y + a * Math.sin(x * k + p) + 0.35 * a * Math.sin(x * k * 3.1 + p * 2));
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) { // poros
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = dark;
    ctx.fillRect(random() * W, random() * ROW, 6 + random() * 22, 0.9);
  }
  ctx.globalAlpha = 1;
}

const BLANK = {
  bamboo(ctx, random) {
    const strip = ROW / 6;
    for (let s = 0; s < 6; s++) {
      const y = s * strip;
      ctx.fillStyle = mixed('#a86a24', '#c98f42', random());
      ctx.fillRect(0, y, W, strip + 1);
      for (let i = 0; i < 70; i++) { // fibras, a lo largo
        ctx.globalAlpha = 0.1 + 0.25 * random();
        ctx.fillStyle = random() < 0.6 ? '#5c3210' : '#e6bb74';
        ctx.fillRect(random() * W, y + random() * strip, 120 + random() * 700, 0.8 + random());
      }
      ctx.globalAlpha = 1;
      for (let x = 90 + random() * 200; x < W; x += 260 + random() * 160) { // nudos, desfasados en cada tira
        const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
        g.addColorStop(0, 'rgba(74,38,10,0)');
        g.addColorStop(0.45, 'rgba(74,38,10,.75)');
        g.addColorStop(0.55, 'rgba(240,206,140,.6)');
        g.addColorStop(1, 'rgba(74,38,10,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 16, y, 32, strip);
      }
      ctx.fillStyle = 'rgba(60,30,8,.55)';
      ctx.fillRect(0, y - 0.8, W, 1.6); // junta de cola
    }
  },
  carbon(ctx, random) {
    fill(ctx, [[0, '#24282c'], [0.5, '#1a1d20'], [1, '#121416']]);
    for (let x = -ROW; x < W + ROW; x += 26) for (const way of [1, -1]) { // cinta cruzada
      ctx.strokeStyle = way > 0 ? 'rgba(150,162,172,.34)' : 'rgba(120,132,142,.24)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, way > 0 ? 0 : ROW);
      ctx.lineTo(x + 26 * 2, way > 0 ? ROW : 0);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8d0d6';
    ctx.fillRect(330, 0, 3, ROW);
    ctx.fillRect(338, 0, 9, ROW);
  },
  marlin(ctx, random) {
    fill(ctx, [[0, '#1746bd'], [0.35, '#12379b'], [0.7, '#0b1f5e'], [1, '#081338']]);
    for (let i = 0; i < 15; i++) { // franjas del costado
      const x = 230 + i * 74;
      const g = ctx.createLinearGradient(x, 0, x + 22, 0);
      g.addColorStop(0, 'rgba(126,200,255,0)');
      g.addColorStop(0.5, `rgba(136,208,255,${0.95 - i * 0.05})`);
      g.addColorStop(1, 'rgba(126,200,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, ROW * 0.1, 22, ROW * 0.8);
    }
    specks(ctx, random, 1500, ['rgba(170,215,255,.35)', 'rgba(255,255,255,.3)'], 0.9);
  },
  dorado(ctx, random) {
    fill(ctx, [[0, '#0a7a58'], [0.22, '#1ba05b'], [0.42, '#a9c22d'], [0.62, '#f0bd1f'], [0.85, '#e99a14'], [1, '#d97f10']]);
    specks(ctx, random, 520, ['#0b57b8', '#1487d8', '#0a3f86'], 2.6, 60, W * 0.75);
    specks(ctx, random, 1300, ['rgba(255,250,190,.45)', 'rgba(150,255,190,.3)'], 0.9);
  },
  glass(ctx, random) {
    fill(ctx, [[0, '#b7762c'], [0.4, '#c98a3c'], [1, '#d9a45a']]);
    for (let x = 0; x < W; x += 9) { // huella de la cinta con la que se enrolló
      ctx.fillStyle = `rgba(90,48,12,${0.12 + 0.12 * random()})`;
      ctx.fillRect(x, 0, 2.5, ROW);
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = random() < 0.5 ? 'rgba(255,226,160,.2)' : 'rgba(96,50,12,.2)';
      ctx.fillRect(random() * W, random() * ROW, 60 + random() * 300, 1.4);
    }
  },
  night(ctx, random) {
    fill(ctx, [[0, '#0b1013'], [0.55, '#0a1316'], [0.78, '#0d2b2a'], [0.86, '#1c9c80'], [0.92, '#4dffce'], [1, '#8bffe2']]);
    specks(ctx, random, 420, ['#2fe0b8', '#1b8f9c', '#a6fff0'], 1.7, 40, W * 0.8);
    specks(ctx, random, 1100, ['rgba(80,220,200,.35)'], 0.8, 0, W * 0.8);
  },
  wine(ctx, random) {
    fill(ctx, [[0, '#4a1412'], [0.4, '#3a0e10'], [1, '#22080a']]);
    specks(ctx, random, 1500, ['rgba(255,170,110,.28)', 'rgba(255,220,170,.2)'], 0.8);
    ctx.fillStyle = '#d8b27a';
    for (const x of [318, 330]) ctx.fillRect(x, 0, 4, ROW);
  },
  offshore(ctx, random) {
    fill(ctx, [[0, '#e9e4d6'], [0.3, '#e9e4d6'], [0.31, '#c4922f'], [0.33, '#c4922f'], [0.34, '#14304a'], [1, '#0d2033']]);
    specks(ctx, random, 900, ['rgba(255,255,255,.35)', 'rgba(150,190,220,.25)'], 0.8, W * 0.34);
  },
  surf(ctx, random) {
    fill(ctx, [[0, '#eceff0'], [0.42, '#e3e8ea'], [0.47, '#d2492a'], [0.495, '#d2492a'], [0.505, '#1f6f8a'], [0.58, '#1b5d75'], [1, '#12313f']]);
    specks(ctx, random, 700, ['rgba(120,140,150,.25)'], 0.8);
    for (const x of [360, 376, 392]) { ctx.fillStyle = '#1f6f8a'; ctx.fillRect(x, 0, 7, ROW); }
  },
  casting(ctx, random) {
    fill(ctx, [[0, '#1c3b2a'], [0.35, '#17402c'], [0.7, '#33561f'], [1, '#6e7a26']]);
    for (let i = 0; i < 80; i++) { // raíces: trazos finos y torcidos
      ctx.strokeStyle = `rgba(10,22,14,${0.25 + 0.4 * random()})`;
      ctx.lineWidth = 1.5 + 3 * random();
      ctx.beginPath();
      let x = random() * W * 0.6;
      let y = random() * ROW;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) ctx.lineTo(x += 24 + random() * 34, y += (random() - 0.5) * 60);
      ctx.stroke();
    }
    specks(ctx, random, 800, ['rgba(220,240,150,.3)'], 0.8);
  },
};
const WRAP = {
  bamboo: (ctx, r) => threads(ctx, r, (x) => (x % 512 < 34 || (x % 512 > 48 && x % 512 < 62) ? '#d9b25c' : x % 512 < 400 ? '#8e1f1c' : '#1f3d2a')),
  carbon: (ctx) => weave(ctx, 16),
  marlin: (ctx, r) => diamonds(ctx, r, '#0f2f7d', ['#f2f6fa', '#9fd6ff', '#2f7fe0', '#c9d2dc', '#0a1c52']),
  dorado: (ctx, r) => diamonds(ctx, r, '#0f6b4b', ['#fff0a0', '#f0c437', '#e08a12', '#1487d8', '#0b3f86']),
  glass: (ctx, r) => threads(ctx, r, (x) => { const k = x % 256; return k < 26 || (k > 40 && k < 52) ? '#c8391f' : k > 64 && k < 78 ? '#efe6cf' : '#171412'; }),
  night: (ctx, r) => diamonds(ctx, r, '#0c1518', ['#a6fff0', '#2fe0b8', '#147a6c', '#0f4c55'], 9, 5),
  wine: (ctx, r) => diamonds(ctx, r, '#16382b', ['#f0dcae', '#d8b27a', '#8a4a20', '#3f7a58'], 6),
  offshore: (ctx, r) => diamonds(ctx, r, '#14304a', ['#fff3cf', '#d9a93a', '#a86f1c', '#e9e4d6', '#3a78a8'], 6, 7),
  surf: (ctx, r) => threads(ctx, r, (x) => (x % 340 < 40 ? '#d2492a' : x % 340 < 60 ? '#eceff0' : '#1f6f8a')),
  casting: (ctx, r) => diamonds(ctx, r, '#17301f', ['#ffc27a', '#e07a22', '#8d3f12', '#8fae3a'], 8, 5),
};
/** Funda antideslizante de rombos en relieve, la de las cañas de playa. */
function shrink(ctx) {
  ctx.fillStyle = '#121416';
  ctx.fillRect(0, 0, W, ROW);
  for (let x = -ROW; x < W + ROW; x += 32) for (const way of [1, -1]) {
    ctx.strokeStyle = '#3a4147';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x, way > 0 ? 0 : ROW);
    ctx.lineTo(x + 128, way > 0 ? ROW : 0);
    ctx.stroke();
  }
}

/** sharp: detalle; 2 para fotos de cerca. */
export function createFinish(look, sharp = 1) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W * sharp, height: ROW * ROWS * sharp });
  const ctx = canvas.getContext('2d');
  ctx.scale(sharp, sharp);
  band(ctx, 0, BLANK[look.paint]);
  band(ctx, 1, WRAP[look.paint]);
  band(ctx, 2, (c, r) => (look.gripWood ? timber(c, r, look.gripWood, 1.3) : look.grip === 'shrink' ? shrink(c) : weave(c, 16)));
  band(ctx, 3, (c, r) => (look.seatWood ? timber(c, r, look.seatWood, 1) : weave(c, 16)));
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}
/** Decal de una pieza: su franja, y a qué tramo del eje Y corresponde. */
export const strip = (row, from, to) => (u, v, x, y) => [Math.min(1, Math.max(0, (y - from) / (to - from))), (row + 0.02 + 0.96 * u) / ROWS];
