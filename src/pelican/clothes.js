// Ropa de Don Pelícano, como en su dibujo: chonete blanco gastado con dos anzuelos, camisa celeste
// abierta y camiseta crema por dentro. Se corta sobre su cuerpo, en las medidas de bird.js.
import * as THREE from '../three.js';
import { blend, chain } from '../fishing/view/sdf.js';
import { rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bump = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const tone = (hex) => new THREE.Color(hex).toArray();
const grain = (x, y, z) => 0.5 + 0.25 * (Math.sin(x * 31 + 3 * Math.sin(z * 17)) + Math.sin(y * 43 + z * 23 + 2 * Math.sin(x * 19)));

const C = {
  shirt: tone('#4f8fb2'), faded: tone('#86b3c6'), seam: tone('#35677f'), vest: tone('#efe6cc'), dirt: tone('#a08c66'),
  hat: tone('#d9d3c3'), worn: tone('#a99c82'), band: tone('#bdb196'), under: tone('#8f8878'),
};
const cloth = (x, y, z) => mix(C.shirt, C.faded, 0.75 * smooth(0.45, 0.85, grain(x, y, z)));

/** girth y bodyAt: el cuerpo del ave · wingAt(lado, u, v, extra): el ala plegada, `extra` por encima. */
export function dress(add, { girth, bodyAt, wingAt, breathe }) {
  // Distancia a la piel: cuerpo y arranque del cuello fundidos.
  const NECK = [[0, 0.33, 0.12, 0.15], [0, 0.46, 0.2, 0.092], [0, 0.6, 0.17, 0.06], [0, 0.74, 0.1, 0.053]];
  const skin = (x, y, z) => {
    const t = clamp((0.27 - z) / 0.76, 0, 1);
    const r = girth(t);
    const around = (Math.hypot(x / (0.185 * r), (y - (0.27 + 0.05 * Math.sin(Math.PI * t) - 0.03 * t)) / (0.19 * r)) - 1) * 0.187 * r;
    const front = z - 0.27;
    return blend(front > 0 ? Math.hypot(front, Math.max(around, 0)) : around, chain(x, y, z, NECK), 0.05);
  };
  // La tela va del cuello a la cadera: planos que giran de horizontal a vertical. a = 0 es el pecho.
  const spine = new THREE.CatmullRomCurve3([[0.5, 0.18], [0.42, 0.12], [0.35, 0.02], [0.32, -0.1], [0.31, -0.25]].map(([y, z]) => new THREE.Vector3(0, y, z)));
  const at = (a, v, out) => {
    const p = spine.getPoint(clamp(v, 0, 1));
    const lean = 0.2 + 1.37 * smooth(0, 0.65, v);
    const [dx, dy, dz] = [Math.sin(a), -Math.sin(lean) * Math.cos(a), Math.cos(lean) * Math.cos(a)];
    let r = 0.42;
    for (let i = 0; i < 26; i++) r = Math.max(0.03, r - 0.75 * (skin(dx * r, p.y + dy * r, p.z + dz * r) - out));
    return [dx * r, p.y + dy * r, p.z + dz * r];
  };
  const kind = KIND.shirt;
  const plain = () => [-1, 0];
  const open = (v) => 0.36 + 0.34 * smooth(0, 0.6, v); // media abertura de la camisa
  const folds = (a, v) => 0.0035 * Math.sin(a * 7 + v * 15) * smooth(0.1, 0.4, v) + 0.002 * Math.sin(a * 13 - v * 22);

  // Camiseta: escote redondo y alguna mancha.
  add(surface(30, 22, (u, w) => {
    const a = (u - 0.5) * 2.6;
    const v = 0.12 - 0.07 * (a / 1.3) ** 2 + 0.6 * w;
    return at(a, v, 0.008 + 0.002 * Math.sin(a * 9 + w * 14) + 0.004 * bump(w, 0, 0.04));
  }), {
    kind, band: breathe, decal: plain,
    tint: (x, y, z, u, w) => mix(mix(C.vest, C.dirt, 0.4 * smooth(0.62, 0.9, grain(x * 1.7, y, z))), C.dirt, 0.35 * bump(w, 0.045, 0.016)),
  });
  // Camisa abierta, con el borde de los botones cosido.
  add(surface(76, 34, (u, w) => {
    const a = open(w) + (TAU - 2 * open(w)) * u;
    const edge = smooth(0.03, 0, Math.min(u, 1 - u));
    return at(a, w, 0.017 + folds(a, w) + 0.006 * edge + 0.012 * smooth(0.86, 1, w));
  }), {
    kind, band: breathe, decal: plain,
    tint: (x, y, z, u, w) => mix(cloth(x, y, z), C.seam, 0.7 * Math.max(bump(Math.min(u, 1 - u), 0.034, 0.006), bump(w, 0.955, 0.012))),
    ao: (x, y, z, u, w) => 0.75 + 0.25 * smooth(0, 0.12, w),
  });
  for (let i = 0; i < 5; i++) {
    const v = 0.1 + i * 0.1;
    const [x, y, z] = at(open(v) + 0.07, v, 0.027);
    add(new THREE.SphereGeometry(0.0075, 10, 8).scale(1, 1, 0.6).translate(x, y, z), { color: '#d9d0ba', kind: KIND.gloss, band: 0.5, decal: plain });
  }
  // Bolsillo en el pecho, a un lado.
  add(surface(8, 8, (u, w) => at(-(0.86 + 0.42 * u), 0.2 + 0.17 * w + 0.02 * (w > 0.9 ? Math.abs(u - 0.5) * -2 + 1 : 0), 0.024)), {
    kind, band: breathe, decal: plain,
    tint: (x, y, z, u, w) => mix(cloth(x, y, z), C.seam, 0.75 * smooth(0.14, 0.04, Math.min(u, 1 - u, w, 1 - w))),
  });
  // Mangas cortas: cubren el arranque de las alas; las plumas salen por el puño.
  for (const side of [-1, 1]) {
    add(surface(26, 20, (u, w) => {
      const [x, y, z] = wingAt(side, -0.04 + 1.06 * u, 0.42 * w, 0.013 + 0.02 * smooth(0.4, 0, w) + 0.011 * smooth(0.7, 1, w) + 0.003 * Math.sin(u * 17 + w * 9));
      return [x + side * 0.006, y, z];
    }), {
      kind, band: breathe, decal: plain,
      tint: (x, y, z, u, w) => mix(cloth(x, y, z), C.seam, 0.75 * bump(w, 0.86, 0.018)),
      ao: (x, y, z, u) => 1 - 0.3 * smooth(0.75, 1, u),
    });
  }
  // Cuello de la camisa: sube, dobla y cae en dos picos.
  add(surface(54, 6, (u, w) => {
    const g = 0.4;
    const a = g + (TAU - 2 * g) * u;
    const tip = smooth(0.13, 0, Math.min(u, 1 - u));
    const [out, up] = [[0.012, 0], [0.012, 0.022], [0.015, 0.036], [0.022, 0.038], [0.03, 0.02], [0.034, -0.006 - 0.022 * tip], [0.035, -0.03 - 0.05 * tip]][Math.round(w * 6)];
    const [x, y, z] = at(a, 0.02, out);
    return [x, y + up, z];
  }), { kind, wave: 0, band: 0.5, decal: plain, tint: (x, y, z, u, w) => mix(cloth(x, y, z), C.seam, w > 0.75 && w < 0.9 ? 0.45 : 0) });

  // Chonete: sigue a la cabeza (wave = 1).
  const rim = new THREE.CatmullRomCurve3([[0.001, 0.113], [0.04, 0.114], [0.062, 0.107], [0.072, 0.09], [0.077, 0.055], [0.08, 0.033], [0.084, 0.025], [0.106, 0.013], [0.131, -0.006], [0.1365, -0.011], [0.132, -0.0125], [0.106, 0.006], [0.081, 0.018]].map(([r, y]) => new THREE.Vector3(r, y, 0)));
  const hatAt = (a, w, out = 0) => {
    const { x: r, y } = rim.getPoint(w);
    const soft = 0.0028 * Math.sin(a * 3 + 0.8) + 0.0018 * Math.sin(a * 7 + w * 11);
    const frayed = 0.0016 * Math.sin(a * 41) * bump(w, 0.75, 0.05);
    const wide = r + out + (r > 0.01 ? soft + frayed : 0);
    return [Math.sin(a) * wide * 0.95, 0.99 + y + soft + 0.012 * Math.abs(Math.sin(a)) * smooth(0.09, 0.135, r) + 0.12 * (Math.cos(a) * wide) * 0.6, 0.178 + Math.cos(a) * wide * 1.1];
  };
  add(surface(72, 46, (u, w) => hatAt(u * TAU, w)), {
    kind, wave: 1, decal: plain,
    tint(x, y, z, u, w) {
      if (w > 0.8) return mix(C.under, C.worn, 0.4 * grain(x * 3, y, z * 3));
      const base = w > 0.36 && w < 0.47 ? C.band : C.hat;
      const spots = smooth(0.6, 0.86, grain(x * 2.3 + 1, y * 1.4, z * 2.1));
      const rubbed = 0.75 * bump(w, 0.76, 0.03) + 0.4 * bump(w, 0.19, 0.04) + 0.35 * bump(w, 0.49, 0.02);
      const stitches = w > 0.53 && w < 0.72 ? 0.14 * (1 - Math.abs(Math.cos(w * 105))) : 0;
      return mix(base, C.worn, clamp(0.55 * spots + rubbed + stitches, 0, 0.9));
    },
    ao: (x, y, z, u, w) => (w > 0.8 ? 0.6 : 1),
  });
  // Dos anzuelos prendidos en la cinta.
  for (const [a, turn] of [[-0.75, 1], [-1.2, -1]]) {
    const hook = [[0, 0.03], [0, 0.012], [0, -0.012], [0.007, -0.021], [0.016, -0.016], [0.017, -0.005]];
    add(rope(hook.map(([s, d]) => {
      const [x, y, z] = hatAt(a + (turn * s) / 0.085, 0.42, 0.0065);
      return [x, y + d, z];
    }), 0.0026, 22, 6), { color: '#6b6a66', kind: KIND.gloss, wave: 1, decal: plain });
  }
}
