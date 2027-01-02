// Martín, el biólogo, para los diálogos: de cintura para arriba, con la ropa y la cara de su dibujo.
// Se esculpe ya en postura, con la mano en alto y la boca entreabierta; los huesos hacen el resto.
import * as THREE from '../three.js';
import { ball, bump, clamp, mix, smooth, tone, trunk, trunkAt } from '../biologist/body.js';
import { addNeck } from '../captain/clothes.js';
import { addFace, addShortHair, faceField, mouthLine, onto } from '../captain/head.js';
import { mold } from '../captain/sculpt.js';
import { blend, limb } from '../fishing/view/sdf.js';
import { box, rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { addBucketHat, addOpenShirt, addTank } from './clothes.js';
import { createArm, createSculptor, smoothTube, unit } from './rig.js';

const [CY, CZ] = [1.635, 0.012];
const EYE = [0.0308, 0.0085, 0.0702];
const R = 0.0127;
const SLIT = 0.0042;
const FACE = {
  f: 0, grin: 1.75, skin: '#cb8d68', SKIN: tone('#cb8d68'), TAN: tone('#ab6645'), HAIR: tone('#b9b2a6'), STUBBLE: tone('#8f8577'), beard: 1, crow: 1,
  lip: '#b8705d', ear: '#c98a6a', fold: '#99604a', iris: [[0.15, 0.2, 0.2], [0.05, 0.07, 0.075]], brows: ['#9a8f80', '#b3a999', '#7f7466'],
};
const ARMS = {
  L: createArm('L', { shoulder: [0.186, 1.405, -0.012], elbow: [0.25, 1.145, -0.035], wrist: [0.262, 0.91, 0.045], fingers: [-0.02, -1, 0.2], palm: [-1, 0, 0.15] }),
  R: createArm('R', { shoulder: [-0.186, 1.405, -0.012], elbow: [-0.262, 1.15, -0.03], wrist: [-0.335, 1.335, 0.115], fingers: [-0.1, 1, 0.12], palm: [0.15, -0.1, 1] }),
};
export const BONES = [
  ['hips', null, [0, 0.95, 0]], ['spine', 'hips', [0, 1.08, 0]], ['chest', 'spine', [0, 1.26, 0]],
  ['neck', 'chest', [0, 1.475, -0.012]], ['head', 'neck', [0, 1.555, 0]],
  ['jaw', 'head', [0, CY - 0.024, CZ - 0.004]], ['brow', 'head', [0, CY + 0.03, CZ + 0.06]],
  ['smileL', 'head', [0.028, CY - 0.057, CZ + 0.07]], ['smileR', 'head', [-0.028, CY - 0.057, CZ + 0.07]],
  ...[1, -1].flatMap((s) => ['eye', 'lid'].map((n) => [`${n}${s > 0 ? 'L' : 'R'}`, 'head', [s * EYE[0], CY + EYE[1], CZ + EYE[2]]])),
  ...ARMS.L.bones, ...ARMS.R.bones,
];

const { corner, field: faceOf } = faceField(0, FACE.grin, SLIT, 1);
/** Piel de la cara: cráneo, mandíbula, comisuras y cejas. */
function skinFollow(px, py, pz) {
  const [x, y, z] = [Math.abs(px), py - CY, pz - CZ];
  const line = x < corner[0] ? mouthLine(corner, x) : corner[1] + 0.75 * (x - corner[0]); // de la comisura sube hacia la oreja
  const wide = 0.0016 + 0.03 * smooth(corner[0] - 0.004, corner[0] + 0.02, x) + 0.008 * smooth(0.06, 0.03, z);
  const jaw = smooth(wide, -wide, y - line) * smooth(-0.035, 0.03, z - 0.25 * Math.max(0, -y - 0.05));
  const near = Math.hypot(x - corner[0], (y - corner[1]) * 0.9) / 0.02;
  const pull = 0.85 * Math.exp(-near * near) * smooth(0.03, 0.055, z);
  const brow = 0.9 * bump(y, 0.033, 0.0125) * smooth(0.03, 0.055, z) * smooth(0.062, 0.045, x);
  return [['head', (1 - jaw) * (1 - pull) * (1 - brow)], ['jaw', jaw * (1 - pull)], [px > 0 ? 'smileL' : 'smileR', pull], ['brow', brow * (1 - jaw)]];
}

/** Dedos: separación, largo, apertura, cuánto se doblan y grosor. */
const FINGERS = [[0.0295, 0.072, 0.15, 0.17, 0.0089], [0.0102, 0.081, 0.04, 0.13, 0.0092], [-0.0095, 0.076, -0.08, 0.18, 0.0088], [-0.0275, 0.06, -0.22, 0.24, 0.0077]];
/** Antebrazo y mano de una pieza. rest: 0 mano abierta, 1 relajada. */
function addArm(put, arm, rest) {
  const joints = FINGERS.map(([u, long, splay, bend, r]) => {
    const spread = splay * (1 - 0.65 * rest);
    const curl = bend * (1 + 3.6 * rest);
    const seg = [0, 0.25, 0.48, 0.62, 0.75, 0.89, 1];           // nudillo, falange, articulación, falange, articulación, yema, punta
    const bow = [0, 0.3, 0.45, 0.8, 1, 1.35, 1.5];               // se dobla en las articulaciones, no a lo largo
    const fat = [1.1, 1.0, 1.01, 0.95, 0.925, 0.885, 0.7];
    let [a, b, c] = [u, 0.084 - 0.35 * Math.abs(u - 0.008), 0.001];
    const out = [[a, b, c, r * fat[0]]];
    for (let i = 1; i <= 6; i++) {
      const turn = 0.05 + curl * 1.45 * bow[i];
      const side = spread * (1.2 - 0.4 * seg[i]);                // se curvan un poco hacia el dedo corazón
      const step = long * (seg[i] - seg[i - 1]);
      a += step * Math.sin(side) * Math.cos(turn);
      b += step * Math.cos(side) * Math.cos(turn);
      c += step * Math.sin(turn);
      out.push([a, b, c, r * fat[i]]);
    }
    return out;
  });
  const wide = 1 - 0.4 * rest;
  const thumb = [[0.016, 0.02, 0.006, 0.0148], [0.02 + 0.018 * wide, 0.046, 0.014, 0.0127], [0.0235 + 0.025 * wide, 0.061, 0.0178, 0.0109], [0.0265 + 0.0305 * wide, 0.076, 0.021, 0.0107], [0.0285 + 0.0345 * wide, 0.089, 0.0235, 0.0104], [0.0297 + 0.037 * wide, 0.099, 0.0245, 0.0076]];
  // Cada dedo es un solo tubo liso: con cápsulas sueltas cada unión hacía una bola.
  const digits = [...joints, thumb].map((f) => {
    const tube = smoothTube(f, 12);
    const [from, to] = [f[0], f.at(-1)];
    return (u, v, w) => {
      const far = limb(u, v, w, from, to) - 0.025;
      return far > 0.016 ? far : tube(u, v, w); // lejos de donde se funde con la palma
    };
  });
  // Pliegues de flexión por la cara de la palma: [punto, dirección del dedo, grosor].
  const folds = [...joints.flatMap((f) => [2, 4].map((i) => [f, i])), [thumb, 3]].map(([f, i]) => [f[i], unit([0, 1, 2].map((k) => f[i + 1][k] - f[i - 1][k])), f[i][3]]);
  const foldAt = (u, v, w) => {
    let most = 0;
    for (const [p, dir, r] of folds) {
      const [a, b, c] = [u - p[0], v - p[1], w - p[2]];
      if (Math.abs(b) > 0.02 || Math.abs(a) > 1.5 * r) continue;
      most = Math.max(most, bump(a * dir[0] + b * dir[1] + c * dir[2], 0, 0.0022) * smooth(0.1 * r, 0.7 * r, c * dir[1] - b * dir[2]) * smooth(1.45 * r, 1.15 * r, Math.hypot(a, b, c)));
    }
    return most;
  };
  const len = Math.hypot(...arm.wrist.map((c, i) => c - arm.elbow[i]));
  const mid = (t, r) => [...arm.elbow.map((c, i) => c + (arm.wrist[i] - c) * t), r];
  const upper = (t, r) => [...arm.elbow.map((c, i) => c + (arm.shoulder[i] - c) * t), r];
  const lower = [mid(0.3, 0.0415), mid(0.55, 0.0375), mid(0.78, 0.0312), mid(0.95, 0.0272), [...arm.place(0, 0.022, 0), 0.0265]];
  // Doblado: dos tramos fundidos, para que el pliegue del codo sea suave.
  const [above, below] = [smoothTube([upper(0.42, 0.036), upper(0.2, 0.0385), mid(0, 0.0325)], 6), smoothTube([mid(0, 0.0325), mid(0.14, 0.0385), ...lower])];
  const forearm = !rest ? (x, y, z) => blend(above(x, y, z), below(x, y, z), 0.022) : smoothTube([upper(0.42, 0.036), upper(0.24, 0.0425), mid(0.03, 0.041), ...lower]);
  const field = (x, y, z) => {
    const [u, v, w] = arm.toHand(x, y, z);
    const thin = w * 0.36 * smooth(-0.13, 0.0, v); // la muñeca es más ancha que gruesa
    let d = forearm(x + arm.W[0] * thin, y + arm.W[1] * thin, z + arm.W[2] * thin);
    if (v < -0.03) return d;
    const flat = (a, b, k) => limb(u * k + a[0] * (1 - k), v, w, a, b);
    d = blend(d, flat([0.001, 0.014, -0.001, 0.0158], [0.001, 0.077, -0.001, 0.015], 0.44), 0.014);
    d = blend(d, limb(u, v, w, [0.017, 0.024, 0.007, 0.015], [0.027, 0.05, 0.007, 0.0125]), 0.012); // eminencias
    d = blend(d, limb(u, v, w, [-0.021, 0.026, 0.006, 0.0135], [-0.027, 0.064, 0.003, 0.0118]), 0.012);
    let fingers = 1;
    for (let i = 0; i < 4; i++) fingers = Math.min(fingers, digits[i](u, v, w));
    d = blend(d, fingers, 0.007);
    d = blend(d, digits[4](u, v, w), 0.01);
    // Rayas de la palma y pliegues de los dedos.
    if (w > 0) {
      d += 0.0006 * bump(v - 0.056 - 0.3 * (u - 0.01), 0, 0.0036) * smooth(0.036, 0.026, Math.abs(u));
      d += 0.0005 * bump(v - 0.068 + 0.35 * (u + 0.01), 0, 0.0036) * smooth(0.034, 0.022, Math.abs(u + 0.006));
      d += 0.0007 * bump(Math.hypot(u - 0.034, v - 0.018), 0.033, 0.0036) * smooth(0.03, 0.01, u);
      d += 0.00026 * foldAt(u, v, w);
    }
    return d;
  };
  const part = (geometry, keep) => {
    const p = geometry.attributes.position.array;
    const on = (i) => keep(arm.toHand(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])[1]);
    const index = [];
    const from = geometry.index.array;
    for (let i = 0; i < from.length; i += 3) if (on(from[i]) || on(from[i + 1]) || on(from[i + 2])) index.push(from[i], from[i + 1], from[i + 2]);
    return geometry.setIndex(index);
  };
  const points = [upper(0.42, 0), arm.elbow, arm.wrist, arm.place(0, 0.17, 0.02), arm.place(0.07, 0.1, 0), arm.place(-0.05, 0.1, 0)];
  const min = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])) - 0.062);
  const max = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])) + 0.062);
  const base = tone(FACE.skin);
  const pale = tone('#d9a384');
  const skin = {
    kind: KIND.skin, decal: () => [0, 0], ao: 1.05,
    band(x, y, z) {
      const [u, v, w] = arm.toHand(x, y, z);
      let red = 0.35 * smooth(0.0, 0.01, w) * bump(v, 0.03, 0.03);
      for (const f of joints) for (const i of [0, 6]) red = Math.max(red, 0.5 * bump(Math.hypot(u - f[i][0], v - f[i][1], w - f[i][2]), 0, 0.012));
      return red;
    },
    tint(x, y, z) {
      const [u, v, w] = arm.toHand(x, y, z);
      const t = clamp(-v / len, 0, 1);
      const hair = smooth(0.15, 0.35, t) * smooth(0.5, 0.95, Math.sin((u + w) * 700 + 9 * Math.sin(v * 260)) * Math.sin(v * 420 + u * 300)) * smooth(0.01, -0.01, w);
      return mix(mix(mix(base, FACE.TAN, 0.42 * smooth(0, 0.25, t)), pale, 0.7 * smooth(0.002, 0.009, w) * smooth(-0.01, 0.02, v)), FACE.HAIR, 0.3 * hair);
    },
  };
  // La mano, con malla fina; el brazo, más gruesa. Comparten superficie y se solapan en la muñeca.
  const palmBox = [arm.place(0, -0.04, 0), ...[...joints, thumb].flatMap((f) => [f[0], f.at(-1)]).map(([u, v, w]) => arm.place(u, v, w))];
  const low = [0, 1, 2].map((i) => Math.min(...palmBox.map((p) => p[i])) - 0.034);
  const high = [0, 1, 2].map((i) => Math.max(...palmBox.map((p) => p[i])) + 0.034);
  put(part(mold(field, low, high, 0.0022), (v) => v > -0.022), skin, arm.follow);
  put(part(mold(field, min, max, 0.0036), (v) => v < -0.018), skin, arm.follow);

  // Uñas, por el dorso.
  const nail = mix(base, [0.78, 0.52, 0.46], 0.35);
  for (const f of [...joints, thumb]) {
    const [a, b] = [f.at(-2), f.at(-1)];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const r = a[3] * 0.96;
    const o = [0, 1, 2].map((i) => a[i] + t[i] * 0.45);
    const m = Math.hypot(...t);
    const g = new THREE.SphereGeometry(1, 14, 10).scale(r * 0.66, 0.0058, r * 0.26);
    const V = new THREE.Vector3(...t.map((c) => c / m));
    const N = new THREE.Vector3(f === thumb ? 0.5 : 0, 0, -1).addScaledVector(V, V.z).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(V, N), V, N))
      .translate(o[0] + N.x * r * 0.74, o[1] + N.y * r * 0.74, o[2] + N.z * r * 0.74)
      .applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...arm.U), new THREE.Vector3(...arm.V), new THREE.Vector3(...arm.W)).setPosition(...arm.wrist));
    if (new THREE.Matrix4().makeBasis(new THREE.Vector3(...arm.U), new THREE.Vector3(...arm.V), new THREE.Vector3(...arm.W)).determinant() < 0) g.index.array.reverse(); // la mano izquierda es un espejo: sin esto la uña mira hacia dentro
    put(g, { tint: () => nail, kind: KIND.skin, decal: () => [0, 0] }, arm.follow);
  }
}

/** Barba de unos días, cejas más pobladas y mechones de canas en las sienes, pelo a pelo. */
function addWhiskers(put) {
  const hair = (points, r, color) => put(rope(points.map(([x, y, z]) => [x, y + CY, z + CZ]), r, 3, 3), { color, kind: KIND.shirt, wave: 1 }, skinFollow);
  const greys = ['#cfc8bb', '#a79d8f', '#7f7466', '#b9b0a2'];
  let made = 0;
  for (let i = 1; made < 760 && i < 5000; i++) {
    const x = (((i * 0.7548) % 1) - 0.5) * 0.124;
    const y = -0.108 + 0.085 * ((i * 0.5698) % 1);
    const a = Math.abs(x);
    const mouth = a < corner[0] + 0.002 && y < -0.0535 && y > -0.0745;
    const cheek = y > -0.05 - 0.9 * Math.max(0, 0.045 - a) && a > 0.03;
    const lip = a < 0.03 && y > -0.0535 + 0.1 * a && y < -0.0425 && a > 0.003;
    if (mouth || (!lip && (cheek ? y > -0.053 - 0.15 * (a - 0.04) : y > -0.075))) continue;
    const p = onto(faceOf, x, y, 0.0002);
    if (p[2] < 0.02) continue;
    const s = Math.sin(i * 3.3) * 0.0008;
    const q = onto(faceOf, x * 1.012 + s, y - 0.0017, 0.0007);
    const end = onto(faceOf, x * 1.025 + 1.6 * s, y - 0.0036, 0.0009);
    if (Math.abs(q[2] - p[2]) + Math.abs(end[2] - p[2]) > 0.009) continue; // se saldría por el borde del mentón
    made++;
    hair([p, q, end], 0.00027, greys[i % 4]);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 46; i++) { // cejas
      const t = (i * 0.618) % 1;
      const x = 0.0115 + 0.039 * t;
      const y = 0.0272 + 0.0052 * Math.sin(t * 2.5) - 0.002 * t + (((i * 0.37) % 1) - 0.5) * 0.0085 * (1.05 - 0.6 * t);
      hair([onto(faceOf, s * x, y, 0.0002), onto(faceOf, s * (x + 0.0042), y + 0.0026 * (1 - 1.4 * t), 0.0013), onto(faceOf, s * (x + 0.0085), y + 0.003 * (1 - 1.8 * t), 0.0005)], 0.00052, greys[i % 4]);
    }
    for (let i = 0; i < 70; i++) { // sienes y patillas
      const t = (i * 0.618) % 1;
      const z = 0.034 - 0.1 * t;
      const y = 0.05 - 0.02 * ((i * 0.37) % 1);
      const long = (t < 0.28 ? 0.056 : t < 0.5 ? 0.026 : 0.07) * (0.8 + 0.3 * ((i * 0.77) % 1));
      const side = (h, q) => {
        let x = 0.12;
        for (let k = 0; k < 30; k++) x -= faceOf(x, h, q) * 0.7;
        return Math.min(0.078, Math.max(0.055, x));
      };
      const at = (k, out) => [s * (side(y - long * k, z - 0.012 * k) + out), y - long * k, z - 0.012 * k];
      put(rope([at(0, 0.001), at(0.35, 0.0048), at(0.7, 0.005), at(1, 0.002)].map(([x, h, q]) => [x, h + CY, q + CZ]), 0.0015 - 0.0004 * ((i * 0.2) % 1), 9, 5), { color: greys[i % 4], kind: KIND.shirt, wave: 1 }, 'head');
    }
  }
}

/** Dientes, lengua y párpados. */

function addMouthAndLids(put) {
  const L0 = mouthLine(corner, 0);
  const teeth = (up) => put(surface(70, 8, (u, v) => {
    const a = (u - 0.5) * 2;
    const x = a * 0.0225;
    const each = Math.abs(Math.sin(u * Math.PI * 10));
    const tall = (up ? 0.0088 : 0.0068) * (1 - 0.35 * a * a);
    const edge = mouthLine(corner, x) + (up ? -0.0004 - 0.0007 * each : -0.0034 + 0.0006 * each);
    const y = edge + (up ? 1 : -1) * tall * v;
    const z = 0.0812 - (up ? 0 : 0.0016) - 17 * x * x + 0.0007 * each * (1 - v) - 0.0012 * (1 - Math.sin(Math.PI * Math.min(1, v + 0.5)));
    return [x, CY + y, CZ + z];
  }), { kind: KIND.gloss, ao: 1.3, tint: (x, y, z, u, v) => mix([0.72, 0.66, 0.55], [0.34, 0.2, 0.15], clamp(0.9 * smooth(0.14, 0.02, Math.abs(Math.sin(u * Math.PI * 10))) + smooth(0.75, 1, v) + 0.5 * smooth(0.5, 1, Math.abs(u - 0.5) * 2), 0, 1)) }, up ? 'head' : 'jaw');
  teeth(true);
  teeth(false);
  put(ball(0.0145, 0, CY + L0 - 0.0105, CZ + 0.061, 1, 0.42, 1.15, 24), { color: '#a8524a', kind: KIND.gloss, ao: 0.9 }, 'jaw');
  for (const s of [-1, 1]) {
    const [ex, ey, ez] = [s * EYE[0], CY + EYE[1], CZ + EYE[2]];
    // Párpado que baja: un casquete escondido bajo la piel cuando el ojo está abierto.
    put(surface(34, 18, (u, v) => {
      const az = (u - 0.5) * 2.7;
      const el = 0.36 * Math.cos(az * 0.9) + 0.06 + v * 1.1;
      const r = R + 0.0007 + 0.0004 * smooth(0, 0.1, v);
      return [ex + Math.sin(az) * Math.cos(el) * r, ey + Math.sin(el) * r, ez + Math.cos(az) * Math.cos(el) * r];
    }), { kind: KIND.skin, decal: () => [0, 0], ao: 1.05, tint: (x, y, z, u, v) => mix(mix(FACE.SKIN, FACE.TAN, 0.45), [0.05, 0.025, 0.02], smooth(0.09, 0.01, v)) }, s > 0 ? 'lidL' : 'lidR');
  }
}

/** Cámara de fotos clásica, con su correa ancha de cuero. */
function addCamera(put) {
  const leather = { color: '#4a2f20', kind: KIND.gloss };
  const band = (points, half, options) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const up = new THREE.Vector3();
    const side = new THREE.Vector3();
    for (const back of [0, 1]) put(surface(8, 60, (u, v) => {
      const p = curve.getPoint(v);
      const t = curve.getTangent(v);
      up.set(p.x * 0.35, 0, p.z + 0.02).normalize();
      if (p.y > 1.43) up.lerp(new THREE.Vector3(0, 1, 0), smooth(1.43, 1.47, p.y)).normalize();
      side.crossVectors(t, up).normalize();
      const k = (u - 0.5) * 2;
      const lift = (back ? -0.0016 : 0.0016) * (1 - k ** 8);
      return [p.x + side.x * k * half + up.x * lift, p.y + side.y * k * half + up.y * lift, p.z + side.z * k * half + up.z * lift];
    }), { ...options, tint: (x, y, z, u) => mix(tone(options.color), [0.28, 0.17, 0.1], 0.5 * bump(Math.abs(u - 0.5), 0.41, 0.03)) }, trunk);
    return curve;
  };
  band([[0.11, 1.33, -0.15], [0.122, 1.455, -0.1], [0.126, 1.493, -0.02], [0.124, 1.462, 0.072], [0.126, 1.36, 0.142], [0.13, 1.245, 0.163]], 0.0165, leather);
  // Las dos puntas bajan hasta las argollas; la de atrás pasa pegada al costado, por debajo del brazo.
  const front = band([[0.13, 1.25, 0.162], [0.13, 1.17, 0.17], [0.117, 1.09, 0.185], [0.1005, 1.042, 0.1975], [0.0974, 1.0165, 0.1996]], 0.0056, leather);
  band([[0.2386, 1.0165, 0.1768], [0.2375, 1.05, 0.17], [0.222, 1.11, 0.132], [0.197, 1.165, 0.08], [0.177, 1.205, 0.02], [0.163, 1.235, -0.04]], 0.0056, leather);
  put(box(0.026, 0.026, 0.0045, 0.131, 1.236, 0.1655), { color: '#3a2417', kind: KIND.gloss }, trunk);
  // Hebilla, sobre la correa y con su misma inclinación.
  const [spot, run] = [front.getPoint(0.5), front.getTangent(0.5)];
  const lean = new THREE.Matrix4().makeRotationZ(Math.atan2(run.x, -run.y)).setPosition(spot.x, spot.y, spot.z + 0.0022);
  for (const [w, h, dx, dy] of [[0.019, 0.0024, 0, 0.007], [0.019, 0.0024, 0, -0.007], [0.0024, 0.016, 0.0085, 0], [0.0024, 0.016, -0.0085, 0]]) put(box(w, h, 0.003, dx, dy, 0).applyMatrix4(lean), { color: '#9c8a62', kind: KIND.metal }, trunk);
  // El cuerpo se ladea con la barriga: todo se construye recto y se gira.
  const turn = new THREE.Matrix4().makeRotationY(0.16).setPosition(0.168, 0.985, 0.188);
  const part = (g, options) => put(g.applyMatrix4(turn), options, trunk);
  const plate = (w, h, d, r) => mold((x, y, z) => Math.hypot(Math.max(0, Math.abs(x) - w + r), Math.max(0, Math.abs(y) - h + r), Math.max(0, Math.abs(z) - d + r)) - r, [-w - 0.008, -h - 0.008, -d - 0.008], [w + 0.008, h + 0.008, d + 0.008], 0.0038);
  const silver = { color: '#b9b7b0', kind: KIND.metal };
  // A cada lado, un perno con su argolla y el cuero doblado sobre ella.
  for (const s of [-1, 1]) {
    const ring = Array.from({ length: 33 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2;
      const q = (c) => Math.sign(c) * Math.abs(c) ** 0.55;
      return [s * 0.0722 + 0.0078 * q(Math.cos(a)), 0.0272 + 0.0062 * q(Math.sin(a)), 0.0004];
    });
    part(rope(ring, 0.00125, 64, 10), silver);
    part(new THREE.CylinderGeometry(0.0027, 0.0027, 0.0125, 18).rotateZ(Math.PI / 2).translate(s * 0.067, 0.0215, 0), silver);
    part(new THREE.SphereGeometry(0.0036, 18, 14).translate(s * 0.0735, 0.0215, 0), silver);
    part(box(0.0122, 0.0085, 0.0052, s * 0.0715, 0.0345, 0.0004), leather);
    part(box(0.0134, 0.0034, 0.0066, s * 0.0712, 0.046, 0.0004), { color: '#3a2417', kind: KIND.gloss });
  }
  const black = { color: '#1a1a1c', kind: KIND.plastic };
  part(plate(0.0625, 0.0215, 0.018, 0.009), { kind: KIND.plastic, tint: (x, y, z) => mix([0.02, 0.019, 0.018], [0.045, 0.04, 0.036], 0.5 + 0.5 * Math.sin(x * 2600) * Math.sin(y * 2600)) });
  part(plate(0.063, 0.0085, 0.0185, 0.006).translate(0, 0.0285, 0), silver);
  part(plate(0.063, 0.004, 0.0185, 0.0035).translate(0, -0.0245, 0), silver);
  part(box(0.016, 0.009, 0.003, 0.046, 0.0285, 0.018), black); // visor
  part(box(0.0105, 0.0055, 0.003, 0.018, 0.0285, 0.018), black);
  part(new THREE.CylinderGeometry(0.0075, 0.0075, 0.006, 28).translate(-0.04, 0.0395, 0), silver);
  part(new THREE.CylinderGeometry(0.0095, 0.0095, 0.005, 28).translate(0.038, 0.039, 0), silver);
  part(new THREE.CylinderGeometry(0.0036, 0.0036, 0.005, 18).translate(-0.022, 0.039, 0), silver);
  const tube = (r, d, z) => new THREE.CylinderGeometry(r, r, d, 44).rotateX(Math.PI / 2).translate(0.002, -0.003, z);
  part(tube(0.0262, 0.01, 0.021), silver);
  part(tube(0.0242, 0.012, 0.031), { ...black, tint: (x, y, z) => [0.02, 0.02, 0.022].map((c) => c * (1 + 1.2 * Math.max(0, Math.sin(Math.atan2(y - 0.98, x - 0.17) * 42)))) });
  part(tube(0.0228, 0.008, 0.04), silver);
  part(new THREE.TorusGeometry(0.0195, 0.0032, 12, 44).translate(0.002, -0.003, 0.0442), black);
  part(new THREE.SphereGeometry(0.03, 30, 12, 0, Math.PI * 2, 0, 0.62).rotateX(Math.PI / 2).translate(0.002, -0.003, 0.0165), { kind: KIND.gloss, color: '#101a2c' });
}

function addSunglasses(put) {
  const [x0, y0] = [-0.004, 1.37];
  const z0 = trunkAt(1.345, 0, 0.018)[2];
  const frame = { color: '#17130f', kind: KIND.gloss };
  // Cuelgan de una patilla, en vertical: una lente encima de la otra.
  const m = new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.1).setPosition(x0, y0 - 0.055, z0 + 0.006);
  const part = (g, o) => put(g.applyMatrix4(m), o, trunk);
  for (const s of [-1, 1]) {
    const outline = (k, z) => Array.from({ length: 41 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const q = (t) => Math.sign(t) * Math.abs(t) ** 0.72;
      return [s * 0.033 + q(Math.cos(a)) * 0.0255 * k, q(Math.sin(a)) * 0.0205 * k + 0.002 * s * Math.cos(a), z - 0.9 * (s * 0.033 + Math.cos(a) * 0.0255) ** 2];
    });
    part(rope(outline(1, 0.004), 0.0034, 90, 8), frame);
    part(surface(24, 10, (u, v) => {
      const p = outline(1, 0.004)[Math.round(u * 40)] ?? outline(1, 0.004)[0];
      return [s * 0.033 + (p[0] - s * 0.033) * v, p[1] * v, p[2] + 0.002 * (1 - v * v)];
    }), { color: '#2a1d16', kind: KIND.gloss, ao: 1.2 });
    part(rope([[s * 0.058, 0.01, 0.002], [s * 0.061, 0.01, -0.006], [s * 0.045, 0.006, -0.009], [s * -0.02, 0.003, -0.009]], 0.0026, 24, 7), frame);
  }
  part(rope([[-0.01, 0.004, 0.005], [0, 0.008, 0.0065], [0.01, 0.004, 0.005]], 0.003, 14, 8), frame);
}

function addWatch(put) {
  const arm = ARMS.L;
  const follow = () => [['handL', 0.25], ['foreL', 0.75]];
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...arm.U), new THREE.Vector3(...arm.V), new THREE.Vector3(...arm.W)).setPosition(...arm.place(0, -0.028, 0));
  const part = (g, o) => put(g.applyMatrix4(m), o, follow);
  const ring = (u) => [Math.sin(u * Math.PI * 2) * 0.0307, Math.cos(u * Math.PI * 2) * 0.0236];
  part(surface(60, 8, (u, v) => {
    const [a, c] = ring(u);
    const puff = 1 + 0.05 * Math.sin(Math.PI * v);
    return [a * puff, (v - 0.5) * 0.02, c * puff];
  }), { kind: KIND.plastic, tint: (x, y, z, u, v) => mix(tone('#5a3a26'), tone('#3a2417'), 0.6 * bump(Math.abs(v - 0.5), 0.38, 0.05) + 0.3 * Number(Math.sin(u * 160) > 0.6)) });
  // Esfera por fuera de la muñeca.
  const disc = (r, d, z) => new THREE.CylinderGeometry(r, r, d, 40).rotateX(Math.PI / 2).translate(0, 0, -z);
  part(disc(0.0178, 0.0085, 0.0276), { color: '#a9a69c', kind: KIND.metal });
  part(new THREE.TorusGeometry(0.0158, 0.0017, 10, 40).translate(0, 0, -0.032), { color: '#c4c0b4', kind: KIND.metal });
  part(disc(0.0146, 0.001, 0.032), { color: '#efe9d6', kind: KIND.gloss });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    part(box(0.0011, i % 3 ? 0.0018 : 0.0032, 0.0006, 0, 0.0122, 0).rotateZ(a).translate(0, 0, -0.0328), { color: '#221d18', kind: KIND.gloss });
  }
  part(box(0.0013, 0.0095, 0.0006, 0, 0.0042, 0).rotateZ(-0.9).translate(0, 0, -0.0332), { color: '#221d18', kind: KIND.gloss });
  part(box(0.0016, 0.0068, 0.0006, 0, 0.003, 0).rotateZ(1.1).translate(0, 0, -0.0332), { color: '#221d18', kind: KIND.gloss });
  part(new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 14).rotateZ(Math.PI / 2).translate(0.0192, 0, -0.0279), { color: '#a9a69c', kind: KIND.metal });
}

export function buildMartin() {
  const { put, build } = createSculptor(BONES);
  addFace(put, FACE, 0, 1, { slit: SLIT, age: 1, skin: skinFollow, eye: (s) => () => [[s > 0 ? 'eyeL' : 'eyeR', 1]] });
  addMouthAndLids(put);
  addWhiskers(put);
  addShortHair(put, FACE);
  addBucketHat(put, { at: [CY + 0.004, CZ], tilt: -0.05, stains: 0.35 }, 'head');
  addNeck(put, FACE, 0, 1);
  // Vello del pecho en el escote.
  for (let i = 0; i < 150; i++) {
    const a = (((i * 0.618) % 1) - 0.5) * (0.35 + 0.4 * ((i * 0.23) % 1));
    const y = 1.37 + 0.05 * ((i * 0.377) % 1);
    const s = Math.sin(i * 7.7);
    put(rope([trunkAt(y, a, 0.003), trunkAt(y - 0.004, a + 0.02 * s, 0.0044), trunkAt(y - 0.0085, a + 0.05 * s, 0.0034)], 0.00026, 5, 3), { color: i % 3 ? '#a89c8c' : '#8b7c6b', kind: KIND.shirt, wave: 1 }, trunk);
  }
  addTank(put, 0.15);
  addOpenShirt(put, ARMS);
  addArm(put, ARMS.R, 0);
  addArm(put, ARMS.L, 1);
  addCamera(put);
  addSunglasses(put);
  addWatch(put);
  return build();
}
