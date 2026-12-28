// Aspecto de cada especie. Medidas en fracciones de la talla: s va de 0 (hocico) a 1 (horquilla
// de la cola); alturas respecto al eje. La piel se pinta en un atlas de 1024×1024:
// mitad de arriba, el costado (x = s, y = lomo -> vientre); abajo, las aletas.
const J = { // jureles: cabeza alta, pedúnculo fino, cola ahorquillada
  top: [[0, 0.03], [0.05, 0.085], [0.14, 0.135], [0.32, 0.158], [0.55, 0.115], [0.75, 0.045], [0.88, 0.016]],
  bottom: [[0, 0.02], [0.06, 0.06], [0.2, 0.108], [0.38, 0.132], [0.55, 0.11], [0.75, 0.042], [0.88, 0.016]],
  width: 0.062, eye: [0.105, 0.035, 0.019], mouth: [0.085, 0.028], stiff: 0.55,
  tail: { span: 0.17, sweep: 0.15, notch: 0.045 },
  fins: [
    { on: 'top', from: 0.27, to: 0.44, shape: [[0, 0.02], [0.25, 0.06], [0.7, 0.045], [1, 0.005]], lean: 0.5, spikes: 7 },
    { on: 'top', from: 0.46, to: 0.85, shape: [[0, 0.01], [0.1, 0.12], [0.24, 0.045], [0.6, 0.022], [1, 0.008]], lean: 0.75 },
    { on: 'bottom', from: 0.5, to: 0.85, shape: [[0, 0.01], [0.1, 0.105], [0.25, 0.04], [0.6, 0.02], [1, 0.008]], lean: 0.75 },
  ],
  pectoral: { at: 0.26, y: -0.018, length: 0.25, width: 0.05, sickle: 1 }, pelvic: { at: 0.27, length: 0.08 },
};
const T = { // atunes: huso rígido, aletas en hoz y pínulas
  top: [[0, 0.006], [0.06, 0.05], [0.18, 0.1], [0.36, 0.128], [0.58, 0.095], [0.78, 0.036], [0.89, 0.012]],
  bottom: [[0, 0.006], [0.06, 0.046], [0.18, 0.098], [0.36, 0.126], [0.58, 0.094], [0.78, 0.036], [0.89, 0.012]],
  width: 0.092, eye: [0.082, 0.014, 0.0135], mouth: [0.075, 0.018], stiff: 0.8,
  tail: { span: 0.17, sweep: 0.12, notch: 0.026 },
  fins: [
    { on: 'top', from: 0.27, to: 0.48, shape: [[0, 0.03], [0.12, 0.085], [0.5, 0.035], [1, 0.006]], lean: 0.5, spikes: 9 },
    { on: 'top', from: 0.5, to: 0.58, shape: [[0, 0.02], [0.5, 0.1], [1, 0.01]], lean: 0.95 },
    { on: 'bottom', from: 0.56, to: 0.64, shape: [[0, 0.02], [0.5, 0.1], [1, 0.01]], lean: 0.95 },
  ],
  finlets: [0.61, 0.85, 8], pectoral: { at: 0.27, y: 0.005, length: 0.24, width: 0.036, sickle: 1 }, pelvic: { at: 0.28, length: 0.07 },
};
const M = { // picudos: pico, cuerpo alto delante y cola en media luna
  top: [[0, 0.0015], [0.14, 0.005], [0.2, 0.012], [0.25, 0.042], [0.31, 0.078], [0.45, 0.073], [0.65, 0.052], [0.83, 0.024], [0.92, 0.011]],
  bottom: [[0, 0.0015], [0.14, 0.004], [0.2, 0.012], [0.25, 0.034], [0.33, 0.066], [0.48, 0.07], [0.65, 0.05], [0.83, 0.022], [0.92, 0.011]],
  widths: [[0, 0.0018], [0.14, 0.006], [0.2, 0.014], [0.26, 0.031], [0.38, 0.045], [0.6, 0.036], [0.83, 0.015], [0.92, 0.009]],
  width: 0.045, eye: [0.238, 0.011, 0.0095], mouth: [0.235, 0.008], lip: 0.15, stiff: 0.7,
  tail: { span: 0.165, sweep: 0.12, notch: 0.02 },
  fins: [
    { on: 'top', from: 0.27, to: 0.74, shape: [[0, 0.02], [0.07, 0.085], [0.17, 0.04], [0.5, 0.024], [1, 0.008]], lean: 0.45 },
    { on: 'top', from: 0.8, to: 0.86, shape: [[0, 0.005], [0.5, 0.022], [1, 0.012]], lean: 0.8 },
    { on: 'bottom', from: 0.6, to: 0.72, shape: [[0, 0.01], [0.25, 0.055], [0.6, 0.02], [1, 0.005]], lean: 0.6 },
    { on: 'bottom', from: 0.8, to: 0.86, shape: [[0, 0.005], [0.5, 0.02], [1, 0.012]], lean: 0.8 },
  ],
  pectoral: { at: 0.31, y: -0.032, length: 0.17, width: 0.03, sickle: 1 }, pelvic: { at: 0.32, length: 0.12, thin: true },
};
const B = { // barracudas: torpedo largo con mandíbula saliente
  top: [[0, 0.006], [0.08, 0.026], [0.2, 0.045], [0.4, 0.058], [0.65, 0.05], [0.82, 0.028], [0.9, 0.021]],
  bottom: [[0, 0.008], [0.08, 0.026], [0.2, 0.043], [0.4, 0.056], [0.65, 0.048], [0.82, 0.027], [0.9, 0.021]],
  width: 0.042, eye: [0.135, 0.013, 0.0125], mouth: [0.12, 0.004], stiff: 0.25,
  tail: { span: 0.095, sweep: 0.105, notch: 0.05 },
  fins: [
    { on: 'top', from: 0.4, to: 0.49, shape: [[0, 0.02], [0.2, 0.05], [1, 0.006]], lean: 0.6, spikes: 5 },
    { on: 'top', from: 0.66, to: 0.77, shape: [[0, 0.02], [0.25, 0.062], [1, 0.012]], lean: 0.7 },
    { on: 'bottom', from: 0.67, to: 0.77, shape: [[0, 0.02], [0.25, 0.058], [1, 0.012]], lean: 0.7 },
  ],
  pectoral: { at: 0.28, y: -0.008, length: 0.085, width: 0.032 }, pelvic: { at: 0.38, length: 0.05 },
};

// --- Pintura -------------------------------------------------------------------------------
// p: { c: contexto, X(s), Y(t) (t: 0 lomo, 1 vientre), rnd }
const dot = (p, s, t, r, color, alpha = 1, squash = 1) => {
  p.c.globalAlpha = alpha;
  p.c.fillStyle = color;
  p.c.beginPath();
  p.c.ellipse(p.X(s), p.Y(t), r * 1024, r * 1024 * squash, 0, 0, 7);
  p.c.fill();
  p.c.globalAlpha = 1;
};
const stroke = (p, points, width, color, alpha = 1, blur = 0) => {
  p.c.save();
  p.c.globalAlpha = alpha;
  p.c.strokeStyle = color;
  p.c.lineWidth = width * 1024;
  p.c.lineCap = 'round';
  p.c.lineJoin = 'round';
  if (blur) { // borde difuso sin filter, que Safari no admite
    p.c.globalAlpha = alpha / 5;
    for (let i = 1; i <= 5; i++) {
      p.c.lineWidth = width * 1024 * (0.45 + (i / 5) * (0.55 + blur));
      trace(p, points);
    }
  } else trace(p, points);
  p.c.restore();
};
function trace(p, points) {
  p.c.beginPath();
  points.forEach(([s, t], i) => {
    const x = p.X(s);
    const y = p.Y(t);
    if (i === 0) p.c.moveTo(x, y);
    else if (i === points.length - 1) p.c.lineTo(x, y);
    else {
      const [s1, t1] = points[i + 1];
      p.c.quadraticCurveTo(x, y, (x + p.X(s1)) / 2, (y + p.Y(t1)) / 2);
    }
  });
  p.c.stroke();
}
const bars = (p, from, to, count, t0, t1, width, color, alpha, lean = 0, blur = 0.8) => {
  for (let i = 0; i < count; i++) {
    const s = from + ((to - from) * (i + 0.5)) / count;
    stroke(p, [[s, t0], [s + lean * 0.5, (t0 + t1) / 2], [s + lean, t1 * (0.94 + 0.12 * p.rnd())]], width * (0.85 + 0.3 * p.rnd()), color, alpha, blur);
  }
};
const speckle = (p, count, s0, s1, t0, t1, r0, r1, color, alpha) => {
  for (let i = 0; i < count; i++) dot(p, s0 + (s1 - s0) * p.rnd(), t0 + (t1 - t0) * p.rnd(), r0 + (r1 - r0) * p.rnd(), color, alpha * (0.5 + 0.5 * p.rnd()));
};
const scutes = (p, color) => {
  for (let i = 0; i < 26; i++) stroke(p, [[0.62 + i * 0.0105, 0.485], [0.626 + i * 0.0105, 0.5], [0.62 + i * 0.0105, 0.515]], 0.0022, color, 0.6);
};

// colors: degradado lomo -> vientre · fin: [base, borde] · sheen: plata · scales: tamaño (por talla)
export const LOOKS = {
  crevalle: { ...J,
    colors: [[0, '#3f4d3c'], [0.2, '#66755a'], [0.4, '#a9ab8c'], [0.62, '#cdc391'], [0.82, '#d9bb55'], [1, '#d6b24a']],
    fin: { dorsal: ['#6d6a35', '#4d4a2a'], anal: ['#d0a636', '#b98e2a'], tail: ['#c9a02e', '#8f7527'], side: ['#c3a24a', '#a98a3a'] },
    iris: '#b7a35c', sheen: 0.75, scales: 127,
    paint(p) { dot(p, 0.235, 0.4, 0.014, '#15140f', 0.9, 1.2); dot(p, 0.285, 0.58, 0.02, '#1d1a12', 0.55); scutes(p, '#4c4a35'); } },
  snapper: {
    top: [[0, 0.012], [0.05, 0.05], [0.13, 0.1], [0.27, 0.15], [0.45, 0.138], [0.65, 0.088], [0.8, 0.044], [0.88, 0.034]],
    bottom: [[0, 0.012], [0.05, 0.036], [0.15, 0.08], [0.32, 0.115], [0.52, 0.105], [0.68, 0.07], [0.8, 0.042], [0.88, 0.034]],
    width: 0.07, eye: [0.135, 0.046, 0.0205], mouth: [0.11, 0.018], stiff: 0.35, tail: { span: 0.135, sweep: 0.115, notch: 0.072 },
    fins: [
      { on: 'top', from: 0.26, to: 0.8, shape: [[0, 0.02], [0.15, 0.068], [0.35, 0.07], [0.58, 0.046], [0.8, 0.058], [1, 0.02]], lean: 0.45, spikes: 10 },
      { on: 'bottom', from: 0.62, to: 0.78, shape: [[0, 0.02], [0.3, 0.07], [0.7, 0.06], [1, 0.02]], lean: 0.6, spikes: 2 },
    ],
    pectoral: { at: 0.29, y: -0.03, length: 0.2, width: 0.055, sickle: 0.6 }, pelvic: { at: 0.31, length: 0.12 },
    colors: [[0, '#8e2b27'], [0.22, '#b5433b'], [0.5, '#cf6a5d'], [0.75, '#e2a294'], [1, '#ecd0c4']],
    fin: { dorsal: ['#b8473d', '#7f231f'], anal: ['#d07a6c', '#b34a40'], tail: ['#b2413a', '#741f1d'], side: ['#d9877a', '#c45f54'] },
    iris: '#b4371f', sheen: 0.4, scales: 78,
    paint(p) { for (let i = 0; i < 11; i++) stroke(p, [[0.28 + i * 0.05, 0.1 + 0.02 * i / 11], [0.33 + i * 0.05, 0.03]], 0.004, '#7f2421', 0.35, 1); } },
  rooster: { ...J,
    top: [[0, 0.012], [0.05, 0.06], [0.14, 0.108], [0.32, 0.135], [0.55, 0.108], [0.75, 0.05], [0.88, 0.02]],
    bottom: [[0, 0.012], [0.06, 0.045], [0.2, 0.088], [0.4, 0.112], [0.57, 0.095], [0.75, 0.045], [0.88, 0.02]],
    width: 0.06, eye: [0.115, 0.03, 0.014], stiff: 0.45,
    fins: [
      { on: 'top', from: 0.48, to: 0.84, shape: [[0, 0.01], [0.12, 0.062], [0.3, 0.03], [1, 0.012]], lean: 0.7 },
      { on: 'bottom', from: 0.54, to: 0.84, shape: [[0, 0.01], [0.12, 0.058], [0.3, 0.028], [1, 0.012]], lean: 0.7 },
    ],
    comb: { from: 0.27, to: 0.42, heights: [0.16, 0.26, 0.31, 0.29, 0.23, 0.16, 0.09] },
    pectoral: { at: 0.26, y: -0.02, length: 0.2, width: 0.045, sickle: 1 },
    colors: [[0, '#3d5162'], [0.18, '#64798a'], [0.4, '#aab7bd'], [0.7, '#d2d7d5'], [1, '#e4e2d8']],
    fin: { dorsal: ['#5c6b74', '#28323a'], anal: ['#c3c6bd', '#8c9290'], tail: ['#6d7a80', '#2c363d'], side: ['#b9b9a4', '#6f7a7a'] },
    iris: '#b9a765', sheen: 0.85, scales: 144,
    paint(p) {
      stroke(p, [[0.27, 0.0], [0.33, 0.3], [0.5, 0.5], [0.7, 0.46], [0.88, 0.42]], 0.022, '#1b2831', 0.95, 0.5);
      stroke(p, [[0.4, 0.0], [0.47, 0.22], [0.62, 0.3], [0.8, 0.25], [0.88, 0.22]], 0.02, '#1b2831', 0.95, 0.5);
      stroke(p, [[0.2, 0.02], [0.215, 0.35], [0.22, 0.6]], 0.012, '#26333c', 0.6, 0.8);
      stroke(p, [[0.09, 0.04], [0.12, 0.3]], 0.01, '#26333c', 0.55, 0.8);
      dot(p, 0.27, 0.56, 0.014, '#171d22', 0.8);
    } },
  dorado: {
    top: [[0, 0.03], [0.02, 0.075], [0.07, 0.112], [0.18, 0.128], [0.4, 0.108], [0.65, 0.066], [0.82, 0.028], [0.89, 0.016]],
    bottom: [[0, 0.035], [0.04, 0.058], [0.15, 0.085], [0.35, 0.09], [0.6, 0.064], [0.8, 0.028], [0.89, 0.016]],
    width: 0.045, eye: [0.088, -0.006, 0.0125], mouth: [0.07, 0.036], stiff: 0.2, tail: { span: 0.15, sweep: 0.17, notch: 0.035 },
    fins: [
      { on: 'top', from: 0.09, to: 0.85, shape: [[0, 0.02], [0.12, 0.085], [0.3, 0.098], [0.6, 0.065], [0.9, 0.034], [1, 0.012]], lean: 0.5, spikes: 20 },
      { on: 'bottom', from: 0.44, to: 0.85, shape: [[0, 0.02], [0.1, 0.048], [0.5, 0.032], [1, 0.012]], lean: 0.6, spikes: 10 },
    ],
    pectoral: { at: 0.19, y: -0.02, length: 0.12, width: 0.034, sickle: 1 }, pelvic: { at: 0.21, length: 0.12 },
    colors: [[0, '#17645f'], [0.16, '#2f8a63'], [0.36, '#8fae3a'], [0.6, '#c9bf3d'], [0.85, '#dcc04a'], [1, '#d9cf8e']],
    fin: { dorsal: ['#1f6f86', '#163f6b'], anal: ['#b8a83c', '#5d8a6a'], tail: ['#c6b339', '#a58a2a'], side: ['#7fa2a0', '#3f7f93'] },
    iris: '#c8b04a', sheen: 0.55, scales: 150,
    paint(p) { speckle(p, 170, 0.12, 0.84, 0.3, 0.9, 0.0016, 0.0042, '#1c5f86', 0.85); speckle(p, 60, 0.1, 0.8, 0.06, 0.35, 0.002, 0.004, '#0f3f55', 0.5); } },
  sailfish: { ...M,
    top: M.top.map(([s, h]) => [s, h * 0.82]), bottom: M.bottom.map(([s, h]) => [s, h * 0.8]), stiff: 0.6,
    fins: [
      { on: 'top', from: 0.265, to: 0.73, shape: [[0, 0.05], [0.12, 0.15], [0.35, 0.195], [0.6, 0.21], [0.82, 0.15], [1, 0.02]], lean: 0.25, spikes: 26, sail: true },
      ...M.fins.slice(1),
    ],
    pelvic: { at: 0.32, length: 0.24, thin: true },
    colors: [[0, '#141f47'], [0.25, '#22356b'], [0.42, '#5a6d8c'], [0.6, '#a5adae'], [1, '#d5d6cf']],
    fin: { dorsal: ['#1e2f78', '#141d52'], anal: ['#34415f', '#1b2440'], tail: ['#2a3350', '#161c33'], side: ['#3a4562', '#1b2440'] },
    iris: '#8f9aa0', sheen: 0.65, scales: 187.5,
    paint(p) { for (let i = 0; i < 17; i++) for (let j = 0; j < 8; j++) dot(p, 0.32 + i * 0.033 + j * 0.0015, 0.13 + j * 0.075, 0.0024, '#8db4d8', 0.6); } },
  yellowfin: { ...T,
    fins: [T.fins[0], { ...T.fins[1], shape: [[0, 0.03], [0.55, 0.23], [1, 0.01]], lean: 1.05 }, { ...T.fins[2], shape: [[0, 0.03], [0.55, 0.23], [1, 0.01]], lean: 1.05 }],
    pectoral: { ...T.pectoral, length: 0.29 },
    colors: [[0, '#10233c'], [0.22, '#1d3b5c'], [0.34, '#8f8a3e'], [0.42, '#c0a640'], [0.52, '#a9b0ab'], [0.75, '#c9ceca'], [1, '#dcdad0']],
    fin: { dorsal: ['#c9a52c', '#d9b935'], anal: ['#c9a52c', '#dcbf3c'], tail: ['#7a6d2c', '#a08a2e'], side: ['#3d4a4c', '#7d7434'] },
    iris: '#a7adab', sheen: 0.8, scales: 187.5,
    paint(p) { for (let i = 0; i < 19; i++) for (let j = 0; j < 7; j++) if (i % 2 || j % 2) dot(p, 0.4 + i * 0.022, 0.62 + j * 0.05, 0.0032, '#f0f0e6', 0.5, i % 2 ? 1.8 : 0.8); } },
  bluefin: { ...T,
    top: T.top.map(([s, h]) => [s, h * 1.08]), bottom: T.bottom.map(([s, h]) => [s, h * 1.1]), width: 0.105,
    pectoral: { ...T.pectoral, length: 0.13 },
    colors: [[0, '#0d1826'], [0.25, '#1b3044'], [0.42, '#4e6a78'], [0.6, '#93a3a6'], [0.8, '#bfc5c2'], [1, '#d3d2ca']],
    fin: { dorsal: ['#4b5358', '#2c353b'], anal: ['#8d9492', '#a59a62'], tail: ['#1c262e', '#131a20'], side: ['#39454c', '#222b31'] },
    iris: '#9aa3a3', sheen: 0.75, scales: 200,
    paint(p) { bars(p, 0.4, 0.85, 12, 0.6, 0.92, 0.004, '#e8ebe6', 0.4); } },
  blueMarlin: { ...M,
    colors: [[0, '#0e1c48'], [0.28, '#1a357c'], [0.42, '#3f66a0'], [0.52, '#93a3ad'], [0.75, '#c4c9c6'], [1, '#d9d8d0']],
    fin: { dorsal: ['#1b2f6e', '#101b45'], anal: ['#25356a', '#141d42'], tail: ['#1b2547', '#10172f'], side: ['#2d3b5e', '#161f3c'] },
    iris: '#8d989d', sheen: 0.7, scales: 187.5,
    paint(p) { bars(p, 0.31, 0.88, 15, 0.1, 0.62, 0.006, '#7fb0dd', 0.55, 0.004); } },
  blackMarlin: { ...M,
    top: M.top.map(([s, h]) => [s, h * (s > 0.24 && s < 0.5 ? 1.1 : 1)]),
    colors: [[0, '#0b1a3a'], [0.3, '#173a72'], [0.44, '#4c7ca6'], [0.55, '#a3b1b5'], [0.78, '#cbcfca'], [1, '#dedcd2']],
    fin: { dorsal: ['#1a3a78', '#0f2047'], anal: ['#1e2f55', '#121c36'], tail: ['#17233f', '#0e162a'], side: ['#26365a', '#141d36'] },
    iris: '#8d989d', sheen: 0.75, scales: 187.5,
    paint(p) { for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) dot(p, 0.32 + i * 0.041, 0.14 + j * 0.07, 0.0035, '#86bde6', 0.5, 1.6); } },
  stripedMarlin: { ...M,
    top: M.top.map(([s, h]) => [s, h * 0.93]), bottom: M.bottom.map(([s, h]) => [s, h * 0.92]),
    fins: [{ ...M.fins[0], shape: [[0, 0.03], [0.08, 0.125], [0.2, 0.065], [0.5, 0.034], [1, 0.01]] }, ...M.fins.slice(1)],
    colors: [[0, '#12214a'], [0.28, '#23407c'], [0.42, '#5a7aa6'], [0.55, '#a8b3b8'], [0.8, '#cfd1cb'], [1, '#dddbd2']],
    fin: { dorsal: ['#2a4590', '#152558'], anal: ['#26376a', '#141e42'], tail: ['#1d2a4e', '#111a33'], side: ['#2f3f66', '#18223f'] },
    iris: '#8d989d', sheen: 0.7, scales: 187.5,
    paint(p) { bars(p, 0.3, 0.88, 16, 0.06, 0.8, 0.012, '#8fb6ea', 0.75, 0.006, 0.5); } },
  corvina: {
    top: [[0, 0.02], [0.05, 0.05], [0.15, 0.095], [0.29, 0.135], [0.48, 0.115], [0.68, 0.066], [0.82, 0.036], [0.89, 0.029]],
    bottom: [[0, 0.018], [0.05, 0.036], [0.16, 0.068], [0.35, 0.09], [0.55, 0.082], [0.72, 0.05], [0.82, 0.034], [0.89, 0.029]],
    width: 0.064, eye: [0.11, 0.037, 0.0145], mouth: [0.085, 0.022], stiff: 0.35, tail: { span: 0.085, sweep: 0.07, notch: 0.1 },
    fins: [
      { on: 'top', from: 0.27, to: 0.47, shape: [[0, 0.03], [0.25, 0.092], [0.6, 0.06], [1, 0.012]], lean: 0.5, spikes: 9 },
      { on: 'top', from: 0.48, to: 0.84, shape: [[0, 0.025], [0.15, 0.05], [0.8, 0.045], [1, 0.02]], lean: 0.55 },
      { on: 'bottom', from: 0.6, to: 0.71, shape: [[0, 0.03], [0.3, 0.07], [1, 0.02]], lean: 0.6, spikes: 2 },
    ],
    pectoral: { at: 0.28, y: -0.03, length: 0.15, width: 0.05 }, pelvic: { at: 0.3, length: 0.11 },
    colors: [[0, '#5b4a3a'], [0.25, '#8b7760'], [0.5, '#b7a488'], [0.75, '#d0c4ac'], [1, '#e0d8c8']],
    fin: { dorsal: ['#7d6a52', '#4a3c2e'], anal: ['#b08a5a', '#8c6a44'], tail: ['#8a7356', '#54442f'], side: ['#b99a6c', '#97784f'] },
    iris: '#a08a50', sheen: 0.45, scales: 85,
    paint(p) {
      for (let i = 0; i < 20; i++) for (let j = 0; j < 11; j++) dot(p, 0.24 + i * 0.031 + (0.55 - j * 0.05) * 0.06, 0.06 + j * 0.056, 0.0032, '#4d3b2b', 0.5 - j * 0.028, 0.8);
      dot(p, 0.25, 0.5, 0.012, '#2e241b', 0.5);
    } },
  pompano: { ...J,
    top: [[0, 0.03], [0.04, 0.085], [0.12, 0.15], [0.32, 0.195], [0.55, 0.14], [0.76, 0.045], [0.88, 0.018]],
    bottom: [[0, 0.03], [0.05, 0.07], [0.16, 0.135], [0.36, 0.175], [0.55, 0.135], [0.76, 0.043], [0.88, 0.018]],
    width: 0.055, eye: [0.105, 0.03, 0.0175], mouth: [0.06, 0.03],
    fins: [
      { on: 'top', from: 0.43, to: 0.85, shape: [[0, 0.02], [0.1, 0.17], [0.24, 0.05], [0.6, 0.024], [1, 0.008]], lean: 1 },
      { on: 'bottom', from: 0.47, to: 0.85, shape: [[0, 0.02], [0.1, 0.16], [0.24, 0.048], [0.6, 0.022], [1, 0.008]], lean: 1 },
    ],
    pectoral: { at: 0.27, y: -0.02, length: 0.16, width: 0.045 }, pelvic: { at: 0.28, length: 0.06 },
    colors: [[0, '#5e7484'], [0.2, '#8ba0ab'], [0.45, '#c2cbcd'], [0.8, '#d9dbd4'], [1, '#ddd2a4']],
    fin: { dorsal: ['#6f7d84', '#323c44'], anal: ['#c6b978', '#7f7a5a'], tail: ['#7c8a90', '#3a454c'], side: ['#c3bd93', '#8f9280'] },
    iris: '#b0b4ac', sheen: 0.9, scales: 161, paint(p) { bars(p, 0.36, 0.6, 4, 0.2, 0.5, 0.006, '#4c5f6b', 0.35); } },
  lookdown: { ...J,
    top: [[0, -0.02], [0.02, 0.1], [0.06, 0.2], [0.16, 0.245], [0.34, 0.205], [0.56, 0.115], [0.76, 0.036], [0.87, 0.014]],
    bottom: [[0, 0.13], [0.03, 0.165], [0.12, 0.215], [0.3, 0.22], [0.5, 0.15], [0.76, 0.038], [0.87, 0.014]],
    width: 0.036, eye: [0.115, 0.06, 0.021], mouth: [0.055, 0.12], stiff: 0.5, tail: { span: 0.15, sweep: 0.13, notch: 0.04 },
    fins: [
      { on: 'top', from: 0.42, to: 0.84, shape: [[0, 0.02], [0.08, 0.27], [0.2, 0.06], [0.6, 0.026], [1, 0.008]], lean: 1.15 },
      { on: 'bottom', from: 0.42, to: 0.84, shape: [[0, 0.02], [0.08, 0.2], [0.2, 0.05], [0.6, 0.024], [1, 0.008]], lean: 1.1 },
    ],
    pectoral: { at: 0.27, y: -0.05, length: 0.21, width: 0.045, sickle: 1 }, pelvic: { at: 0.29, length: 0.04 },
    colors: [[0, '#6b8090'], [0.15, '#9db0ba'], [0.4, '#ccd5d6'], [1, '#e2e4de']],
    fin: { dorsal: ['#8b979c', '#4c585f'], anal: ['#a7b0b0', '#6b767b'], tail: ['#9aa27c', '#6f764f'], side: ['#c2c8c4', '#8d979a'] },
    iris: '#a9a48a', sheen: 1, scales: 0, paint(p) { bars(p, 0.2, 0.7, 5, 0.05, 0.5, 0.012, '#8296a2', 0.25, 0.01, 1.4); } },
  greatBarracuda: { ...B,
    colors: [[0, '#3a4a47'], [0.22, '#64766f'], [0.42, '#a4afaa'], [0.7, '#cfd3cd'], [1, '#e0dfd6']],
    fin: { dorsal: ['#59655f', '#262e2d'], anal: ['#6d7873', '#2b3332'], tail: ['#3c4745', '#1a2020'], side: ['#a3aaa2', '#6d7671'] },
    iris: '#a89d6a', sheen: 0.8, scales: 161,
    paint(p) {
      bars(p, 0.27, 0.86, 20, 0.04, 0.34, 0.006, '#2c3836', 0.45, 0.004);
      for (let i = 0; i < 11; i++) dot(p, 0.45 + 0.42 * p.rnd(), 0.6 + 0.25 * p.rnd(), 0.005 + 0.006 * p.rnd(), '#1b2120', 0.75, 1.3);
    } },
  yellowJack: { ...J,
    top: J.top.map(([s, h]) => [s, h * 0.94]),
    colors: [[0, '#4a5b34'], [0.2, '#7c8a3f'], [0.42, '#bdb04a'], [0.7, '#dcc557'], [1, '#e3d68e']],
    fin: { dorsal: ['#b79a2f', '#8f7a2a'], anal: ['#d6b63a', '#c29c2d'], tail: ['#d2ad2c', '#b58f25'], side: ['#d8bf55', '#bfa03a'] },
    iris: '#c5ab4a', sheen: 0.6, scales: 136, paint(p) { scutes(p, '#6d6430'); speckle(p, 40, 0.3, 0.8, 0.1, 0.4, 0.002, 0.004, '#4f5c34', 0.3); } },
  bigeyeJack: { ...J,
    eye: [0.11, 0.036, 0.0235],
    colors: [[0, '#455a68'], [0.2, '#718794'], [0.42, '#b4c1c5'], [0.75, '#d6dbd8'], [1, '#e6e5de']],
    fin: { dorsal: ['#5c6a70', '#2a3338'], anal: ['#b7b48a', '#8b8a68'], tail: ['#b59c3c', '#7a6a2c'], side: ['#c5c8bd', '#9ba19a'] },
    iris: '#c2ba94', sheen: 0.95, scales: 144, paint(p) { dot(p, 0.238, 0.36, 0.008, '#14181a', 0.9); scutes(p, '#2f3a40'); } },
  pacificBarracuda: { ...B,
    top: B.top.map(([s, h]) => [s, h * 0.9]), bottom: B.bottom.map(([s, h]) => [s, h * 0.9]), eye: [0.14, 0.012, 0.0135],
    colors: [[0, '#4d5346'], [0.22, '#7c8271'], [0.4, '#b3b7a8'], [0.7, '#d3d4ca'], [1, '#e2dfd4']],
    fin: { dorsal: ['#8a8660', '#66633f'], anal: ['#a39c6c', '#7f7a50'], tail: ['#a4934a', '#6f6536'], side: ['#b5b195', '#8c8a6c'] },
    iris: '#b0a468', sheen: 0.8, scales: 137.5,
    paint(p) { stroke(p, [[0.24, 0.4], [0.5, 0.44], [0.89, 0.48]], 0.004, '#5b5f4e', 0.55, 0.6); } },
  sawtoothBarracuda: { ...B,
    top: B.top.map(([s, h]) => [s, h * 0.95]), bottom: B.bottom.map(([s, h]) => [s, h * 0.95]),
    colors: [[0, '#33464f'], [0.22, '#5d747d'], [0.42, '#a5b3b6'], [0.7, '#d0d6d5'], [1, '#e3e3dc']],
    fin: { dorsal: ['#59676c', '#2b363a'], anal: ['#98a3a2', '#5f6b6d'], tail: ['#7f8154', '#3f4636'], side: ['#aeb6b2', '#7a8585'] },
    iris: '#b3ab7e', sheen: 0.9, scales: 131.25,
    paint(p) {
      for (let i = 0; i < 20; i++) {
        const s = 0.25 + i * 0.031;
        stroke(p, [[s, 0.06], [s + 0.02, 0.42], [s + 0.002, 0.68]], 0.0075, '#2a3a42', 0.7, 0.5);
      }
    } },
};
