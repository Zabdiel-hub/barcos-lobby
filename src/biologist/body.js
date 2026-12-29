// Cuerpo del biólogo: una malla con huesos por vestuario (turista y buzo), en metros reales.
// De pie en el origen, mirando a +z y con los brazos caídos. Cada pieza dice a qué huesos sigue.
import * as THREE from '../three.js';
import { box, createBuilder, rod, rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';

const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bump = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const tone = (hex) => new THREE.Color(hex).toArray();

// Huesos: nombre, padre y posición en la malla.
const BONES = [
  ['hips', null, [0, 0.95, 0]], ['spine', 'hips', [0, 1.08, 0]], ['chest', 'spine', [0, 1.26, 0]],
  ['neck', 'chest', [0, 1.475, -0.012]], ['head', 'neck', [0, 1.555, 0]],
  ['armL', 'chest', [0.186, 1.41, -0.01]], ['foreL', 'armL', [0.226, 1.135, -0.014]], ['handL', 'foreL', [0.246, 0.885, 0.004]],
  ['armR', 'chest', [-0.186, 1.41, -0.01]], ['foreR', 'armR', [-0.226, 1.135, -0.014]], ['handR', 'foreR', [-0.246, 0.885, 0.004]],
  ['legL', 'hips', [0.092, 0.9, 0]], ['shinL', 'legL', [0.1, 0.49, 0.006]], ['footL', 'shinL', [0.104, 0.085, -0.012]],
  ['legR', 'hips', [-0.092, 0.9, 0]], ['shinR', 'legR', [-0.1, 0.49, 0.006]], ['footR', 'shinR', [-0.104, 0.085, -0.012]],
];
const ID = Object.fromEntries(BONES.map(([name], i) => [name, i]));
const AT = Object.fromEntries(BONES.map(([name, , at]) => [name, at]));

export function createSkeleton() {
  const bones = {};
  for (const [name, parent, at] of BONES) {
    const bone = new THREE.Bone();
    const from = parent ? AT[parent] : [0, 0, 0];
    bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    bones[name] = bone;
    if (parent) bones[parent].add(bone);
  }
  bones.hips.updateMatrixWorld(true);
  return { bones, skeleton: new THREE.Skeleton(Object.values(bones)) };
}

// ---------- A qué hueso sigue cada punto: [a, b, cuánto de b] ----------
const only = (name) => () => [name, name, 0];
const trunk = (x, y) => (y < 1.17 ? ['hips', 'spine', smooth(0.99, 1.13, y)] : y < 1.4 ? ['spine', 'chest', smooth(1.17, 1.33, y)] : ['chest', 'neck', smooth(1.455, 1.52, y)]);
const nape = (x, y) => (y < 1.52 ? ['chest', 'neck', smooth(1.44, 1.5, y)] : ['neck', 'head', smooth(1.52, 1.575, y)]);
const arm = (s) => (x, y) => {
  const k = s > 0 ? 'L' : 'R';
  if (y > 1.27) return ['chest', `arm${k}`, smooth(0.125, 0.185, Math.abs(x) + (1.41 - y) * 0.5)];
  if (y > 1.0) return [`arm${k}`, `fore${k}`, smooth(1.18, 1.09, y)];
  return [`fore${k}`, `hand${k}`, smooth(0.915, 0.865, y)];
};
const leg = (s) => (x, y) => {
  const k = s > 0 ? 'L' : 'R';
  if (y > 0.7) return ['hips', `leg${k}`, smooth(0.985, 0.85, y)];
  if (y > 0.3) return [`leg${k}`, `shin${k}`, smooth(0.545, 0.435, y)];
  return [`shin${k}`, `foot${k}`, smooth(0.115, 0.065, y)];
};

// ---------- Formas ----------
/** Tubo a lo largo de una curva. radius(v, ángulo) -> [a lo ancho, a lo hondo]; el ángulo 0 mira al frente. */
function loft(points, radius, around, along) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const wide = new THREE.Vector3();
  const deep = new THREE.Vector3();
  const spots = Array.from({ length: along + 1 }, (_, i) => {
    const t = curve.getTangent(i / along);
    deep.set(0, 0, 1).addScaledVector(t, -t.z).normalize();
    wide.crossVectors(deep, t).normalize().multiplyScalar(t.y < 0 ? 1 : -1);
    return [curve.getPoint(i / along), wide.clone(), deep.clone()];
  });
  return surface(around, along, (u, v) => {
    const [p, w, d] = spots[Math.round(v * along)];
    const a = u * TAU;
    const [rw, rd] = radius(v, a);
    const s = Math.sin(a) * rw;
    const c = Math.cos(a) * rd;
    return [p.x + w.x * s + d.x * c, p.y + w.y * s + d.y * c, p.z + w.z * s + d.z * c];
  });
}
/** Lee una tabla [[v, a, b], ...] con transiciones suaves. */
const table = (rows) => (v) => {
  let i = 1;
  while (i < rows.length - 1 && v > rows[i][0]) i++;
  const t = smooth(rows[i - 1][0], rows[i][0], v);
  return rows[i].slice(1).map((b, k) => rows[i - 1][k + 1] + (b - rows[i - 1][k + 1]) * t);
};
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 16) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(sx, sy, sz).translate(x, y, z);

// Tronco: altura -> semiancho, semifondo y centro en z.
const TRUNK = table([
  [0.84, 0.15, 0.108, -0.008], [0.95, 0.168, 0.118, -0.008], [1.05, 0.158, 0.112, 0.004], [1.16, 0.156, 0.112, 0.006],
  [1.28, 0.172, 0.12, 0], [1.37, 0.176, 0.108, -0.006], [1.425, 0.158, 0.088, -0.012], [1.462, 0.108, 0.072, -0.014], [1.5, 0.058, 0.058, -0.012],
]);
/** Punto del tronco a una altura y un ángulo (0 = pecho), separado `out` metros de la piel. */
function trunkAt(y, a, out = 0) {
  const [rx, rz, cz] = TRUNK(y);
  const s = Math.sin(a);
  const c = Math.cos(a);
  const k = (Math.abs(s) ** 2.6 + Math.abs(c) ** 2.6) ** (-1 / 2.6); // algo cuadrado: un tronco no es un tubo
  const spine = c < 0 ? 0.01 * bump(s, 0, 0.25) * smooth(1.05, 1.2, y) : 0;
  return [s * k * (rx + out), y, cz + c * k * (rz + out) + spine];
}

const SKIN = tone('#ad7d60');
const TAN = tone('#a06a4c');
const HAIR = tone('#8d8579');
const C = {
  shirt: '#4d84a3', tank: '#cfc5a8', shorts: '#8f7d5a', hat: '#c9c0a8', band: '#a5977a', leather: '#4a2f1f',
  metal: '#a9a9a6', black: '#17181a', white: '#cfcdc6', sole: '#8f8a80', pack: '#48573a', packDark: '#2c3524',
  suit: '#14181c', panel: '#1f4a63', tank2: '#b0a23c', fin: '#1c2a30',
};

/** Reúne piezas con sus huesos y las funde en una geometría para SkinnedMesh. */
function dresser() {
  const { add, build } = createBuilder();
  const index = [];
  const weight = [];
  return {
    put(geometry, options, follow) {
      const p = geometry.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) {
        const [a, b, t] = follow(p[i], p[i + 1], p[i + 2]);
        index.push(ID[a], ID[b], 0, 0);
        weight.push(1 - t, t, 0, 0);
      }
      add(geometry, options);
    },
    build() {
      const geometry = build();
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      return geometry;
    },
  };
}

/** Cabeza: cráneo, cara esculpida, ojos, orejas, cejas, barba corta y sonrisa. */
function addHead(put, { hat }) {
  const cx = 0;
  const cy = 1.635;
  const cz = 0.012;
  const kind = KIND.skin;
  const follow = only('head');
  const face = (u, v) => {
    const a = (u - 0.5) * TAU; // 0 = nariz
    const b = v * Math.PI;
    const dx = Math.sin(a) * Math.sin(b);
    const dy = Math.cos(b);
    const dz = Math.cos(a) * Math.sin(b);
    const low = smooth(0.1, -0.75, dy);
    let x = dx * 0.077 * (1 - 0.3 * low * low);
    const y = dy * 0.119;
    let z = dz * (dz > 0 ? 0.092 - 0.004 * low : 0.1 * (1 - 0.42 * low));
    if (dz > 0) {
      const front = smooth(0, 0.35, dz);
      const nose = smooth(0.026, -0.022, y) * smooth(-0.044, -0.032, y);
      z += front * (0.026 * nose * bump(x, 0, 0.0085 + 0.005 * nose) + 0.006 * bump(y, 0.012, 0.02) * bump(x, 0, 0.009));
      z += front * 0.007 * bump(y, -0.03, 0.007) * bump(Math.abs(x), 0.012, 0.007);  // aletas
      z -= front * 0.0105 * bump(Math.abs(x), 0.031, 0.015) * bump(y, 0.011, 0.012);  // cuencas
      z += front * 0.005 * bump(y, 0.029, 0.009) * bump(Math.abs(x), 0.03, 0.022);    // cejas
      z += front * 0.005 * bump(Math.abs(x), 0.044, 0.016) * bump(y, -0.022, 0.016);  // pómulos
      z += front * 0.006 * bump(y, -0.061, 0.014) * bump(x, 0, 0.026);                // boca
      z += front * 0.009 * bump(y, -0.101, 0.014) * bump(x, 0, 0.022);                // mentón
    }
    if (dy < -0.55 && dz < 0.2) x *= 1 - 0.12 * smooth(-0.55, -1, dy);
    return [cx + x, cy + y, cz + z];
  };
  const lip = tone('#8a4436');
  put(surface(72, 60, face), {
    kind, decal: () => [0, 0],
    tint(px, py, pz) {
      const x = Math.abs(px - cx);
      const y = py - cy;
      const front = smooth(0.03, 0.06, pz - cz);
      let c = mix(SKIN, TAN, 0.5 * bump(x, 0.04, 0.018) * bump(y, -0.02, 0.02) + 0.6 * bump(x, 0, 0.014) * bump(y, -0.03, 0.012));
      // Barba canosa de unos días.
      const beard = smooth(-0.036, -0.056, y + 0.28 * Math.max(0, x - 0.03)) * smooth(-0.06, -0.01, pz - cz);
      c = mix(c, HAIR, 0.5 * beard);
      c = mix(c, HAIR.map((v) => v * 0.55), 0.9 * front * bump(y - 0.1 * (0.035 - x), 0.03, 0.0052) * smooth(0.008, 0.014, x) * smooth(0.056, 0.048, x));
      // Sonrisa: labios y dientes en arco.
      const arc = y + 0.0635 - 7 * x * x;
      const wide = smooth(0.027, 0.02, x) * front;
      c = mix(c, lip, wide * bump(arc, 0, 0.0062));
      c = mix(c, [0.5, 0.46, 0.4], 0.9 * wide * smooth(0.0032, 0.0018, Math.abs(arc)) * smooth(0.02, 0.014, x));
      // Nuca y patillas.
      const sides = smooth(0.02, -0.012, pz - cz) * smooth(-0.075, -0.045, y) + smooth(0.058, 0.07, y);
      return mix(c, HAIR, clamp(sides, 0, 1) * 0.95);
    },
    ao: (px, py, pz) => 1 - 0.35 * bump(Math.abs(px), 0.03, 0.013) * bump(py - cy, 0.012, 0.01) * smooth(0.03, 0.06, pz - cz) - 0.4 * smooth(-0.09, -0.118, py - cy),
  }, follow);
  for (const s of [-1, 1]) {
    // Ojos: blanco, iris y pupila según el ángulo; párpado de piel por arriba.
    const ex = s * 0.0305;
    const ey = cy + 0.011;
    const ez = cz + 0.0705;
    put(ball(0.0118, ex, ey, ez, 1, 1, 1, 24), {
      kind: KIND.gloss,
      tint(x, y, z) {
        const r = Math.hypot(x - ex, y - ey) / 0.0118;
        if (z < ez) return SKIN;
        if (y - ey > 0.0036 || y - ey < -0.0046) return mix(SKIN, TAN, 0.7);
        return r < 0.24 ? [0.004, 0.004, 0.004] : r < 0.52 ? [0.08, 0.1, 0.09] : [0.4, 0.37, 0.33];
      },
    }, follow);
    put(new THREE.TorusGeometry(0.0155, 0.0055, 8, 18).scale(0.55, 1.25, 1).rotateY(s * 1.25).translate(s * 0.08, cy - 0.004, cz - 0.012), { color: '#a27153', kind, decal: () => [0, 0] }, follow);
    put(ball(0.014, s * 0.076, cy - 0.004, cz - 0.01, 0.5, 1.2, 0.9), { color: '#8d5c42', kind, decal: () => [0, 0], ao: 0.7 }, follow);
  }
  // Pelo corto por detrás y a los lados.
  put(surface(40, 22, (u, v) => {
    const a = Math.PI + (u - 0.5) * 3.7;
    const b = 0.08 + v * 1.78;
    const wave = 0.0022 * Math.sin(a * 23 + v * 9) + 0.0016 * Math.sin(a * 41 - v * 17);
    const r = 0.007 * smooth(1, 0.82, v) * smooth(0, 0.06, Math.min(u, 1 - u)) + wave;
    return [Math.sin(a) * Math.sin(b) * (0.077 + r), cy + Math.cos(b) * (0.119 + r), cz + Math.cos(a) * Math.sin(b) * (0.1 + r)];
  }), { kind: KIND.rope, tint: (x, y) => HAIR.map((v) => v * (0.8 + 0.3 * smooth(1.55, 1.7, y))) }, follow);
  if (!hat) return;
  // Sombrero de pescador: copa, cinta y ala que cae.
  const brim = (r, y) => (a) => [Math.sin(a) * r * 0.94, y + 0.018 + 0.004 * Math.sin(a * 3 + 0.6), cz - 0.004 + Math.cos(a) * r * 1.08];
  const rings = [[0.002, 1.788], [0.045, 1.787], [0.074, 1.778], [0.083, 1.765], [0.09, 1.728], [0.094, 1.7], [0.098, 1.688], [0.124, 1.668], [0.15, 1.648], [0.153, 1.644], [0.148, 1.643], [0.12, 1.66], [0.092, 1.678]];
  put(surface(44, rings.length - 1, (u, v) => {
    const [r, y] = rings[Math.round(v * (rings.length - 1))];
    return brim(r, y)(u * TAU);
  }), {
    kind: KIND.shirt, tint: (x, y, z, u, v) => tone(v > 0.38 && v < 0.5 ? C.band : C.hat).map((c) => c * (v > 0.8 ? 0.62 : 1)),
    ao: (x, y, z, u, v) => (v > 0.76 ? 0.5 : 1),
  }, follow);
}

/** Correa plana que sigue unos puntos del tronco. */
function ribbon(put, points, half, options) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  put(surface(3, 30, (u, v) => {
    const p = curve.getPoint(v);
    const k = [-1, -0.8, 0.8, 1][Math.round(u * 3)];
    return [p.x + k * half, p.y, p.z];
  }), options, trunk);
}

/** Mano: palma, cuatro dedos algo curvados y pulgar. s: 1 izquierda, -1 derecha. */
function addHand(put, s, options) {
  const follow = only(s > 0 ? 'handL' : 'handR');
  const [x, y, z] = AT[s > 0 ? 'handL' : 'handR'];
  put(loft([[x, y + 0.02, z], [x + s * 0.002, y - 0.03, z + 0.002], [x + s * 0.002, y - 0.092, z + 0.004]], (v) => [0.0165 - 0.003 * v, 0.024 + 0.019 * Math.sin(Math.PI * (0.15 + 0.62 * v))], 14, 8), options, follow);
  put(ball(0.0135, x + s * 0.002, y - 0.09, z + 0.004, 1, 0.9, 2.85), options, follow);
  [[0.03, 0.07], [0.011, 0.079], [-0.009, 0.074], [-0.028, 0.058]].forEach(([dz, long]) => {
    const curl = [[0, 0], [0.34, 0.004], [0.7, 0.014], [1, 0.029]];
    put(loft(curl.map(([t, bend]) => [x + s * (0.002 - bend), y - 0.088 - long * t * (1 - 0.1 * t), z + 0.004 + dz * (1 + 0.08 * t)]), (v) => {
      const r = 0.0095 * (1 - 0.22 * v) * Math.sqrt(Math.max(0.02, 1 - smooth(0.86, 1, v) * 0.98));
      return [r, r];
    }, 9, 9), options, follow);
  });
  put(loft([[x, y - 0.022, z + 0.022], [x - s * 0.008, y - 0.052, z + 0.045], [x - s * 0.013, y - 0.085, z + 0.054], [x - s * 0.016, y - 0.103, z + 0.054]], (v) => {
    const r = 0.0135 * (1 - 0.28 * v) * Math.sqrt(Math.max(0.02, 1 - smooth(0.85, 1, v) * 0.98));
    return [r, r];
  }, 10, 9), options, follow);
}

const ARM = table([[0, 0.034, 0.045], [0.1, 0.05, 0.055], [0.3, 0.046, 0.053], [0.5, 0.037, 0.042], [0.62, 0.04, 0.045], [0.82, 0.03, 0.033], [1, 0.0205, 0.027]]);
const LEG = table([[0, 0.09, 0.094], [0.2, 0.082, 0.086], [0.46, 0.056, 0.06], [0.53, 0.053, 0.058], [0.68, 0.053, 0.06], [0.85, 0.037, 0.042], [1, 0.035, 0.042]]);
const armLine = (s) => [[0.135, 1.405, -0.01], [0.18, 1.37, -0.012], [0.206, 1.265, -0.014], [0.226, 1.135, -0.014], [0.238, 1.0, -0.004], [0.246, 0.88, 0.004]].map(([x, y, z]) => [x * s, y, z]);
const legLine = (s) => [[0.086, 0.93, -0.004], [0.094, 0.72, 0.004], [0.1, 0.49, 0.006], [0.102, 0.32, -0.012], [0.104, 0.075, -0.012]].map(([x, y, z]) => [x * s, y, z]);
/** Pantorrilla: el gemelo abulta por detrás. */
const calf = (v, a) => 1 + 0.2 * bump(v, 0.68, 0.11) * Math.max(0, -Math.cos(a));

function limbs(put, armStyle, legStyle, out = 0, from = 0) {
  for (const s of [-1, 1]) {
    put(loft(armLine(s).slice(from), (v0) => ARM(from ? 0.24 + 0.76 * v0 : v0).map((r) => r + out), 18, 36), armStyle, arm(s));
    put(loft(legLine(s), (v, a) => LEG(v).map((r) => (r + out) * calf(v, a)), 20, 44), legStyle, leg(s));
  }
}

function buildTourist() {
  const { put, build } = dresser();
  const skin = { color: '#ad7d60', kind: KIND.skin, decal: () => [0, 0] };
  addHead(put, { hat: true });
  put(loft([[0, 1.43, -0.014], [0, 1.5, -0.01], [0, 1.585, 0.008]], (v) => [0.066 - 0.013 * smooth(0, 0.6, v), 0.063 - 0.008 * smooth(0, 0.6, v)], 22, 10), { ...skin, ao: (x, y) => 1 - 0.45 * smooth(1.5, 1.55, y) }, nape);
  // Pecho a la vista por el escote.
  put(surface(30, 10, (u, v) => trunkAt(1.33 + 0.15 * v, u * TAU)), { ...skin, tint: (x, y, z) => mix(SKIN, HAIR, 0.28 * bump(x, 0, 0.05) * bump(y, 1.37, 0.035) * smooth(0, 0.05, z)) }, trunk);
  limbs(put, skin, skin, 0, 2);
  for (const s of [-1, 1]) addHand(put, s, skin);

  // Camiseta de tirantes: el borde de arriba baja en el escote.
  const neckline = (a) => 1.445 - 0.085 * smooth(0.95, 0.1, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
  put(surface(44, 20, (u, v) => {
    const a = u * TAU;
    const y = 0.93 + (neckline(a) - 0.93) * v;
    return trunkAt(y, a, 0.006 + 0.003 * Math.sin(a * 5 + y * 26) * smooth(1.25, 0.98, y));
  }), { color: C.tank, kind: KIND.shirt }, trunk);

  // Camisa abierta: cae recta desde el pecho, con pliegues y faldón curvo.
  const open = (y) => 0.42 + 0.16 * smooth(1.2, 1.44, y) + 0.1 * smooth(1.1, 0.88, y);
  const shirtAt = (u, v, out = 0) => {
    const y = 0.845 + 0.61 * v;
    const a = open(y) + (TAU - 2 * open(y)) * u;
    const loose = 0.017 + 0.026 * smooth(1.25, 0.86, y) + 0.005 * Math.sin(a * 7 + y * 9) * smooth(1.3, 0.95, y) + 0.003 * Math.sin(a * 13 - y * 31);
    const [x, , z] = trunkAt(y, a, loose * smooth(1.47, 1.42, y) + 0.006 + out);
    return [x, y - 0.018 * (1 - v) * Math.cos(a * 2), z];
  };
  put(surface(64, 34, (u, v) => shirtAt(u, v)), { color: C.shirt, kind: KIND.shirt, glow: 0.1, ao: (x, y) => 0.82 + 0.18 * smooth(0.86, 1.05, y) }, trunk);
  for (const side of [0, 1]) { // vistas del borde y botones
    put(surface(2, 26, (u, v) => shirtAt(side ? 1 - u * 0.045 : u * 0.045, v, 0.004)), { color: '#41728e', kind: KIND.shirt }, trunk);
    if (!side) for (let i = 0; i < 6; i++) {
      const [x, y, z] = shirtAt(0.02, 0.08 + i * 0.145, 0.006);
      put(ball(0.0062, x, y, z, 1, 1, 0.5, 8), { color: C.white, kind: KIND.gloss }, trunk);
    }
  }
  for (const s of [-1, 1]) {
    // Mangas anchas hasta encima del codo, cuello y bolsillo.
    put(loft([[0.13, 1.4, -0.01], [0.18, 1.368, -0.012], [0.21, 1.28, -0.014], [0.228, 1.185, -0.012]].map(([x, y, z]) => [x * s, y, z]), (v, a) => {
      const r = 0.044 + 0.024 * smooth(0, 0.5, v) + 0.003 * Math.sin(a * 4 + v * 11) * v + 0.004 * smooth(0.9, 0.95, v);
      return [r, r + 0.007];
    }, 24, 18), { color: C.shirt, kind: KIND.shirt, glow: 0.12, tint: (x, y, z, u, v) => tone(C.shirt).map((c) => c * (v > 0.9 ? 0.85 : 1)) }, arm(s));
  }
  put(surface(48, 4, (u, v) => { // cuello: sube junto a la nuca, dobla y cae en dos picos
    const a = 0.42 + (TAU - 0.84) * u;
    const front = smooth(1.5, 0.42, Math.min(a, TAU - a));
    const [rx, rz, y] = [[0.071, 0.07, 1.478], [0.074, 0.073, 1.508], [0.08, 0.08, 1.516], [0.1, 0.098, 1.492], [0.122, 0.112, 1.464]][Math.round(v * 4)];
    const drop = front * (0.022 + 0.05 * v);
    return [Math.sin(a) * (rx + 0.004 * front * v), y - drop, -0.012 + Math.cos(a) * (rz + front * 0.018 * v)];
  }), { color: '#578fae', kind: KIND.shirt, ao: (x, y, z, u, v) => 0.75 + 0.25 * v }, trunk);
  put(surface(4, 5, (u, v) => {
    const [x, y, z] = trunkAt(1.23 + 0.1 * v, 0.62 + 0.42 * u, 0.034);
    return [x, y, z];
  }), { color: '#457a98', kind: KIND.shirt }, trunk);

  // Short caqui de carga, cinturón y bolsillos.
  put(surface(36, 10, (u, v) => trunkAt(0.83 + 0.2 * v, u * TAU, 0.012 - 0.004 * v)), { color: C.shorts, kind: KIND.shirt, ao: 0.85 }, (x, y) => ['hips', 'spine', smooth(0.99, 1.13, y)]);
  put(surface(36, 2, (u, v) => trunkAt(1.0 + 0.034 * v, u * TAU, 0.013)), { color: C.leather, kind: KIND.gloss }, trunk);
  for (const s of [-1, 1]) {
    put(loft([[0.082, 0.915, -0.004], [0.094, 0.72, 0.003], [0.1, 0.545, 0.006]].map(([x, y, z]) => [x * s, y, z]), (v, a) => {
      const r = 0.097 - 0.012 * v + 0.0035 * Math.sin(a * 5 + v * 7) * v;
      return [r - 0.004, r + 0.004];
    }, 26, 20), { kind: KIND.shirt, tint: (x, y, z, u, v) => tone(C.shorts).map((c) => c * (v > 0.94 ? 0.75 : 1)), color: C.shorts }, leg(s));
    put(box(0.02, 0.13, 0.115, s * 0.189, 0.7, 0.002), { color: '#857352', kind: KIND.shirt }, leg(s));
    put(box(0.026, 0.035, 0.121, s * 0.189, 0.757, 0.002), { color: '#7a694a', kind: KIND.shirt }, leg(s));
    // Calcetín y tenis blancos.
    put(loft([[0.103, 0.17, -0.012], [0.104, 0.12, -0.012], [0.104, 0.06, -0.008]].map(([x, y, z]) => [x * s, y, z]), () => [0.04, 0.046], 18, 5), { color: C.white, kind: KIND.shirt }, leg(s));
    addShoe(put, s);
  }

  // Mochila verde con bolsillo y correas.
  const pack = only('chest');
  const bag = (w, h, d, y, z, color) => put(surface(28, 16, (u, v) => {
    const a = u * TAU;
    const b = (v - 0.5) * Math.PI;
    const q = (t) => Math.sign(t) * Math.abs(t) ** 0.42;
    return [q(Math.sin(a)) * Math.abs(Math.cos(b)) ** 0.3 * w, y + q(Math.sin(b)) * h, z + q(Math.cos(a)) * Math.abs(Math.cos(b)) ** 0.3 * d];
  }), { color, kind: KIND.shirt, ao: (x, py) => 0.75 + 0.25 * smooth(y - h, y, py) }, pack);
  bag(0.138, 0.2, 0.062, 1.24, -0.205, C.pack);
  bag(0.1, 0.082, 0.03, 1.15, -0.272, '#42502f');
  put(box(0.2, 0.012, 0.012, 0, 1.36, -0.268), { color: C.packDark, kind: KIND.plastic }, pack);
  put(rope([[-0.03, 1.43, -0.2], [0, 1.47, -0.2], [0.03, 1.43, -0.2]], 0.006, 8), { color: C.packDark, kind: KIND.shirt }, pack);
  for (const s of [-1, 1]) {
    ribbon(put, [trunkAt(1.12, s * 1.15, 0.045), trunkAt(1.24, s * 0.86, 0.04), trunkAt(1.36, s * 0.74, 0.036), [s * 0.108, 1.446, 0.055], [s * 0.104, 1.482, -0.012], [s * 0.1, 1.44, -0.115], [s * 0.095, 1.36, -0.15]], 0.017, { color: C.packDark, kind: KIND.shirt });
  }

  // Cámara al costado izquierdo con su correa, gafas en el escote y reloj.
  ribbon(put, [[0.12, 1.3, -0.14], [0.135, 1.445, -0.09], [0.14, 1.474, -0.012], [0.138, 1.425, 0.085], [0.13, 1.3, 0.152], [0.12, 1.13, 0.165], [0.1, 1.012, 0.176]], 0.011, { color: C.leather, kind: KIND.gloss });
  ribbon(put, [[0.182, 1.012, 0.17], [0.19, 1.13, 0.14], [0.2, 1.24, 0.09]], 0.005, { color: C.leather, kind: KIND.gloss });
  const cam = trunk;
  put(box(0.112, 0.062, 0.034, 0.14, 0.975, 0.175), { color: '#2a201a', kind: KIND.plastic }, cam);
  put(box(0.114, 0.018, 0.036, 0.14, 1.012, 0.175), { color: C.metal, kind: KIND.metal }, cam);
  put(new THREE.CylinderGeometry(0.0255, 0.027, 0.036, 22).rotateX(Math.PI / 2).translate(0.14, 0.976, 0.207), { color: C.metal, kind: KIND.metal }, cam);
  put(new THREE.CircleGeometry(0.02, 20).translate(0.14, 0.976, 0.2262), { color: '#05070a', kind: KIND.gloss }, cam);
  for (const s of [-1, 1]) put(ball(0.021, s * 0.022, 1.352, 0.133, 1, 0.8, 0.22, 14), { color: C.black, kind: KIND.gloss }, trunk);
  put(rod([-0.02, 1.356, 0.136], [0.02, 1.356, 0.136], 0.003, 5), { color: C.black, kind: KIND.gloss }, trunk);
  put(loft([[0.2432, 0.925, 0.002], [0.2452, 0.9, 0.003]], () => [0.0268, 0.0325], 18, 2), { color: C.leather, kind: KIND.gloss }, arm(1));
  put(new THREE.CylinderGeometry(0.0165, 0.0165, 0.009, 20).rotateZ(Math.PI / 2).translate(0.274, 0.912, 0.002), { color: C.metal, kind: KIND.metal }, arm(1));
  put(new THREE.CircleGeometry(0.0135, 18).rotateY(Math.PI / 2).translate(0.2789, 0.912, 0.002), { color: '#c9c4b2', kind: KIND.gloss }, arm(1));
  return build();
}

function addShoe(put, s) {
  const x0 = s * 0.104;
  const follow = (x, y) => [s > 0 ? 'shinL' : 'shinR', s > 0 ? 'footL' : 'footR', smooth(0.125, 0.08, y)];
  const outline = (t) => [0.034 + 0.015 * bump(t, 0.72, 0.24) + 0.004 * bump(t, 0.1, 0.12), -0.092 + 0.282 * t]; // semiancho y z
  const upper = (t) => 0.105 - 0.05 * smooth(0.3, 0.62, t) - 0.02 * smooth(0.7, 1, t);
  put(surface(26, 16, (u, v) => {
    const t = u;
    const a = (v - 0.5) * Math.PI;
    const [w, z] = outline(t);
    const end = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 6));
    return [x0 + Math.sin(a) * w * end, 0.024 + (upper(t) - 0.024) * Math.cos(a) ** 0.55 * (0.35 + 0.65 * end), z];
  }), { kind: KIND.plastic, tint: (x, y, z) => tone(C.white).map((c) => c * (bump(z, 0.045, 0.028) * smooth(0.05, 0.075, y) > 0.35 ? 0.8 + 0.2 * Math.sin(z * 420) : 1)), color: C.white }, follow);
  put(surface(26, 6, (u, v) => {
    const [w, z] = outline(u);
    const end = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 8));
    const [k, y] = [[0, 0], [1, 0], [1.06, 0.004], [1.06, 0.022], [1.0, 0.027], [0.9, 0.027], [0, 0.027]][Math.round(v * 6)];
    return [x0 + w * k * end, y, z * (0.98 + 0.05 * k)];
  }), { color: C.sole, kind: KIND.plastic }, follow);
  put(surface(26, 6, (u, v) => {
    const [w, z] = outline(u);
    const end = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 8));
    const [k, y] = [[0, 0], [1, 0], [1.06, 0.004], [1.06, 0.022], [1.0, 0.027], [0.9, 0.027], [0, 0.027]][Math.round(v * 6)];
    return [x0 - w * k * end, y, z * (0.98 + 0.05 * k)];
  }), { color: C.sole, kind: KIND.plastic }, follow);
}

function buildDiver() {
  const { put, build } = dresser();
  const kind = KIND.plastic;
  const suit = tone(C.suit);
  const panel = tone(C.panel);
  addHead(put, { hat: false });
  // Neopreno: tronco, cuello alto, brazos y piernas con paneles azules.
  put(surface(44, 34, (u, v) => trunkAt(0.83 + 0.65 * v, u * TAU, 0.007)), {
    kind, tint: (x, y, z) => mix(suit, panel, smooth(0.128, 0.142, Math.abs(x)) * smooth(1.42, 1.36, y) + smooth(1.31, 1.33, y) * smooth(1.4, 1.38, y) * smooth(0, 0.03, z)),
  }, trunk);
  put(loft([[0, 1.43, -0.014], [0, 1.49, -0.012], [0, 1.535, 0]], () => [0.062, 0.062], 22, 8), { color: C.suit, kind }, nape);
  // Capucha: deja libre la cara.
  put(surface(40, 26, (u, v) => {
    const a = 0.72 + (TAU - 1.44) * u;
    const b = v * 2.62;
    const low = smooth(0.1, -0.75, Math.cos(b));
    return [Math.sin(a) * Math.sin(b) * 0.086 * (1 - 0.2 * low * low), 1.635 + Math.cos(b) * 0.127, 0.012 + Math.cos(a) * Math.sin(b) * (0.108 - 0.022 * low)];
  }), { color: C.suit, kind }, only('head'));
  put(surface(30, 8, (u, v) => { // frente
    const a = (u - 0.5) * 1.5;
    const b = 0.02 + v * 1.12;
    return [Math.sin(a) * Math.sin(b) * 0.086, 1.635 + Math.cos(b) * 0.127, 0.012 + Math.cos(a) * Math.sin(b) * 0.106];
  }), { color: C.suit, kind }, only('head'));
  limbs(put, { kind, tint: (x, y) => mix(suit, panel, smooth(1.33, 1.31, y) * smooth(1.17, 1.19, y)) },
    { kind, tint: (x, y, z) => mix(suit, panel, smooth(0.13, 0.145, Math.abs(x)) * smooth(0.6, 0.64, y)) }, 0.005);
  for (const s of [-1, 1]) {
    addHand(put, s, { color: '#1b1f22', kind });
    put(ball(0.036, s * 0.1, 0.49, 0.036, 1, 1.35, 0.8), { color: '#22272b', kind }, leg(s)); // rodilleras
    // Aletas: calzante y pala larga con nervios.
    const foot = only(s > 0 ? 'footL' : 'footR');
    const x0 = s * 0.104;
    put(surface(20, 12, (u, v) => {
      const a = (v - 0.5) * Math.PI;
      const end = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 6));
      return [x0 + Math.sin(a) * 0.05 * end, 0.004 + 0.078 * Math.cos(a) ** 0.55 * (0.4 + 0.6 * end) * (1 - 0.35 * u), -0.09 + 0.27 * u];
    }), { color: C.fin, kind }, foot);
    put(surface(16, 16, (u, v) => {
      const k = 2 * u - 1;
      const w = 0.05 + 0.055 * smooth(0, 0.75, v);
      const rib = 0.011 * (bump(Math.abs(k), 0.93, 0.09) + 0.5 * bump(k, 0, 0.08)) * (1 - 0.8 * v);
      return [x0 + k * w + s * 0.012 * v, 0.022 - 0.06 * v * v + rib, 0.13 + 0.42 * v - 0.03 * k * k * v];
    }), { kind, tint: (x, y, z, u, v) => mix(tone(C.fin), tone('#2f7b8f'), smooth(0.15, 0.4, v) * smooth(0.98, 0.9, Math.abs(2 * u - 1))) }, foot);
  }
  // Chaleco, botella, cinturón y regulador.
  const back = only('chest');
  put(new THREE.CapsuleGeometry(0.082, 0.42, 8, 24).translate(0, 1.2, -0.232), { color: C.tank2, kind: KIND.gloss }, back);
  put(new THREE.CylinderGeometry(0.0845, 0.0845, 0.05, 24).translate(0, 1.25, -0.232), { color: C.black, kind }, back);
  put(new THREE.CylinderGeometry(0.018, 0.024, 0.06, 12).translate(0, 1.515, -0.232), { color: C.metal, kind: KIND.metal }, back);
  put(rod([-0.045, 1.53, -0.232], [0.045, 1.53, -0.232], 0.011, 8), { color: C.metal, kind: KIND.metal }, back);
  put(surface(36, 14, (u, v) => {
    const a = 0.5 + (TAU - 1) * u;
    return trunkAt(1.06 + 0.35 * v, a, 0.026 + 0.012 * Math.sin(Math.PI * v));
  }), { color: '#1d2023', kind: KIND.shirt }, trunk);
  put(surface(36, 2, (u, v) => trunkAt(0.97 + 0.045 * v, u * TAU, 0.018)), { color: '#0f1012', kind }, trunk);
  for (const x of [-0.11, 0.11]) put(box(0.05, 0.05, 0.03, x, 0.992, 0.118), { color: '#5b5f62', kind: KIND.metal }, trunk);
  put(rope([[0.03, 1.53, -0.225], [0.17, 1.52, -0.12], [0.16, 1.53, 0.05], [0.045, 1.565, 0.13]], 0.009, 26, 8), { color: C.black, kind }, (x, y, z) => ['chest', 'head', smooth(-0.02, 0.09, z)]);
  put(new THREE.CylinderGeometry(0.029, 0.026, 0.03, 20).rotateX(Math.PI / 2).translate(0, 1.572, 0.142), { color: '#24282b', kind }, only('head'));
  put(new THREE.CircleGeometry(0.018, 18).translate(0, 1.572, 0.1575), { color: C.tank2, kind }, only('head'));
  put(rod([0, 1.572, 0.1], [0, 1.572, 0.132], 0.013, 10), { color: C.black, kind }, only('head'));
  // Máscara de buceo: faldón, marco, cristal y tira.
  const mask = (r, z, h) => (u) => {
    const a = u * TAU;
    const q = (t) => Math.sign(t) * Math.abs(t) ** 0.62;
    const nose = h * 0.42 * bump(q(Math.sin(a)), 0, 0.28) * (Math.cos(a) < 0 ? 1 : 0);
    return [q(Math.sin(a)) * r, 1.643 + q(Math.cos(a)) * h - nose, z + (z > 0.12 ? 0.012 : 0) - 0.55 * (q(Math.sin(a)) * r) ** 2 / 0.09];
  };
  const layers = [mask(0.068, 0.086, 0.036), mask(0.07, 0.116, 0.037), mask(0.069, 0.126, 0.036), mask(0.06, 0.127, 0.029), mask(0.058, 0.123, 0.028)];
  put(surface(44, 4, (u, v) => layers[Math.round(v * 4)](u)), { color: C.black, kind }, only('head'));
  put(surface(44, 3, (u, v) => {
    const [x, y, z] = layers[4](u);
    return [x * v, 1.641 + (y - 1.641) * v, z + 0.004 * (1 - v)];
  }), { color: '#16313c', kind: KIND.gloss }, only('head'));
  put(surface(30, 1, (u, v) => {
    const a = 0.95 + (TAU - 1.9) * u;
    return [Math.sin(a) * 0.092, 1.633 + 0.022 * v, 0.012 + Math.cos(a) * 0.116];
  }), { color: C.black, kind }, only('head'));
  return build();
}

export const OUTFITS = { tourist: buildTourist, diver: buildDiver };
