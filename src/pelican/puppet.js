// Marionetas 2D de los diálogos (el pelícano y el biólogo): animan sus dibujos sin redibujarlos.
// Boca y ala (o mano) se deforman con unos pocos fotogramas calculados una sola vez; el parpadeo y la
// respiración se pintan encima. Las medidas van en píxeles del dibujo original (864 x 1152).
const FULL = [864, 1152];
const SCALE = 0.7; // resolución de trabajo
export const SIZE = FULL.map((v) => Math.round(v * SCALE));

const PELICAN = {
  talk: {
    file: 'pelicano-habla.webp',
    // Ángulos en grados desde la bisagra: borde del pico de arriba, borde y panza del de abajo, y cuello.
    beak: { box: [240, 180, 365, 385], hinge: [565, 262], flip: -1, angles: [35, 39.5, 66, 92], reach: [400, 215], close: 3.6, open: -6 },
    wing: { box: [10, 425, 350, 480], pivot: [325, 760], span: [90, 230], swing: 5, area: [[0, 400], [238, 400], [238, 440], [330, 607], [365, 700], [365, 915], [0, 915]], hold: () => 1 },
    eyes: [[529, 227, 17, 16], [455, 217, 7, 15]],
    lid: '#b98079',
  },
  wow: {
    file: 'pelicano-sorpresa.webp',
    beak: { box: [340, 300, 400, 460], hinge: [378, 338], flip: 1, angles: [37, 47, 66, 92], reach: [400, 250], close: 7, open: -3 },
    wing: { box: [10, 200, 292, 690], pivot: [215, 800], span: [90, 260], swing: -3.5, area: [[0, 190], [243, 190], [243, 378], [310, 392], [318, 500], [318, 900], [0, 900]], hold: (x, y) => 1 - smooth(440, 560, y) * smooth(245, 300, x) },
    eyes: [[412, 302, 19, 21], [497, 293, 10, 18]],
    lid: '#a98784',
  },
};
/** Martín, el biólogo: habla bajando la mandíbula y saluda con la mano. */
export const BIOLOGIST = {
  talk: {
    file: 'biologo.webp',
    beak: { box: [350, 335, 225, 145], map: jawMap, close: -9, open: 8 },
    wing: { box: [10, 340, 300, 490], pivot: [235, 770], span: [60, 210], swing: 4.5, area: [[0, 340], [300, 340], [300, 470], [235, 600], [225, 640], [240, 690], [305, 740], [305, 830], [0, 830]], hold: () => 1 },
    eyes: [[420, 268, 17, 8], [500, 266, 18, 8]],
    lid: '#cf9670',
  },
};
const BEAK_FRAMES = 7;
const WING_FRAMES = 7;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Copia `box` deformada: from(x, y) dice de qué punto del dibujo sale cada píxel. */
function warp(image, box, from) {
  const [bx, by, bw, bh] = box.map((v) => Math.round(v * SCALE));
  const out = canvasOf(bw, bh);
  const c = out.getContext('2d');
  const target = c.createImageData(bw, bh);
  const { data, width, height } = image;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    let [u, v] = from((x + bx) / SCALE, (y + by) / SCALE);
    u = clamp(u * SCALE, 0, width - 1.001);
    v = clamp(v * SCALE, 0, height - 1.001);
    const i = u | 0;
    const j = v | 0;
    const fx = u - i;
    const fy = v - j;
    const a = (j * width + i) * 4;
    const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
    const at = [a, a + 4, a + width * 4, a + width * 4 + 4];
    let r = 0; let g = 0; let b = 0; let alpha = 0;
    for (let k = 0; k < 4; k++) { // se mezcla con el color multiplicado por el alfa: sin halos en el borde
      const m = w[k] * data[at[k] + 3];
      r += data[at[k]] * m;
      g += data[at[k] + 1] * m;
      b += data[at[k] + 2] * m;
      alpha += m;
    }
    const o = (y * bw + x) * 4;
    if (alpha > 0) {
      target.data[o] = r / alpha;
      target.data[o + 1] = g / alpha;
      target.data[o + 2] = b / alpha;
      target.data[o + 3] = alpha;
    }
  }
  c.putImageData(target, 0, 0);
  return out;
}

/** Mandíbula de una cara de frente: el labio de abajo y el mentón bajan `drop` píxeles; los dientes no se mueven. */
function jawMap(_, drop) {
  return (x, y) => [x, y - drop * smooth(355, 373, y) * smooth(474, 436, y) * smooth(108, 42, Math.abs(x - 463))];
}

/** Baja o sube la mandíbula girándola en la bisagra; la boca y el cuello se estiran para acompañar. */
const beakMap = ({ hinge: [hx, hy], flip, angles: [top, lip, belly, neck], reach }, turn) => (x, y) => {
  const dx = (x - hx) * flip;
  const dy = y - hy;
  const r = Math.hypot(dx, dy);
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  // La mandíbula es larga y la papada corta: más allá está la camisa, que no se mueve.
  const long = reach[0] + (reach[1] - reach[0]) * clamp((a - lip) / (belly - lip), 0, 1);
  if (a <= top || a >= neck || r < 1 || r > long * 1.25) return [x, y];
  const from = [top, lip - turn, belly - turn, neck];
  const to = [top, lip, belly, neck];
  let i = 0;
  while (a > from[i + 1]) i++;
  const goal = to[i] + ((a - from[i]) / (from[i + 1] - from[i])) * (to[i + 1] - to[i]);
  const angle = (a + (goal - a) * smooth(4, 60, r) * (1 - smooth(long, long * 1.25, r))) * Math.PI / 180;
  return [hx + Math.cos(angle) * r * flip, hy + Math.sin(angle) * r];
};
const within = (area, x, y) => area.reduce((inside, [ax, ay], i) => {
  const [bx, by] = area[(i + 1) % area.length];
  return (ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !inside : inside;
}, false);
const wingMap = ({ pivot: [px, py], span, area, hold }, degrees) => (x, y) => {
  const r = Math.hypot(x - px, y - py);
  const a = (-degrees * Math.PI / 180) * smooth(span[0], span[1], r) * smooth(py + 60, py - 80, y) * hold(x, y);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const u = px + (x - px) * c - (y - py) * s;
  const v = py + (x - px) * s + (y - py) * c;
  return within(area, u, v) ? [u, v] : [0, 0]; // fuera del ala no se copia nada (la esquina es transparente)
};

async function load(pose) {
  const picture = new Image();
  picture.src = new URL(`../../assets/${pose.file}`, import.meta.url).href;
  await picture.decode();
  const base = canvasOf(...SIZE);
  const c = base.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(picture, 0, 0, ...SIZE);
  return { base, pixels: c.getImageData(0, 0, ...SIZE) };
}

/** poses: PELICAN o BIOLOGIST. update(dt) avanza y draw() deja el dibujo en `canvas`. */
export function createPuppet(poses = PELICAN) {
  const canvas = canvasOf(...SIZE);
  const c = canvas.getContext('2d');
  const sheets = {};
  let ready = false;
  let pose = 'talk';
  let clock = 0;
  let talking = false;
  let jaw = 0;       // 0 cerrado .. 1 abierto
  let wave = 0;      // -1..1
  let blink = 2;     // s hasta el próximo parpadeo
  let lid = 0;

  /** Carga los dibujos y calcula los fotogramas, poco a poco para no dar tirones. */
  async function prepare() {
    for (const [name, def] of Object.entries(poses)) {
      const { base, pixels } = await load(def);
      const sheet = { base, beak: [], wing: [] };
      const add = async (list, box, map) => {
        list.push(warp(pixels, box, map));
        await new Promise((resolve) => setTimeout(resolve, 30));
      };
      for (let i = 0; i < BEAK_FRAMES; i++) await add(sheet.beak, def.beak.box, (def.beak.map ?? beakMap)(def.beak, def.beak.close + ((def.beak.open - def.beak.close) * i) / (BEAK_FRAMES - 1)));
      for (let i = 0; i < WING_FRAMES; i++) await add(sheet.wing, def.wing.box, wingMap(def.wing, def.wing.swing * ((2 * i) / (WING_FRAMES - 1) - 1)));
      sheets[name] = sheet;
      ready = true;
    }
  }

  function update(dt) {
    clock += dt;
    // Al hablar el pico sigue sílabas irregulares; callado queda casi cerrado.
    const syllable = 0.5 + 0.5 * Math.sin(clock * 17 + 2.2 * Math.sin(clock * 5.3));
    const want = talking ? 0.12 + 0.88 * syllable * (0.55 + 0.45 * Math.sin(clock * 3.1) ** 2) : pose === 'wow' ? 0.75 : 0.06 + 0.05 * Math.sin(clock * 1.7);
    jaw += (want - jaw) * Math.min(1, dt * 22);
    const gesture = talking ? Math.sin(clock * 4.4) * 0.8 : 0.25 * Math.sin(clock * 1.7);
    wave += (gesture - wave) * Math.min(1, dt * 6);
    blink -= dt;
    if (blink < -0.17) blink = Math.random() < 0.18 ? 0.12 : 1.8 + Math.random() * 3.4; // a veces, doble
    lid = blink < 0 ? Math.sin((-blink / 0.17) * Math.PI) : 0;
  }

  const layer = canvasOf(...SIZE);
  const l = layer.getContext('2d');
  function draw() {
    const sheet = sheets[pose] ?? sheets.talk;
    if (!sheet) return false;
    const def = poses[sheets[pose] ? pose : 'talk'];
    l.clearRect(0, 0, ...SIZE);
    l.drawImage(sheet.base, 0, 0);
    const patch = (frames, box, t) => {
      const [x, y, w, h] = box.map((v) => Math.round(v * SCALE));
      l.clearRect(x, y, w, h);
      l.drawImage(frames[Math.round(clamp(t, 0, 1) * (frames.length - 1))], x, y);
    };
    patch(sheet.beak, def.beak.box, jaw);
    l.save(); // el ala solo pinta en su parte: las dos cajas se solapan
    l.beginPath();
    for (const [x, y] of def.wing.area) l.lineTo(x * SCALE, y * SCALE);
    l.clip();
    patch(sheet.wing, def.wing.box, (wave + 1) / 2);
    l.restore();
    if (lid > 0.05) for (const [x, y, rx, ry] of def.eyes) {
      l.save();
      l.beginPath();
      l.ellipse(x * SCALE, y * SCALE, rx * SCALE, ry * SCALE, 0, 0, 7);
      l.clip();
      const edge = y - ry + 2 * ry * lid;
      l.fillStyle = def.lid;
      l.fillRect((x - rx) * SCALE, (y - ry) * SCALE, 2 * rx * SCALE, (edge - y + ry) * SCALE);
      l.restore();
      l.strokeStyle = '#1d1917';
      l.lineWidth = 3 * SCALE;
      l.beginPath();
      l.ellipse(x * SCALE, (y - ry * 0.75 + ry * lid) * SCALE, rx * 0.98 * SCALE, ry * 0.42 * SCALE, 0, 0.1, Math.PI - 0.1);
      l.stroke();
    }
    // Respira: el pecho se ensancha y sube la cabeza; la cintura no se mueve.
    const breath = 0.5 - 0.5 * Math.cos(clock * (talking ? 2.6 : 1.75));
    const lift = 9 * SCALE * breath;
    const [w, h] = SIZE;
    const waist = Math.round(1000 * SCALE);
    const neck = Math.round(500 * SCALE);
    const wide = 1 + 0.011 * breath;
    c.clearRect(0, 0, w, h);
    c.drawImage(layer, 0, 0, w, neck, (w * (1 - wide)) / 2, -lift, w * wide, neck + 0.5);
    c.drawImage(layer, 0, neck, w, waist - neck, (w * (1 - wide)) / 2, neck - lift, w * wide, waist - neck + lift + 0.5);
    c.drawImage(layer, 0, waist, w, h - waist, (w * (1 - wide)) / 2, waist, w * wide, h - waist);
    return true;
  }

  /** Retrato para el botón, reducido por mitades para que no salga con dientes. */
  function face(size) {
    let from = sheets.talk.base;
    let box = [375, 80, 320, 320].map((v) => v * SCALE);
    for (let w = box[2]; w > size;) {
      w = Math.max(size, w / 2);
      const next = canvasOf(Math.round(w), Math.round(w));
      const n = next.getContext('2d');
      n.imageSmoothingQuality = 'high';
      n.drawImage(from, ...box, 0, 0, next.width, next.height);
      [from, box] = [next, [0, 0, next.width, next.height]];
    }
    return from;
  }

  return {
    canvas, prepare, update, draw, face,
    get ready() { return ready; },
    setTalking(on) { talking = on; },
    setPose(name) { pose = name; },
    /** Solo para pruebas. */
    set(values) { ({ jaw = jaw, wave = wave, lid = lid } = values); },
  };
}
