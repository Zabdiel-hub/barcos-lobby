// Ropa que comparten Martín y Don Pelícano en los diálogos, como en sus dibujos: camisa celeste abierta,
// camiseta crema de tirantes y chonete blanco gastado. Esculpida de una pieza sobre el tronco de body.js.
import * as THREE from '../three.js';
import { ball, bump, carve, clamp, mix, smooth, tone, trunk, trunkAt, trunkGap } from '../biologist/body.js';
import { cut, mold, seal } from '../captain/sculpt.js';
import { blend, chain, limb } from '../fishing/view/sdf.js';
import { surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';

const TAU = Math.PI * 2;
const cloth = KIND.shirt;
const C = {
  shirt: tone('#4c8db3'), faded: tone('#83b4ca'), seam: tone('#2f6280'), tank: tone('#ece2c8'), dirt: tone('#ab9a78'),
  hat: tone('#e6e0d0'), worn: tone('#b3a68b'), band: tone('#cfc4a8'), under: tone('#a39c8b'),
};
const spots = (x, y, z) => 0.5 + 0.25 * (Math.sin(x * 31 + 3 * Math.sin(z * 17 + y * 9)) + Math.sin(y * 43 + z * 23 + 2 * Math.sin(x * 19)));
const faded = (x, y, z) => mix(C.shirt, C.faded, 0.2 * spots(x * 2.3, y * 1.9, z * 2) + 0.12 * smooth(0.5, 0.9, spots(x, y, z)));
const turn = (x, z) => Math.abs(Math.atan2(x, z + 0.006));

export function addTank(put, stained = 0) {
  const neckline = (a) => 1.447 - 0.082 * smooth(1.0, 0.1, Math.abs(a));
  put(surface(90, 60, (u, v) => {
    const a = (u - 0.5) * 3.4;
    const y = 0.86 + (neckline(a) - 0.86) * v;
    const fold = 0.0032 * Math.sin(a * 6 + y * 34 + 1.5 * Math.sin(y * 17)) * smooth(1.34, 1.1, y) + 0.0016 * Math.sin(a * 15 - y * 46);
    return trunkAt(y, a, 0.007 + fold + 0.0026 * bump(v, 0.985, 0.014));
  }), {
    kind: cloth, ao: 1.05,
    tint: (x, y, z, u, v) => mix(mix(C.tank, C.dirt, stained * smooth(0.66, 0.92, spots(x * 1.6, y * 1.2 + 0.3, z))), C.dirt, 0.4 * bump(v, 0.962, 0.005)),
  }, trunk);
}

/** arms: los dos brazos de rig.js. La manga llega a `reach` del brazo. */
export function addOpenShirt(put, { L, R }, reach = 0.2) {
  const open = (y) => 0.066 + 0.012 * smooth(1.2, 0.95, y) + 0.016 * smooth(1.33, 1.46, y);
  const sleeves = [L, R].map((arm) => {
    const d = [0, 1, 2].map((i) => (arm.elbow[i] - arm.shoulder[i]) / Math.hypot(...arm.elbow.map((e, j) => e - arm.shoulder[j])));
    const at = (t, r) => [...arm.shoulder.map((c, i) => c + d[i] * t), r];
    const s = Math.sign(arm.shoulder[0]);
    const line = [[s * 0.13, 1.404, -0.01, 0.049], at(0.0, 0.0525), at(0.1, 0.0535), at(reach + 0.03, 0.061)];
    const inner = [at(reach - 0.035, 0.0445), at(reach + 0.06, 0.0505)];
    return {
      arm,
      gap(x, y, z) {
        const t = arm.along(x, y, z);
        const crush = bump(t, 0.06, 0.06) + 0.5;
        let g = chain(x, y, z, line, 0.008) + 0.0032 * crush * Math.sin(y * 88 + z * 46 + 1.7 * Math.sin(z * 31 + x * 40));
        g += 0.0016 * bump(t, reach - 0.026, 0.0032) - 0.0014 * smooth(reach - 0.026, reach - 0.02, t); // dobladillo
        return carve(cut(g, t - reach, 0.004), limb(x, y, z, ...inner), 0.004);
      },
      hem: (x, y, z) => arm.along(x, y, z) - reach,
    };
  });
  const torso = (x, y, z) => {
    const low = smooth(1.28, 0.9, y);
    const loose = 0.016 + 0.019 * low;
    const folds = 0.0034 * Math.sin(x * 44 + y * 27 + 1.8 * Math.sin(y * 23 + z * 11)) * smooth(1.44, 1.3, y)
      + 0.0045 * low * Math.sin(Math.atan2(x, z) * 9 + y * 8) + 0.0018 * Math.sin(y * 70 - Math.abs(x) * 60) * smooth(1.42, 1.3, y);
    return cut(cut(trunkGap(x, y, z) - loose - folds, y - 1.463, 0.014), 0.868 - y, 0.005);
  };
  const body = (x, y, z) => blend(torso(x, y, z), limb(Math.abs(x), y, z, [0.05, 1.47, -0.022, 0.0275], [0.15, 1.427, -0.014, 0.0385]), 0.03);
  const arcAt = (x, z) => turn(x, z) * 0.15;
  const field = (x, y, z) => {
    let d = blend(body(x, y, z), sleeves[x > 0 ? 0 : 1].gap(x, y, z), 0.022);
    if (z > -0.03) {
      const arc = arcAt(x, z);
      d += 0.0017 * bump(arc - open(y), 0.0285, 0.003) - 0.0014 * smooth(0.0285, 0.024, arc - open(y)); // tapeta doble
      d = carve(d, arc - open(y), 0.004);
      // Bolsillo de parche, a su izquierda.
      if (x > 0) {
        const gap = body(x, y, z);
        const tip = 0.012 * (1 - Math.min(1, Math.abs(arc - 0.142) / 0.036));
        const pad = cut(cut(gap - 0.0032, Math.abs(arc - 0.142) - 0.036, 0.002), Math.max(y - 1.335, 1.252 - tip - y), 0.002);
        d = blend(d, pad, 0.0015);
      }
    }
    return d;
  };
  const arms = (x, y, z) => sleeves[x > 0 ? 0 : 1];
  const sleeved = (x, y, z) => smooth(0.014, -0.014, arms(x).gap(x, y, z) - body(x, y, z));
  const reachX = Math.max(...[L, R].map((a) => Math.abs(a.elbow[0]))) + 0.085;
  const [back, front] = [Math.min(-0.16, ...[L, R].map((a) => a.elbow[2] - 0.085)), Math.max(0.185, ...[L, R].map((a) => a.elbow[2] + 0.085))];
  put(mold(field, [-reachX, 0.855, back], [reachX, 1.51, front], 0.0048), {
    kind: cloth, ao: 1, glow: 0.06,
    tint(x, y, z) {
      const arc = arcAt(x, z);
      const s = sleeved(x, y, z);
      const edge = z > 0 ? arc - open(y) : 1;
      let line = (1 - s) * (0.3 * bump(edge, 0.0285, 0.005) + 0.4 * bump(y, 0.886, 0.005));
      if (x > 0 && z > 0) {
        const [a, b] = [Math.abs(arc - 0.142), 1.252 - 0.012 * (1 - Math.min(1, Math.abs(arc - 0.142) / 0.036))];
        if (a < 0.039 && y > b - 0.003 && y < 1.34) line += 0.85 * Math.max(bump(a, 0.0345, 0.0034), bump(y, b + 0.002, 0.0034), bump(y, 1.316, 0.0034));
      }
      return mix(faded(x, y, z), C.seam, clamp(0.62 * line, 0, 1));
    },
  }, (x, y, z) => {
    const arm = arms(x);
    const s = sleeved(x, y, z) * arm.arm.share(x, y, z);
    const k = x > 0 ? 'L' : 'R';
    const [a, b, t] = trunk(x, y);
    return [[a, (1 - t) * (1 - s)], [b, t * (1 - s)], [`arm${k}`, s]];
  });
  // Botones en un borde.
  for (let i = 0; i < 6; i++) {
    const y = 0.93 + i * 0.083;
    const a = -(open(y) + 0.0155) / 0.15;
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    let r = 0.25;
    for (let k = 0; k < 50; k++) r -= field(dx * r, y, dz * r - 0.006) * 0.6;
    const g = new THREE.SphereGeometry(0.0062, 16, 10).scale(1, 1, 0.42).rotateY(a).translate(dx * (r + 0.001), y, dz * (r + 0.001) - 0.006);
    put(g, { color: '#e4ddcb', kind: KIND.gloss }, trunk);
  }
  // Cuello: sube por la nuca, dobla y cae en dos picos abiertos.
  const profile = [[0.064, 0.062, 1.458], [0.0665, 0.066, 1.487], [0.07, 0.071, 1.507], [0.077, 0.078, 1.512], [0.087, 0.088, 1.5], [0.1, 0.099, 1.481], [0.1135, 0.11, 1.46]];
  put(surface(90, 18, (u, v) => {
    const a = 0.5 + (TAU - 1.0) * u;
    const near = Math.min(a, TAU - a);
    const fall = smooth(1.5, 0.5, near);
    const q = v * 6;
    const i = Math.min(5, Math.floor(q));
    const [rx, rz, y] = profile[i].map((p, k) => p + (profile[i + 1][k] - p) * (q - i));
    const tuck = 0.034 * smooth(0.68, 0.5, near) * (1 - v); // los extremos nacen dentro de la camisa
    return [Math.sin(a) * (rx + 0.012 * fall * v), y - tuck - fall * (0.02 + 0.062 * v * v + 0.008 * v), -0.014 + Math.cos(a) * (rz + fall * 0.036 * v)];
  }), {
    kind: cloth, ao: (x, y, z, u, v) => 0.66 + 0.4 * smooth(0.1, 0.5, v),
    tint: (x, y, z, u, v) => mix(faded(x, y, z), C.seam, 0.6 * Math.max(bump(v, 0.93, 0.02), v > 0.4 ? bump(Math.min(u, 1 - u), 0.012, 0.004) : 0)),
  }, trunk);
}

/** Chonete de tela gruesa, con ojales, pespuntes y manchas. at: [y, z] del centro de la cabeza · size: escala · tilt: cabeceo. */
export function addBucketHat(put, { at, size = 1, tilt = 0, stains = 0.5, tall = 1 }, follow) {
  const rim = new THREE.CatmullRomCurve3([[0.001, 0.143], [0.03, 0.1445], [0.06, 0.1425], [0.0755, 0.135], [0.083, 0.119], [0.0875, 0.092], [0.091, 0.068], [0.094, 0.056], [0.1, 0.05], [0.12, 0.0385], [0.145, 0.0185], [0.152, 0.0115], [0.1525, 0.0085], [0.147, 0.0105], [0.12, 0.031], [0.0925, 0.049], [0.086, 0.07]].map(([r, y]) => new THREE.Vector3(r, y * (y > 0.06 ? 1 : 1), 0)));
  const point = (a, v, out = 0) => {
    const { x: r, y } = rim.getPoint(v);
    const brim = smooth(0.1, 0.15, r);
    const soft = (0.0026 * Math.sin(a * 3 + 0.6) + 0.0016 * Math.sin(a * 7 + v * 13) + 0.0011 * Math.sin(a * 11 - v * 29)) * smooth(0, 0.03, r);
    const wide = (r + out + soft * (1 - brim)) * size;
    const flop = 0.0055 * Math.sin(a * 2 + 0.9) + 0.0035 * Math.sin(a * 5 + 2);
    const h = (0.017 + (y > 0.056 ? 0.056 + (y - 0.056) * tall : y) + soft * 0.8 + brim * flop + 0.009 * Math.abs(Math.sin(a)) * brim) * size;
    const [x, z] = [Math.sin(a) * wide * 0.95, Math.cos(a) * wide * 1.08 - 0.006];
    return [x, at[0] + h * Math.cos(tilt) - z * Math.sin(tilt), at[1] + z * Math.cos(tilt) + h * Math.sin(tilt)];
  };
  put(seal(surface(150, 96, (u, v) => point(u * TAU + Math.PI, v)), 150), {
    kind: cloth,
    tint(x, y, z, u, v) {
      const a = u * TAU;
      if (v > 0.765) return mix(C.under, C.worn, 0.35 * spots(x * 3, y, z * 3) + 0.25 * Math.abs(Math.cos(v * 130)));
      const band = smooth(0.338, 0.342, v) * smooth(0.452, 0.448, v);
      const stitch = v > 0.53 && v < 0.74 ? 0.34 * smooth(0.55, 0.95, Math.cos(v * 190)) : 0;
      const seam = 0.45 * (bump(v, 0.345, 0.0035) + bump(v, 0.445, 0.0035) + bump(v, 0.2, 0.004)) + 0.3 * bump(Math.abs(Math.sin(a)), 0, 0.016) * smooth(0.2, 0.22, v) * smooth(0.5, 0.48, v);
      const stain = stains * smooth(0.66, 0.84, spots(x * 1.5 + 0.35, y * 1.1 + 0.2, z * 1.4));
      const rubbed = 0.5 * bump(v, 0.742, 0.016) + 0.22 * bump(v, 0.47, 0.02);
      return mix(mix(C.hat, C.band, band), C.worn, clamp(stain + stitch + seam + rubbed, 0, 0.85));
    },
    ao: (x, y, z, u, v) => (v > 0.765 ? 0.66 : 1.08) * (1 - 0.25 * bump(v, 0.47, 0.012)),
  }, follow);
  // Ojales de metal a los lados.
  for (const a of [0.95, 1.2, -0.95, -1.2]) {
    const [x, y, z] = point(a, 0.29, 0.0012);
    put(new THREE.TorusGeometry(0.0042 * size, 0.0014 * size, 8, 18).rotateY(a).translate(x, y, z), { color: '#8d877a', kind: KIND.metal }, follow);
    put(ball(0.0034 * size, x, y, z, 1, 1, 1, 10), { color: '#191613', kind: cloth }, follow);
  }
  return point;
}
