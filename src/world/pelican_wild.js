// Pelícano pardo silvestre (Pelecanus occidentalis), de cerca: cada pluma del cuerpo, las alas y el cuello es una lámina
// que sigue la forma de debajo. Cabeza, pico y bolsa son los de Don Pelícano (src/talk/pelican.js), sin ropa.
// De pie, mirando a +z, con los pies en y = 0 y una altura de casi 1.
import * as THREE from '../three.js';
import { bump, clamp, mix, smooth, tone } from '../biologist/body.js';
import { mold } from '../captain/sculpt.js';
import { blend, limb } from '../fishing/view/sdf.js';
import { HEAD_AT, addBeak, addHead } from '../talk/pelican.js';
import { createSculptor } from '../talk/rig.js';
import { surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';

const TAU = Math.PI * 2;
const HEAD = 1.12; // la cabeza respecto a la de Don Pelícano
const kind = KIND.feather;

// Plumajes de la especie: adulto en época de cría, adulto fuera de ella y juvenil.
const PLUMAGE = {
  breeding: { neck: '#5b2f1c', front: '#f0ead9', chest: '#d8bd78', belly: '#33291f', back: '#6f645a', silver: '#a59b8e', head: {} },
  adult: { neck: '#ece5d3', front: '#f3eee0', chest: '#d9c48e', belly: '#392e25', back: '#73685e', silver: '#aba194', head: { nape: tone('#ece3c8'), crown: tone('#e9d184'), ring: tone('#8f6a68'), rose: tone('#a98a70'), pouch: tone('#5c4640'), blush: tone('#7d5f50') } },
  young: { neck: '#7b6a59', front: '#8d7c69', chest: '#85745f', belly: '#cfc6b4', back: '#6b5a49', silver: '#857463', head: { nape: tone('#6a5846'), crown: tone('#8b7860'), white: tone('#8f7e6a'), ring: tone('#6a5a5c'), rose: tone('#8f8478'), bill: tone('#8d8880'), hook: tone('#a59a80'), pouch: tone('#565057'), blush: tone('#6f6866') } },
};
// Porte: línea del cuello desde el pecho, centro de la cabeza (y, z) y cuánto baja el pico.
const STANCE = {
  rest: { neck: [[0.385, 0.095], [0.47, 0.185], [0.575, 0.205], [0.685, 0.142], [0.765, 0.092], [0.828, 0.088]], head: [0.875, 0.168], pitch: 0.6 },
  alert: { neck: [[0.385, 0.09], [0.48, 0.165], [0.6, 0.175], [0.73, 0.125], [0.845, 0.085], [0.925, 0.105]], head: [0.955, 0.148], pitch: 0.2 },
};
const FLIGHT = tone('#211b17');
const EDGE = tone('#c9bdab');
const LEG = tone('#232225');

const V3 = (a) => new THREE.Vector3(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const m = Math.hypot(...a) || 1; return a.map((v) => v / m); };
const rand = (i, k = 0) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Línea en el plano YZ: devuelve punto y dirección, también un poco más allá de los extremos. */
function spine(points) {
  const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const N = 120;
  const line = curve.getPoints(N).map((p) => [p.y, p.z]);
  return (t) => {
    const q = clamp(t, 0, 1) * N;
    const i = Math.min(N - 1, Math.floor(q));
    const [a, b] = [line[i], line[i + 1]];
    const f = q - i + (t - clamp(t, 0, 1)) * N;
    const d = unit([b[0] - a[0], b[1] - a[1]]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, d[0], d[1]];
  };
}
/** Tubo ovalado sobre una línea: P(t, a, fuera), con a = 0 hacia arriba o delante y a > 0 hacia la izquierda del ave. */
const tube = (line, radius) => (t, a, out = 0) => {
  const [y, z, dy, dz] = line(t);
  const [rx, ry] = radius(t);
  const c = Math.cos(a) * (ry + out);
  return [Math.sin(a) * (rx + out), y - c * dz, z + c * dy];
};
/** Alisa los vértices de una superficie cerrada por los lados (u = 0 y u = 1). */
function sealed(g, nu) {
  const n = g.attributes.normal.array;
  for (let a = 0; a < n.length / 3; a += nu + 1) for (let k = 0; k < 3; k++) n[a * 3 + k] = n[(a + nu) * 3 + k] = (n[a * 3 + k] + n[(a + nu) * 3 + k]) / 2;
  return g;
}

/**
 * Viste una superficie P(s, a) de plumas. flow: 1 si caen hacia s creciente, -1 al revés. Cada pluma es
 * { s, a, long, wide, turn, lift, rise, fine, paint(k, v, semilla) }.
 */
let quills = 0;
function quilt(put, follow, P, flow, feathers) {
  const E = 2e-3;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (const f of feathers) {
    const o = P(f.s, f.a);
    const ps = sub(P(f.s + E, f.a), P(f.s - E, f.a)).map((v) => v / (2 * E));
    const pa = sub(P(f.s, f.a + E), P(f.s, f.a - E)).map((v) => v / (2 * E));
    const [ms, ma] = [Math.max(f.tight ?? 0, Math.hypot(...ps)), Math.max(0.02, Math.hypot(...pa))];
    let n = unit(cross(ps, pa));
    const way = f.side ?? 1;
    n = n.map((v) => v * way);
    const id = ++quills;
    const seed = rand(id);
    const turn = f.turn ?? 0;
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const { long, wide, lift = 0.0015, rise = 0.007 } = f;
    const tip = Math.max(0.25, 1 - ((f.sharp ? 1.9 : 0.9) * wide) / long);
    const [nu, nv] = f.fine ? [8, 18] : [4, 7];
    const near = (v) => 1 - (1 - v) ** 1.7;
    const g = surface(nu, nv, (u, q) => {
      const v = near(q);
      const k = (u - 0.5) * 2;
      const round = Math.max(0, 1 - (Math.max(0, v - tip) / (1 - tip)) ** 2.1) ** (f.sharp ? 0.8 : 0.5);
      const half = (wide / 2) * (0.4 + 0.6 * smooth(0, 0.3, v)) * round;
      const split = 1 - 0.1 * smooth(0.8, 1, Math.sin(v * 19 + seed * 30)) * Math.abs(k) ** 5; // barbas algo abiertas
      const x = long * v;
      const y = k * half * split + long * 0.05 * (seed - 0.5) * v * v;
      const ds = (flow * (x * ct - y * st)) / ms;
      const da = (x * st + y * ct) / ma;
      const p = P(f.s + ds, f.a + da);
      // Más alta cuanto más cerca de la punta: así cada una tapa la raíz de la que sigue.
      const h = lift + rise * v - 0.05 * wide * k * k + 0.0011 * Math.max(0, 1 - 4 * Math.abs(k)) * (1 - 0.6 * v);
      return p.map((c, i) => c + n[i] * h);
    });
    // La cara buena, hacia fuera.
    const nn = g.attributes.normal.array;
    const mid = ((nv >> 1) * (nu + 1) + (nu >> 1)) * 3;
    if (nn[mid] * n[0] + nn[mid + 1] * n[1] + nn[mid + 2] * n[2] < 0) {
      for (let i = 0; i < nn.length; i++) nn[i] = -nn[i];
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    }
    put(g, {
      kind, decal: (u, v) => [id + 0.002 + u * 0.996, 2 * id + 0.02 + near(v) * 0.94],
      ao: (x, y, z, u, v) => (0.5 + 0.56 * smooth(0.08, 0.6, near(v))) * (f.ao ?? 1),
      tint: (x, y, z, u, v) => f.paint(Math.abs(u - 0.5) * 2, near(v), seed),
    }, follow);
  }
}

// ---------- Cuerpo ----------
const axis = spine([[0.43, 0.185], [0.395, 0.1], [0.335, -0.03], [0.275, -0.17], [0.235, -0.3], [0.222, -0.37]]);
const girth = (t) => Math.sin(Math.PI * clamp(0.04 + 0.95 * t, 0, 1) ** 0.8) ** 0.6;
const body = tube(axis, (t) => [0.142 * girth(t) + 0.002, 0.15 * girth(t) + 0.002]);
// El ala plegada va sobre el cuerpo y sigue hasta la cola. s: del hombro a la punta; a: del lomo al borde de abajo.
const wingLine = spine([[0.405, 0.15], [0.375, 0.05], [0.325, -0.08], [0.262, -0.22], [0.208, -0.35], [0.18, -0.47], [0.172, -0.55]]);
const wingTube = tube(wingLine, (s) => {
  const r = 0.105 + 0.055 * smooth(0, 0.28, s) - 0.05 * smooth(0.42, 0.75, s) - 0.075 * smooth(0.7, 1, s);
  return [Math.max(0.02, r), Math.max(0.018, r * (0.98 - 0.25 * smooth(0.5, 0.9, s)))];
});
const wingTop = (s) => 0.16 + 0.1 * s;
const wingLow = (s) => wingTop(s) + (0.5 + 1.25 * smooth(-0.02, 0.24, s)) * (1 - 0.25 * smooth(0.5, 1, s));
/** c: 0 en el lomo, 1 en el borde de abajo. */
const wing = (side) => (s, c) => {
  const a = wingTop(s) + (wingLow(s) - wingTop(s)) * c;
  const edge = Math.min(smooth(-0.15, 0.25, c), smooth(1.12, 0.8, c)) * smooth(-0.06, 0.1, s);
  return wingTube(s, side * a, -0.012 + 0.017 * edge);
};

function addBody(put, look) {
  const C = Object.fromEntries(Object.entries(look).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, tone(v)]));
  const young = look === PLUMAGE.young;
  const nu = 56;
  put(sealed(surface(nu, 44, (u, t) => body(t, u * TAU)), nu), {
    kind, decal: () => [-1, 0], tint: (x, y, z, u) => mix(C.back, C.belly, smooth(0.25, 0.45, Math.min(u, 1 - u) * 2)).map((c) => c * 0.75),
  }, 'chest');
  // Plumas de contorno: pecho y vientre oscuros, con una raya clara en el raquis; rabadilla parda.
  const list = [];
  const many = 560;
  for (let i = 0; i < many; i++) {
    const t = 0.015 + 0.93 * ((i + 0.5) / many) ** 0.92;
    const a = ((i * 2.39996) % TAU) - Math.PI;
    const b = Math.abs(a);
    if (t > 0.2 && t < 0.85 && b > 0.45 && b < 1.25) continue; // ahí va el ala
    const under = smooth(0.95, 1.7, b);
    const base = mix(C.back, C.belly, under);
    const bib = bump(b, Math.PI, 1.2) * smooth(0.16, 0.02, t); // babero amarillento en la base del cuello
    list.push({
      s: t, a, side: -1, long: 0.05 + 0.055 * smooth(0.05, 0.6, t), wide: 0.026 + 0.01 * smooth(0.1, 0.6, t), rise: 0.008, sharp: under > 0.5,
      paint: (k, v, seed) => {
        let c = mix(base, C.chest, 0.55 * bib).map((x) => x * (0.82 + 0.36 * seed));
        c = mix(c, EDGE, (young ? 0.3 : 0.2) * smooth(0.25, 0.02, k) * smooth(0.25, 0.6, v) * under);
        return mix(c, C.silver, 0.4 * (1 - under) * smooth(0.55, 1, k));
      },
    });
  }
  quilt(put, 'chest', body, 1, list);

  for (const side of [-1, 1]) {
    const W = wing(side);
    put(surface(20, 44, (c, s) => W(s, c)), { kind, decal: () => [-1, 0], tint: (x, y, z, c, s) => mix(C.back, FLIGHT, smooth(0.3, 0.6, s)).map((v) => v * 0.6) }, 'chest');
    const plumes = [];
    const way = -side; // P(s, c) gira al revés en cada lado
    // Primarias: negras, asoman hasta la cola y se cruzan con las del otro lado.
    for (let i = 0; i < 8; i++) plumes.push({
      s: 0.56 + 0.012 * i, a: 0.86 - 0.085 * i, side: way, long: 0.225 + 0.012 * i, wide: 0.036, turn: -0.05, lift: 0.001 + 0.0008 * i, rise: 0.004, fine: true, sharp: true,
      paint: (k, v, seed) => mix(FLIGHT, tone('#4a4038'), 0.5 * smooth(0.8, 1, k) + 0.2 * seed),
    });
    // Secundarias y terciarias: largas, con el filo de fuera plateado.
    for (let i = 0; i < 17; i++) {
      const c = 0.97 - 0.056 * i;
      plumes.push({
        s: 0.34 + 0.11 * (1 - c) + 0.01 * (i % 2), a: c, side: way, long: 0.215 - 0.03 * Math.abs(c - 0.5), wide: 0.037, turn: 0.1 * (c - 0.4), lift: 0.003, rise: 0.006, fine: true,
        paint: (k, v, seed) => mix(mix(FLIGHT, C.back, 0.3 + 0.35 * seed), C.silver, 0.65 * smooth(0.5, 0.95, k) * smooth(0.1, 0.5, v)),
      });
    }
    // Coberteras: grandes y plateadas atrás, menudas y pardas hacia el hombro. En teja, de atrás adelante.
    const rows = [[0.335, 19, 0.125, 0.034, 0.95], [0.285, 20, 0.1, 0.031, 0.85], [0.24, 21, 0.078, 0.028, 0.7], [0.2, 21, 0.064, 0.026, 0.5], [0.165, 20, 0.055, 0.024, 0.35], [0.132, 19, 0.048, 0.0225, 0.28], [0.1, 17, 0.043, 0.021, 0.22], [0.07, 15, 0.039, 0.02, 0.18], [0.04, 13, 0.036, 0.019, 0.15], [0.01, 11, 0.034, 0.018, 0.12], [-0.02, 9, 0.032, 0.018, 0.1]];
    rows.forEach(([s, n, long, wide, silver], r) => {
      for (let i = 0; i < n; i++) {
        const id = r * 40 + i + (side > 0 ? 500 : 0);
        const c = clamp((i + 0.5 * (r % 2) + 0.25 + 0.25 * (rand(id, 1) - 0.5)) / n, 0, 1.02);
        const own = rand(id, 2);
        plumes.push({
          s: s + 0.012 * (rand(id, 3) - 0.5) + 0.05 * (1 - c) * smooth(0.05, 0.3, s), a: c, side: way, long: long * (0.92 + 0.16 * own), wide, fine: r < 3, sharp: r < 4 && c < 0.45,
          turn: 0.16 * (c - 0.35) + 0.1 * (rand(id, 4) - 0.5), lift: 0.004, rise: 0.0085,
          paint: (k, v) => {
            // Centro plateado con el raquis oscuro y el borde pardo: el rayado del dorso del pardo.
            let q = mix(C.back, C.silver, silver * (0.55 + 0.45 * own) * smooth(1, 0.35, k));
            q = mix(q, mix(C.back, FLIGHT, 0.45), 0.55 * smooth(0.6, 0.95, k) * silver + 0.3 * smooth(0.14, 0.03, k));
            return mix(q, EDGE, (0.5 - 0.3 * silver) * smooth(0.9, 1, v) * smooth(0.2, 0.5, k + v - 0.7)).map((x) => x * (0.84 + 0.3 * own));
          },
        });
      }
    });
    quilt(put, 'chest', W, 1, plumes);
  }
  // Escapulares: lanceoladas y plateadas, caen por el centro del lomo sobre las alas.
  const shawl = tube(wingLine, (s) => { const [q] = [0.105 + 0.055 * smooth(0, 0.28, s) - 0.05 * smooth(0.42, 0.75, s)]; return [q, q * 0.985]; });
  const capes = [];
  for (let i = 0; i < 150; i++) {
    const s = 0.4 - 0.42 * ((i + 0.5) / 150);
    const a = (((i * 0.618) % 1) - 0.5) * (0.75 + 0.35 * smooth(0.3, 0, s));
    const own = rand(i, 7);
    capes.push({
      s, a, side: -1, long: 0.05 + 0.09 * smooth(0, 0.35, s), wide: 0.019 + 0.009 * smooth(0, 0.3, s), sharp: true, fine: s > 0.2, turn: 0.35 * a, lift: 0.006, rise: 0.009,
      paint: (k, v) => mix(mix(mix(C.back, C.silver, 0.35 + 0.5 * own * smooth(-0.02, 0.2, s)), FLIGHT, 0.5 * smooth(0.65, 1, k)), FLIGHT, 0.35 * smooth(0.16, 0.04, k)).map((x) => x * (0.85 + 0.3 * own)),
    });
  }
  quilt(put, 'chest', shawl, 1, capes);

  // Cola corta, en abanico.
  const fan = (s, a) => { const r = 0.05 + 0.2 * s; return [Math.sin(a) * r, 0.222 - 0.075 * s - 0.05 * Math.abs(a) ** 2, -0.3 - Math.cos(a) * r]; };
  quilt(put, 'chest', fan, 1, Array.from({ length: 14 }, (_, i) => {
    const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2);
    return { s: 0.05, a: k * 0.085, side: 1, long: 0.19 - 0.003 * Math.abs(k), wide: 0.038, lift: 0.004 - 0.0011 * Math.abs(k), rise: 0.002, fine: true, paint: (e, v, seed) => mix(mix(FLIGHT, C.back, 0.45 + 0.2 * seed), C.silver, 0.35 * smooth(0.7, 1, e)) };
  }));
}

// ---------- Cuello ----------
function addNeck(put, look, stance, follow) {
  const line = spine(stance.neck);
  const radius = (t) => { const r = 0.05 + 0.062 * (1 - smooth(0.0, 0.42, t)) + 0.004 * smooth(0.8, 1, t); return [r * 0.96, r * 1.04]; };
  const P = tube(line, radius); // a = 0 delante, pi en la nuca
  const [dark, front, chest, back] = [tone(look.neck), tone(look.front), tone(look.chest), tone(look.back)];
  const breeding = look === PLUMAGE.breeding;
  const shade = (t, a, seed) => {
    const b = 1 - Math.abs(a) / Math.PI;  // 0 nuca, 1 delante
    const fray = 0.05 * (seed - 0.5);
    let c = mix(dark, front, smooth(breeding ? 0.55 : 0.4, breeding ? 0.68 : 0.8, b + fray));
    if (breeding) c = mix(c, front, smooth(0.9, 0.97, t) * smooth(0.25, 0.5, b)); // blanco bajo la cara
    c = mix(c, chest, 0.85 * smooth(0.62, 0.85, b + fray) * smooth(0.42, 0.24, t));
    return mix(c, back, smooth(0.24, 0.08, t + 0.1 * b + fray));
  };
  const nu = 40;
  put(sealed(surface(nu, 60, (u, t) => P(t, (u - 0.5) * TAU)), nu), { kind, decal: () => [-1, 0], tint: (x, y, z, u, t) => shade(t, (u - 0.5) * TAU, 0.5).map((c) => c * 0.85) }, follow);
  const many = 720;
  quilt(put, follow, P, -1, Array.from({ length: many }, (_, i) => {
    const t = 1.03 - 0.95 * ((i + 0.5) / many);
    const a = ((i * 2.39996) % TAU) - Math.PI;
    const low = smooth(0.5, 0.12, t);
    const own = rand(i, 9);
    return {
      s: t, a, side: -1, tight: 0.38, long: 0.03 + 0.022 * low + 0.006 * own, wide: 0.0115 + 0.011 * low, sharp: true, lift: 0.0008, rise: 0.004 + 0.003 * low, turn: 0.3 * (own - 0.5),
      paint: (k, v) => shade(t - 0.03 * v, a, own).map((c) => c * (0.88 + 0.2 * own) * (1 - 0.12 * smooth(0.6, 1, k))),
    };
  }));
}

// ---------- Patas ----------
function addLegs(put, look) {
  for (const s of [-1, 1]) {
    const [hip, knee, ankle] = [[s * 0.062, 0.215, -0.045], [s * 0.068, 0.125, -0.075], [s * 0.07, 0.03, -0.05]];
    const turn = s * 0.24;
    const toe = (a, r) => [ankle[0] + Math.sin(turn + a) * r, 0.0105, ankle[2] + Math.cos(turn + a) * r];
    // Cuatro dedos unidos por una sola membrana: el pie de los pelícanos.
    const toes = [[toe(s * 0.42, 0.128), 0], [toe(s * 0.02, 0.15), 0], [toe(-s * 0.4, 0.132), 0], [toe(-s * 1.35, 0.075), 0]];
    const foot = (x, y, z) => {
      let d = blend(limb(x, y, z, [...knee, 0.0145], [...ankle, 0.0125]), limb(x, y, z, [...ankle, 0.0155], [ankle[0], 0.014, ankle[2] + 0.012, 0.013]), 0.012);
      toes.forEach(([p]) => {
        const mid = ankle.map((c, i) => c + (p[i] - c) * 0.55);
        d = blend(d, limb(x, y, z, [ankle[0], 0.0145, ankle[2], 0.0105], [mid[0], 0.0125, mid[2], 0.0078]), 0.006);
        d = blend(d, limb(x, y, z, [mid[0], 0.0125, mid[2], 0.0082], [p[0], 0.008, p[2], 0.0052]), 0.005);
      });
      // Membrana: lámina fina dentro del abanico que forman los dedos.
      const [q, r] = [x - ankle[0], z - ankle[2]];
      const reach = Math.hypot(q, r);
      const a = s * (Math.atan2(q, r) - turn);
      const at = clamp(a, -1.35, 0.42);
      const rim = at > -0.4 ? 0.126 + 0.014 * Math.cos((at - 0.02) * 7.5) : 0.132 + (0.07 - 0.132) * ((-0.4 - at) / 0.95) - 0.02 * Math.sin(Math.PI * ((-0.4 - at) / 0.95));
      const off = Math.max(reach - rim, a === at ? -0.01 : Math.abs(a - at) * reach);
      const web = Math.max(Math.abs(y - 0.0078) - 0.0034, off);
      return blend(d, web, 0.006);
    };
    const g = mold(foot, [ankle[0] - 0.15, -0.002, ankle[2] - 0.04], [ankle[0] + 0.15, 0.145, ankle[2] + 0.17], 0.0033);
    put(g, { kind, decal: () => [-2, 0], ao: 1, tint: (x, y, z) => mix(LEG, tone('#3b3836'), 0.5 + 0.5 * Math.sin(x * 260) * Math.sin(z * 210)) }, 'hips');
    for (const [p] of toes) { // uñas
      const d = unit([p[0] - ankle[0], 0, p[2] - ankle[2]]);
      put(new THREE.ConeGeometry(0.0042, 0.02, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3([0, 1, 0]), V3(unit([d[0], -0.35, d[2]])))).translate(p[0] + d[0] * 0.01, 0.0065, p[2] + d[2] * 0.01), { kind: KIND.gloss, tint: () => [0.006, 0.006, 0.007] }, 'hips');
    }
    // Calzón de plumas.
    const thigh = (t, a, out = 0) => {
      const r = 0.052 - 0.034 * smooth(0.1, 1, t) + out;
      return [hip[0] + (knee[0] - hip[0]) * t + Math.sin(a) * r, hip[1] + (knee[1] + 0.012 - hip[1]) * t, hip[2] + (knee[2] - hip[2]) * t + Math.cos(a) * r];
    };
    const color = tone(look.belly);
    put(sealed(surface(24, 12, (u, t) => thigh(t, u * TAU)), 24), { kind, decal: () => [-1, 0], tint: () => color }, 'chest');
    quilt(put, 'chest', thigh, 1, Array.from({ length: 80 }, (_, i) => ({ s: 0.02 + 0.85 * (i / 80), a: i * 2.39996, side: 1, long: 0.036, wide: 0.014, sharp: true, rise: 0.004, paint: (k, v, seed) => color.map((c) => c * (0.75 + 0.5 * seed)) })));
  }
}

/** Dónde queda un punto de la cabeza de Don Pelícano en esta ave. */
function headPlace({ head, pitch }) {
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
  const turn = ([x, y, z]) => [x, y * c - z * s, y * s + z * c];
  return {
    turn,
    at: ([x, y, z]) => {
      const p = turn([x * HEAD, (y - HEAD_AT[0]) * HEAD, (z - HEAD_AT[1]) * HEAD]);
      return [p[0], p[1] + head[0], p[2] + head[1]];
    },
  };
}
/** Huesos del ave en ese porte: [nombre, padre, posición]. */
export function wildBones(stance) {
  const S = STANCE[stance];
  const line = spine(S.neck);
  const on = (t) => { const [y, z] = line(t); return [0, y, z]; };
  const { at } = headPlace(S);
  const own = ([x, y, z]) => at([x, HEAD_AT[0] + y, HEAD_AT[1] + z]);
  return [
    ['hips', null, [0, 0, 0]], ['chest', 'hips', [0, 0.3, -0.04]],
    ['neck', 'chest', on(0.28)], ['neck2', 'neck', on(0.62)], ['head', 'neck2', on(0.95)],
    ['jaw', 'head', own([0, -0.022, 0.03])], ['pouch', 'jaw', own([0, -0.05, 0.15])],
    ...['L', 'R'].flatMap((k) => { const p = own([k === 'L' ? 0.0475 : -0.0475, 0.006, 0.041]); return [[`eye${k}`, 'head', p], [`lid${k}`, 'head', p]]; }),
  ];
}
const axis3 = new THREE.Vector3();
/** Párpados: 0 abiertos, 1 cerrados. Giran sobre el eje horizontal de su ojo. */
export function setLids(bones, stance, shut) {
  const { pitch } = STANCE[stance];
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    axis3.set(0.7, 0.72 * s * Math.sin(pitch), -0.72 * s * Math.cos(pitch)).normalize();
    bones[`lid${k}`].quaternion.setFromAxisAngle(axis3, 0.3 + 1.2 * shut);
  }
}
/** Pico: 0 cerrado. El molde está entreabierto, para hablar. */
export function setBill(bones, stance, open) {
  const { pitch } = STANCE[stance];
  const { rest } = bones.jaw.userData;
  bones.jaw.position.set(rest.x, rest.y + 0.0062 * Math.cos(pitch), rest.z + 0.0062 * Math.sin(pitch));
  bones.jaw.rotation.x = open - 0.012;
}


/** stance: 'rest' o 'alert' · plumage: 'breeding', 'adult' o 'young'. */
export function buildWildPelican(stance, plumage) {
  const [S, look] = [STANCE[stance], PLUMAGE[plumage]];
  quills = 0;
  const { put, build } = createSculptor(wildBones(stance));
  addBody(put, look);
  addLegs(put, look);
  const line = spine(S.neck);
  // A qué altura del cuello está cada punto: el más cercano de la línea.
  const nearest = (x, y, z) => {
    let best = 9;
    let t = 0;
    for (let i = 0; i <= 40; i++) {
      const [ly, lz] = line(i / 40);
      const d = (y - ly) ** 2 + (z - lz) ** 2;
      if (d < best) [best, t] = [d, i / 40];
    }
    return t;
  };
  addNeck(put, look, S, (x, y, z) => {
    const t = nearest(x, y, z);
    if (t < 0.42) return ['chest', 'neck', smooth(0.12, 0.4, t)];
    if (t < 0.78) return ['neck', 'neck2', smooth(0.45, 0.76, t)];
    return ['neck2', 'head', smooth(0.8, 1, t)];
  });
  // La cabeza se hace en su sitio de siempre y se lleva entera al de esta ave.
  const { turn, at } = headPlace(S);
  const moved = (geometry, options, follow) => {
    const { position, normal } = geometry.attributes;
    const from = position.array.slice();
    const lists = Array.from({ length: position.count }, (_, i) => (typeof follow === 'string' ? follow : follow(from[i * 3], from[i * 3 + 1], from[i * 3 + 2])));
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, ...at([from[i * 3], from[i * 3 + 1], from[i * 3 + 2]]));
      normal.setXYZ(i, ...turn([normal.getX(i), normal.getY(i), normal.getZ(i)]));
    }
    let n = 0;
    let m = 0;
    const bind = typeof follow === 'string' ? follow : () => lists[m++];
    // Los colores dependen del sitio original: se piden con él, en el mismo orden.
    const was = (fn) => (typeof fn === 'function' ? (x, y, z, u, v) => { const o = (n % position.count) * 3; return fn(from[o], from[o + 1], from[o + 2], u, v); } : fn);
    const { tint, ao, decal } = options;
    const own = { ...options, ao: was(ao) };
    if (tint) own.tint = was(tint);
    // `decal` es lo último que se pide de cada vértice: ahí se pasa al siguiente.
    own.decal = (u, v) => { const o = (n++ % position.count) * 3; return decal ? decal(u, v, from[o], from[o + 1], from[o + 2]) : [-1, -1]; };
    put(geometry, own, bind);
  };
  const { field, paint, bare } = addHead(moved, { pupil: 0.4, around: tone('#3a2422'), crown: tone('#e3cb78'), ...look.head });
  // Plumón de la cabeza, peinado hacia atrás. s: del pico a la nuca; a: alrededor de ese eje.
  const skull = (s, a) => {
    const d = [Math.sin(s) * Math.sin(a), Math.sin(s) * Math.cos(a), Math.cos(s)];
    let r = 0.05;
    for (let i = 0; i < 9; i++) r -= field(d[0] * r, HEAD_AT[0] + d[1] * r, HEAD_AT[1] + d[2] * r) * 0.9;
    return [d[0] * r, HEAD_AT[0] + d[1] * r, HEAD_AT[1] + d[2] * r];
  };
  const down = [];
  const back = { breeding: '#4f2817', adult: '#ece3c8', young: '#6a5846' }[plumage];
  for (let i = 0; i < 820; i++) {
    const s = 2.8 - 2.4 * ((i + 0.5) / 820);
    const a = ((i * 2.39996) % TAU) - Math.PI;
    const p = skull(s, a);
    if (bare(...p) || (Math.abs(a) > 2.5 && s < 1.9)) continue;
    const own = rand(i, 11);
    const c = mix(paint(...p), tone(back), 0.95 * smooth(1.75, 2.1, s + 0.3 * (own - 0.5) + 0.12 * Math.cos(a)));
    down.push({ s, a, side: -1, long: 0.017 + 0.012 * smooth(1.2, 2.3, s) + 0.004 * own, wide: 0.0085, sharp: true, lift: 0.0002, rise: 0.0022 + 0.002 * smooth(1.6, 2.4, s), turn: 0.3 * (own - 0.5), tight: 0.03, paint: (k) => c.map((v) => v * (0.9 + 0.16 * own) * (1 - 0.1 * k)) });
  }
  quilt(moved, (x, y) => (y < HEAD_AT[0] - 0.035 ? ['neck2', 'head', smooth(1.655, 1.755, y)] : ['head', 'head', 0]), skull, 1, down);
  addBeak(moved, look.head);
  return build();
}
