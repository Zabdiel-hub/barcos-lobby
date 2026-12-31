// El pelícano del techo: ave realista, sentada en el nido de la panga (el nido está en visual/panga.js).
// Medidas propias: alto 1, pico hacia +z. El shader (KIND.feather, define BIRD) la hace respirar,
// girar la cabeza, abrir el pico y parpadear.
import * as THREE from '../three.js';
import { bakeOcclusion } from '../visual/bake.js';
import { dress } from './clothes.js';
import { createBuilder, surface } from '../visual/geometry.js';
import { NEST } from '../visual/canopy.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';

const SIZE = 0.4;       // m de alto
const FACING = -1.15;   // rad: sentado de lado, mirando a babor y algo hacia popa
const REACH = 1.4;      // rad que gira la cabeza a cada lado
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const tone = (hex) => new THREE.Color(hex).toArray();
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const C = {
  back: tone('#6d6258'), belly: tone('#40342c'), wing: tone('#7c7268'), flight: tone('#2f2824'),
  neck: tone('#e9e1cd'), nape: tone('#d9c79c'), crown: tone('#e6cf86'), face: tone('#5c4a4a'),
  bill: tone('#b99a72'), billEdge: tone('#c96f4e'), hook: tone('#d8b04a'), pouch: tone('#7a4238'),
};
// Códigos de vDecal.x: -1 plumón, -2 pico, -3 ojo; de 0 en adelante, plumas en hileras.
const DOWN = () => [-1, 0];
const BILL = () => [-2, 0];

/** Tubo de sección ovalada a lo largo de una curva del plano YZ. */
function loft(points, radius, around, along) {
  const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const spots = Array.from({ length: along + 1 }, (_, i) => [curve.getPoint(i / along), curve.getTangent(i / along)]);
  return surface(around, along, (u, v) => {
    const [p, t] = spots[Math.round(v * along)];
    const [rx, ry] = radius(v);
    const a = u * TAU;
    return [Math.sin(a) * rx, p.y + Math.cos(a) * ry * t.z, p.z - Math.cos(a) * ry * t.y];
  });
}

const girth = (t) => Math.sin(Math.PI * (0.05 + 0.95 * t) ** 0.72) ** 0.62;
const bodyAt = (t, a, out = 0) => {
  const r = girth(t);
  return [
    Math.sin(a) * (0.185 * r + out),
    0.27 + 0.05 * Math.sin(Math.PI * t) - 0.03 * t + Math.cos(a) * (0.19 * r + out),
    0.27 - 0.76 * t,
  ];
};
/** Cuánto sigue a la cabeza cada altura del cuello. */
const follow = (y) => smooth(0.48, 0.88, y);

/** Punto del ala plegada, `extra` por encima de las plumas. */
function wingAt(side, u, v, extra = 0) {
  const t = 0.1 + 0.98 * v;
  const top = 0.16 + 0.1 * v;
  const low = top + (1.78 - 1.05 * v ** 1.6) * (0.35 + 0.65 * smooth(0, 0.18, v)) * (1 - 0.8 * smooth(0.82, 1, v));
  const a = top + (low - top) * u;
  const [x, y, z] = bodyAt(Math.min(t, 0.93), a, extra - 0.006 + (0.022 + 0.018 * Math.sin(Math.PI * clamp(u * 1.15, 0, 1))) * smooth(0, 0.16, v) * smooth(1.02, 0.86, u));
  const past = Math.max(0, t - 0.93);
  return [side * (x * (1 - past * 2.2) + 0.006), y - past * 0.12, z - past * 0.95];
}

/** dressed: con la ropa de Don Pelícano; los de la isla van sin ella. */
export function buildBird(dressed = false) {
  const { add, build } = createBuilder();
  const kind = KIND.feather;
  const breathe = (x, y) => smooth(0.1, 0.3, y);

  // Cuerpo: dorso gris pardo y vientre oscuro.
  add(surface(36, 30, (u, t) => bodyAt(t, u * TAU)), {
    kind, band: breathe, tint: (x, y, z) => blend(C.belly, C.back, Math.max(smooth(0.2, 0.36, y), 0.6 * smooth(0.05, 0.2, z))),
    decal: (u, t) => [u * 22, t * 15], ao: (x, y) => 0.35 + 0.65 * smooth(0.1, 0.34, y),
  });
  // Alas plegadas: coberteras con borde claro y remeras largas y oscuras que se cruzan sobre la cola.
  for (const side of [-1, 1]) {
    add(surface(18, 30, (u, v) => wingAt(side, u, v)), {
      kind, band: breathe,
      tint: (x, y, z, u, v) => blend(C.wing, C.flight, smooth(0.5, 0.72, v + 0.14 * u)),
      // Hileras cortas en el hombro que se alargan hacia la punta.
      decal: (u, v) => [u * 9, 11 * v - 5 * v * v],
      ao: (x, y, z, u) => 1 - 0.35 * smooth(0.8, 1, u),
    });
  }
  // Cola corta y ancha.
  add(surface(10, 4, (u, v) => {
    const a = (u - 0.5) * 0.9;
    const r = 0.1 + 0.2 * v;
    return [Math.sin(a) * r, 0.27 + 0.02 * Math.cos(a * 3) - 0.03 * v, -0.4 - Math.cos(a) * r];
  }), { kind, tint: () => C.flight, decal: (u, v) => [u * 7, v * 0.9], ao: 0.8 });

  // Cuello en S.
  add(loft([[0.33, 0.12], [0.46, 0.2], [0.6, 0.17], [0.74, 0.1], [0.87, 0.1], [0.95, 0.16]], (v) => {
    const r = 0.052 + 0.1 * (1 - smooth(0, 0.42, v)) + 0.006 * smooth(0.8, 1, v);
    return [r, r * 1.08];
  }, 22, 34), {
    kind, wave: (x, y) => follow(y), band: 0.5,
    tint: (x, y, z, u) => blend(blend(C.wing, C.neck, smooth(0.38, 0.56, y)), C.nape, 0.7 * smooth(0.12, 0, Math.min(u, 1 - u)) * smooth(0.5, 0.65, y)),
    decal: DOWN, ao: 1,
  });

  // Cabeza: corona amarilla, plumón blanco y piel oscura alrededor del ojo.
  const head = [0.955, 0.19];
  const ball = (rx, ry, rz, y, z, x = 0) => new THREE.SphereGeometry(1, 24, 16).scale(rx, ry, rz).translate(x, y, z);
  add(ball(0.056, 0.06, 0.094, ...head), {
    kind, wave: 1, decal: DOWN,
    tint: (x, y, z) => blend(blend(C.neck, C.crown, smooth(0.955, 0.99, y)), C.face, smooth(0.21, 0.245, z) * smooth(0.995, 0.97, y)),
  });
  for (const side of [-1, 1]) {
    add(ball(0.011, 0.0185, 0.0185, 0.968, 0.222, side * 0.046), { kind, wave: 1, tint: () => C.face, decal: (u, v) => [-3, 1 - v] });
  }

  // Pico largo, casi recogido sobre el pecho. band: cuánto se mueve al abrirlo (solo la parte de abajo).
  const from = [0.952, 0.255];
  const way = [-0.6, 0.8];
  const long = 0.5;
  const along = (d, off) => [from[0] + way[0] * d * long + way[1] * off, from[1] + way[1] * d * long - way[0] * off];
  add(surface(14, 26, (u, v) => {
    const a = u * TAU;
    const wide = 0.036 * (1 - 0.42 * v) * (0.75 + 0.25 * smooth(1, 0.93, v)) * smooth(1.04, 0.95, v) + 0.0015;
    const thick = 0.026 * (1 - 0.66 * v) * smooth(1.05, 0.96, v) + 0.002;
    const hook = -0.03 * smooth(0.9, 1, v) ** 2;
    const [y, z] = along(v, Math.cos(a) * thick * (Math.cos(a) > 0 ? 1 : 0.35) + hook);
    return [Math.sin(a) * wide, y, z];
  }), {
    kind, wave: 1, band: 0, decal: BILL,
    tint: (x, y, z, u, v) => blend(blend(C.bill, C.billEdge, 0.8 * smooth(0.2, 0.75, v)), C.hook, smooth(0.9, 0.95, v)),
  });
  add(surface(16, 26, (u, v) => {
    const a = (u - 0.5) * Math.PI;
    const wide = 0.034 * (1 - 0.5 * v) * smooth(1.03, 0.94, v) + 0.0015;
    const sag = 0.012 + 0.075 * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.95)) ** 1.5 * (1 - 0.45 * v);
    const [y, z] = along(v * 0.97, -0.006 - Math.cos(a) * sag);
    return [Math.sin(a) * wide, y, z];
  }), {
    kind, wave: 1, band: 1, glow: 0.25, decal: BILL,
    tint: (x, y, z, u, v) => blend(blend(C.pouch, C.bill, smooth(0.32, 0.5, Math.abs(u - 0.5)) * 0.8), C.hook, smooth(0.93, 0.98, v)),
  });
  if (dressed) dress(add, { girth, bodyAt, wingAt, breathe });
  return bakeOcclusion(build(), { strength: 0.7 });
}

export function createBird(view) {
  const uHead = { value: new THREE.Vector4() }; // giro, cabeceo, pico abierto, párpado
  const uBreath = { value: 0 };
  const mesh = new THREE.Mesh(buildBird(true), createSolidMaterial(view.shared, {
    defines: { BIRD: '', DRY: '', LIVE: '1.0', SHADED: '' },
    uniforms: { uAbsorption: view.absorption, uHead, uBreath },
  }));
  mesh.scale.setScalar(SIZE);
  mesh.position.set(NEST[0], NEST[1] - 0.03, NEST[2]);
  mesh.rotation.y = FACING;
  castsShadow(mesh, 0.03);
  addOutline(mesh, 0.004);
  view.boat.add(mesh);

  const crown = new THREE.Vector3();
  let clock = 0;
  let glance = 0;    // desvío de la mirada, cambia a saltos
  let next = 2;
  let blink = 1.5;

  return {
    mesh,
    update(dt, pose, camera, talking) {
      clock += dt;
      uBreath.value = 0.5 - 0.5 * Math.cos(clock * (talking ? 2.6 : 1.7));
      if ((next -= dt) < 0) {
        next = 1.4 + Math.random() * 4;
        glance = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.5;
      }
      // Mira a la cámara si el cuello le da; si no, al mar. Las aves giran la cabeza de golpe.
      const toCamera = wrap(Math.atan2(camera.position.x - pose.x, camera.position.z - pose.z) - pose.heading - FACING);
      const seen = Math.abs(toCamera) < 2.3;
      const goal = clamp((seen ? toCamera : 0) + (talking && seen ? 0 : glance), -REACH, REACH);
      const h = uHead.value;
      h.x += (goal - h.x) * Math.min(1, dt * 7);
      const nod = talking ? 0.07 * Math.sin(clock * 5.2) - 0.1 : 0.03 * Math.sin(clock * 0.9);
      h.y += (nod - h.y) * Math.min(1, dt * 8);
      const open = talking ? 0.05 + 0.28 * Math.max(0, Math.sin(clock * 15 + 2 * Math.sin(clock * 4.7))) : 0;
      h.z += (open - h.z) * Math.min(1, dt * 20);
      if ((blink -= dt) < -0.16) blink = 1.6 + Math.random() * 3.6;
      h.w = blink < 0 ? Math.sin((-blink / 0.16) * Math.PI) : 0;
    },
    /** Punto de la pantalla (px) sobre su cabeza, o null si queda detrás. */
    top(camera) {
      mesh.localToWorld(crown.set(0, 1.2, 0.15)).project(camera);
      return crown.z < 1 ? [((crown.x + 1) / 2) * innerWidth, ((1 - crown.y) / 2) * innerHeight] : null;
    },
  };
}
