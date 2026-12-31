// Modelos de caña y carrete. Eje +Y hacia la punta, +Z arriba; el pie del carrete, en y = 0. Metros reales.
// Cuatro tipos: spinning (carrete colgando), surf (de playa), casting (carrete bajo encima) y trolling (curricán).
import * as THREE from '../three.js';
import { createBuilder, rod, rope as cord, surface as sheet } from '../visual/geometry.js';
import { castsShadow } from '../visual/living.js';
import { KIND } from '../visual/solidMaterial.js';
import { strip } from './finish.js';

const TAU = Math.PI * 2;

// Finura de las piezas: 1 en los retratos; en la mano, menos lados, que a ese tamaño no se distinguen.
let fine = 1;
const few = (count, least = 5) => Math.max(Math.min(least, count), Math.round(count * fine));
const revolve = (points, sides) => new THREE.LatheGeometry(points, few(sides, 10));
const torus = (r, thick, around, along) => new THREE.TorusGeometry(r, thick, few(around, 4), few(along, 14));
const sphere = (r, a, b) => new THREE.SphereGeometry(r, few(a, 8), few(b, 6));
const cylinder = (from, to, r, sides) => rod(from, to, r, few(sides, 4));
const rope = (points, r, steps, sides) => cord(points, r, few(steps, 6), few(sides, 5));
const surface = (nu, nv, point) => sheet(few(nu, 10), nv > 60 ? Math.round(nv * Math.max(fine, 0.5)) : few(nv, Math.min(nv, 8)), point);

const SHAPES = {
  spinning: { base: 0.13, length: 1.75, thick: 0.0052, thin: 0.0011, guides: [0.2, 0.38, 0.54, 0.68, 0.8, 0.91, 1], ring: 1, side: -1 },
  surf: { base: 0.17, length: 2.9, thick: 0.0086, thin: 0.0016, guides: [0.24, 0.42, 0.58, 0.72, 0.84, 0.93, 1], ring: 1.35, side: -1, joint: 0.36 },
  casting: { base: 0.112, length: 1.62, thick: 0.0056, thin: 0.0012, guides: [0.17, 0.3, 0.42, 0.53, 0.64, 0.74, 0.83, 0.92, 1], ring: 0.62, side: 1 },
  trolling: { base: 0.31, length: 1.28, thick: 0.0096, thin: 0.0042, guides: [0.2, 0.42, 0.62, 0.81, 1], ring: 1, side: 1, rollers: true },
};

const KINDS = { eva: KIND.shirt, wood: KIND.gloss, metal: KIND.metal, gloss: KIND.gloss };

function kit() {
  const { add, build } = createBuilder();
  /** Pieza torneada. points: [radio, y] · smooth: curva suave o aristas vivas. */
  const turned = (points, options, { smooth = true, sides = 56, x = 0, z = 0 } = {}) => {
    const flat = points.map(([r, y]) => new THREE.Vector2(r, y));
    add(revolve(smooth ? new THREE.SplineCurve(flat).getPoints(few(points.length * 7)) : flat, sides).translate(x, 0, z), options);
  };
  /** Disco o tambor alrededor del eje X. points: [radio, x]. */
  const drum = (points, options, { smooth = false, sides = 64, y = 0, z = 0 } = {}) => {
    const flat = points.map(([r, x]) => new THREE.Vector2(r, x));
    add(revolve(smooth ? new THREE.SplineCurve(flat).getPoints(few(points.length * 7)) : flat, sides).rotateZ(-Math.PI / 2).translate(0, y, z), options);
  };
  return { add, build, lathe: turned, drum };
}
const metalOf = (color) => ({ color, kind: KIND.metal });

/** Anillo de metal con los cantos redondeados. */
const band = (lathe, r, y, h, options) => lathe([[r * 0.93, y], [r, y + h * 0.12], [r, y + h * 0.88], [r * 0.93, y + h]], options, { smooth: false });

/** Empuñadura: un tramo torneado con el material que toque. */
function gripOf(look, from, to) {
  if (look.grip === 'cork') return { color: '#c39a68', kind: KIND.cork, grain: 1 };
  if (look.grip === 'eva') return { color: look.gripColor, kind: KIND.shirt };
  if (look.grip === 'shrink') return { decal: strip(2, from, to), kind: KIND.shirt };
  return { decal: strip(2, from, to), kind: KIND.gloss };
}

function spinningHandle(look, shape, long) {
  const { add, build, lathe } = kit();
  const trim = metalOf(look.metal);
  const back = long ? -0.62 : -0.298;
  const grip = gripOf(look, back, 0.13);
  const seat = { decal: strip(3, -0.062, 0.056), kind: KIND.gloss };
  if (long) lathe([[0.0125, back], [0.0165, back + 0.015], [0.0168, back + 0.06], [0.0142, back + 0.12], [0.0136, -0.2], [0.0138, -0.06]], grip);
  else lathe([[0.0118, back], [0.0152, -0.286], [0.0156, -0.262], [0.0140, -0.2], [0.0124, -0.12], [0.0126, -0.06]], grip);
  const front = shape.base + 0.002;
  lathe([[0.0136, 0.052], [0.0136, 0.074], [0.0120, front * 0.8], [0.0088, front - 0.006], [shape.thick + 0.0014, front]], grip);
  // Tapón de goma con aro de metal.
  lathe([[0.0001, back - 0.0145], [0.0095, back - 0.014], [0.0140, back - 0.008], [0.0144, back + 0.001], [0.0128, back + 0.004]], { color: '#0c0d0f', kind: KIND.shirt });
  band(lathe, long ? 0.0172 : 0.0153, back + 0.002, 0.0045, trim);
  // Portacarretes.
  lathe([[0.0127, -0.062], [0.0132, -0.05], [0.0128, 0.0], [0.0132, 0.044], [0.0134, 0.054]], seat);
  for (let i = 0; i < 9; i++) add(torus(0.01305, 0.00055, 8, 56).rotateX(Math.PI / 2).translate(0, 0.020 + i * 0.0021, 0), { color: look.bodyMetal ? look.metal : '#1b1e20', kind: KIND.metal });
  band(lathe, 0.0150, -0.067, 0.0085, trim);
  band(lathe, 0.0137, -0.056, 0.0018, metalOf(look.trim));
  band(lathe, 0.0152, 0.041, 0.0125, trim);
  for (let i = 0; i < 26; i++) { // moleteado de la tuerca
    const a = (i / 26) * TAU;
    add(cylinder([Math.sin(a) * 0.0151, 0.0432, Math.cos(a) * 0.0151], [Math.sin(a) * 0.0151, 0.0516, Math.cos(a) * 0.0151], 0.00055, 6), trim);
  }
  band(lathe, shape.thick + 0.0031, front - 0.002, 0.0042, trim);
  return build();
}

function castingHandle(look, shape) {
  const { add, build, lathe } = kit();
  const trim = metalOf(look.metal);
  const cork = gripOf(look);
  const seat = { color: look.dark, kind: KIND.shirt };
  // Mango partido: remate de corcho, vara a la vista y portacarretes con gatillo.
  lathe([[0.0120, -0.262], [0.0150, -0.254], [0.0152, -0.236], [0.0136, -0.205], [0.0098, -0.188]], cork);
  lathe([[0.0001, -0.2745], [0.0100, -0.274], [0.0142, -0.268], [0.0140, -0.260]], { color: '#0c0d0f', kind: KIND.shirt });
  band(lathe, 0.0152, -0.262, 0.004, trim);
  band(lathe, 0.0104, -0.189, 0.005, trim);
  lathe([[0.0074, -0.186], [0.0074, -0.09]], { decal: strip(1, -0.186, -0.09), kind: KIND.gloss }, { smooth: false });
  band(lathe, 0.0108, -0.094, 0.004, trim);
  lathe([[0.0098, -0.091], [0.0128, -0.078], [0.0138, -0.055], [0.0126, -0.02], [0.0126, 0.03], [0.0138, 0.05]], seat);
  band(lathe, 0.0148, 0.046, 0.011, trim);
  lathe([[0.0136, 0.056], [0.0140, 0.068], [0.0120, 0.092], [0.0082, shape.base], [shape.thick + 0.001, shape.base + 0.003]], cork);
  band(lathe, shape.thick + 0.0024, shape.base, 0.0035, trim);
  for (let i = 0; i < 8; i++) add(torus(0.0128, 0.0005, 8, 56).rotateX(Math.PI / 2).translate(0, 0.024 + i * 0.0026, 0), { color: '#2b332e', kind: KIND.metal });
  // Gatillo para el dedo índice.
  add(rope([[0, 0.004, -0.010], [0, -0.002, -0.0165], [0, -0.013, -0.0245], [0, -0.027, -0.0285]], 0.0036, 26, 14), seat);
  add(sphere(0.0039, 18, 14).translate(0, -0.0275, -0.0286), seat);
  return build();
}

function trollingHandle(look, shape) {
  const { add, build, lathe } = kit();
  const gold = metalOf(look.metal);
  const silver = metalOf('#c9ced3');
  const foam = { color: look.gripColor, kind: KIND.shirt };
  // Culata de aluminio con cruceta para el cinturón de pelea.
  lathe([[0.0165, -0.40], [0.0172, -0.392], [0.0172, -0.12], [0.0165, -0.112]], silver, { smooth: false });
  for (const y of [-0.385, -0.13]) band(lathe, 0.0186, y, 0.009, gold);
  lathe([[0.0001, -0.436], [0.0150, -0.436], [0.0170, -0.430], [0.0170, -0.402], [0.0160, -0.398]], gold, { smooth: false });
  for (const turn of [0, Math.PI / 2]) add(new THREE.BoxGeometry(0.0345, 0.013, 0.0042).rotateY(turn).translate(0, -0.432, 0), { color: '#0a0b0c', kind: KIND.shirt });
  // Portacarretes macizo con dos tuercas.
  lathe([[0.0165, -0.112], [0.0174, -0.104], [0.0174, 0.082], [0.0165, 0.09]], gold, { smooth: false });
  for (let i = 0; i < 14; i++) add(torus(0.0174, 0.0007, 8, 56).rotateX(Math.PI / 2).translate(0, 0.036 + i * 0.0026, 0), gold);
  for (const [y, h] of [[-0.062, 0.016], [0.046, 0.013], [0.062, 0.013]]) {
    band(lathe, 0.0212, y, h, gold);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      add(cylinder([Math.sin(a) * 0.0211, y + 0.002, Math.cos(a) * 0.0211], [Math.sin(a) * 0.0211, y + h - 0.002, Math.cos(a) * 0.0211], 0.0009, 6), gold);
    }
  }
  // Mango delantero largo: con las dos manos.
  lathe([[0.0168, 0.09], [0.0205, 0.1], [0.0208, 0.16], [0.0196, 0.23], [0.0160, 0.288], [shape.thick + 0.002, shape.base]], foam);
  band(lathe, shape.thick + 0.0045, shape.base - 0.003, 0.007, gold);
  return build();
}

/** Carrete de bobina fija. wide: tamaño · cone: bobina larga y cónica, de lance largo. */
function spinningReel(look, wide, cone) {
  const [still, spin, turn] = [kit(), kit(), kit()];
  let { add, lathe } = still;
  const body = { color: look.body, kind: look.bodyMetal ? KIND.metal : KIND.gloss };
  const trim = metalOf(look.metal);
  const dark = { color: '#0b0c0e', kind: KIND.gloss };
  const Z = -0.075;
  const at = { z: Z };
  // Pie y cuello.
  add(rope([[0, -0.029, -0.0128], [0, -0.012, -0.0142], [0, 0.012, -0.0142], [0, 0.031, -0.0128]], 0.0034, 26, 14), body);
  add(surface(24, 30, (u, v) => {
    const a = u * TAU;
    const t = v;
    const half = 0.0062 + 0.0035 * (1 - t) ** 3 + 0.004 * t ** 3;
    return [Math.cos(a) * half * 0.62, -0.003 * Math.sin(t * Math.PI) + Math.sin(a) * half * 1.35, -0.0135 + (Z + 0.013 + 0.0135) * t];
  }), body);
  // Caja de engranajes: un huevo achatado con tapas a los lados.
  add(surface(56, 40, (u, v) => {
    const a = u * TAU;
    const p = (v - 0.5) * Math.PI;
    const c = Math.cos(p) ** 0.8;
    return [Math.cos(a) * 0.0152 * c, -0.003 + 0.0245 * Math.sin(p), Z + Math.sin(a) * 0.0192 * c];
  }), body);
  for (const side of [-1, 1]) {
    const plate = [[0.0148, 0.008], [0.0152, 0.0145], [0.0136, 0.0172], [0.0085, 0.0179], [0.0001, 0.0181]].map(([r, x]) => new THREE.Vector2(r, x));
    add(revolve(plate, 56).rotateZ(-side * Math.PI / 2).translate(0, -0.003, Z), body);
    add(torus(0.0128, 0.0008, 10, 56).rotateY(Math.PI / 2).translate(side * 0.0174, -0.003, Z), trim);
    for (let i = 0; i < 3; i++) { // tornillos
      const a = i * TAU / 3 + 0.5;
      add(cylinder([side * 0.0172, -0.003 + Math.cos(a) * 0.0098, Z + Math.sin(a) * 0.0098], [side * 0.0185, -0.003 + Math.cos(a) * 0.0098, Z + Math.sin(a) * 0.0098], 0.0012, 12), trim);
    }
  }
  lathe([[0.0092, -0.0262], [0.0110, -0.0225], [0.0118, -0.018]], trim, at); // tapa trasera
  add(cylinder([-0.016, 0.004, Z], [-0.032, 0.004, Z], 0.0042, 24), trim); // eje de la manivela
  add(cylinder([-0.0165, 0.004, Z], [-0.0205, 0.004, Z], 0.0066, 32), body);
  // Rotor: gira con la bobina.
  ({ add, lathe } = spin);
  lathe([[0.0125, 0.0165], [0.0190, 0.0185], [0.0216, 0.0235], [0.0220, 0.034], [0.0204, 0.0365]], body, at);
  band((p, o, s) => lathe(p, o, { ...s, ...at }), 0.0223, 0.0262, 0.0022, trim);
  for (const side of [-1, 1]) {
    add(surface(20, 26, (u, v) => { // brazo: pala ancha y curva
      const a = u * TAU;
      const y = 0.022 + 0.029 * v;
      const reach = 0.0208 + 0.0064 * Math.sin(Math.min(1, v * 1.25) * Math.PI / 2);
      const w = 0.0072 * (1 - 0.45 * v) * (1 - 0.6 * Math.max(0, v - 0.85) / 0.15);
      return [side * (reach + Math.cos(a) * 0.0021), y, Z + Math.sin(a) * w];
    }), body);
    add(cylinder([side * 0.0243, 0.0488, Z], [side * 0.0302, 0.0488, Z], 0.0041, 26), trim);
  }
  // Bobina: larga y cónica en las de playa.
  const top = cone ? 0.078 : 0.0585;
  const r0 = cone ? 0.0202 : 0.0184;
  const r1 = cone ? 0.0158 : 0.0170;
  lathe([[0.0175, 0.0345], [0.0211, 0.0362], [0.0211, 0.0392], [0.0170, 0.0405]], metalOf(look.spool), { ...at, smooth: false });
  add(surface(64, 90, (u, v) => { // sedal: vueltas apretadas
    const a = u * TAU;
    const y = 0.0402 + (top - 0.0405) * v;
    const r = r0 + (r1 - r0) * v + 0.00022 * Math.abs(Math.sin(v * 90 * Math.PI / 3 + a));
    return [Math.cos(a) * r, y, Z + Math.sin(a) * r];
  }), { color: look.line, kind: KIND.gloss });
  const lip = r1 + 0.0034;
  lathe([[r1 - 0.001, top - 0.001], [lip, top + 0.0008], [lip + 0.0004, top + 0.0028], [lip - 0.002, top + 0.0052], [0.0118, top + 0.0062]], metalOf(look.spool), { ...at, smooth: false });
  if (look.holes) for (let i = 0; i < 9; i++) { // agujeros de aligeramiento
    const a = (i / 9) * TAU;
    const [x, z] = [Math.cos(a) * 0.0146, Z + Math.sin(a) * 0.0146];
    add(cylinder([x, top + 0.0052, z], [x, top + 0.0062, z], 0.0019, 18), dark);
  }
  // Freno: botón estriado.
  lathe([[0.0118, top + 0.0058], [0.0118, top + 0.0118], [0.0098, top + 0.0142], [0.0001, top + 0.0148]], body, { ...at, smooth: false });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const [x, z] = [Math.cos(a) * 0.0119, Z + Math.sin(a) * 0.0119];
    add(cylinder([x, top + 0.0066, z], [x, top + 0.0112, z], 0.0008, 8), trim);
  }
  band((p, o, s) => lathe(p, o, { ...s, ...at }), 0.0070, top + 0.0144, 0.0014, trim);
  // Asa y rodillo guiahílos.
  add(rope([[-0.0285, 0.0500, Z], [-0.0262, 0.0590, Z + 0.0160], [0, 0.0655, Z + 0.0290], [0.0262, 0.0590, Z + 0.0160], [0.0285, 0.0500, Z]], 0.0010, 60, 12), trim);
  add(cylinder([0.0262, 0.0522, Z + 0.002], [0.0238, 0.0572, Z + 0.0062], 0.0026, 20), trim);
  // Manivela a la izquierda, con el brazo hacia +Y: brazo plano, bisagra y pomo.
  ({ add, lathe } = turn);
  const [arm, knob] = [0.036, -0.027];
  const onArm = (x, d) => [x, d, 0];
  add(rope([onArm(0.0008, -0.007), onArm(-0.0004, 0.006), onArm(-0.003, 0.02), onArm(-0.0025, arm)], 0.0030, 34, 16), trim);
  add(sphere(0.0053, 26, 18).translate(...onArm(0, 0)), trim);
  add(cylinder(onArm(0.0008, arm), onArm(-0.011, arm), 0.0026, 18), trim);
  const profile = [[0.0001, 0.0165], [0.0066, 0.0155], [0.0098, 0.0095], [0.0102, 0], [0.0084, -0.0095], [0.0056, -0.0165], [0.0040, -0.0185]].map(([r, x]) => new THREE.Vector2(r / wide, x / wide)); // el pomo, siempre a la medida de la mano
  const knobGeometry = revolve(new THREE.SplineCurve(profile).getPoints(few(40)), 40).rotateZ(Math.PI / 2).translate(...onArm(knob, arm));
  add(knobGeometry, { color: look.knob, kind: KINDS[look.knobKind] });
  add(cylinder(onArm(knob - 0.0162 / wide, arm), onArm(knob - 0.0172 / wide, arm), 0.0045 / wide, 24), trim);
  const grow = (geometry, z) => geometry.translate(0, 0, z).scale(wide, wide, wide).translate(0, 0, -z);
  const deep = (Z + 0.0135) * wide - 0.0135;
  return {
    body: grow(still.build(), 0.0135),
    rotor: spin.build().translate(0, 0, -Z).scale(wide, wide, wide), rotorAt: [0, 0, deep], axis: 'y',
    crank: turn.build().scale(wide, wide, wide), lean: 0.9,
    crankAt: { x: -0.034 * wide, y: 0.004 * wide, z: deep, arm: arm * wide, knob: knob * wide },
  };
}

/** Carrete de casting de perfil bajo, encima de la caña. */
function castingReel(look) {
  const [still, spin, turn] = [kit(), kit(), kit()];
  let { add, drum } = still;
  const body = { color: look.dark, kind: KIND.gloss };
  const trim = metalOf(look.metal);
  const steel = metalOf('#aeb6b8');
  add(rope([[0, -0.030, 0.0128], [0, 0, 0.0142], [0, 0.030, 0.0128]], 0.0033, 26, 14), steel);
  const Z = 0.0315;
  // Cuerpo: dos tapas laterales aerodinámicas y puente con ventana para la bobina.
  for (const side of [-1, 1]) add(surface(64, 34, (u, v) => {
    const a = u * TAU;
    const p = v * Math.PI / 2;
    const long = 0.0335 + 0.004 * Math.cos(a);              // más largo hacia delante
    const tall = 0.0182 - 0.0045 * Math.max(0, Math.cos(a)); // cae hacia la punta
    const round = Math.cos(p) ** 0.55;
    return [side * (0.0165 + 0.0105 * Math.sin(p)), 0.004 + Math.cos(a) * long * round, Z + Math.sin(a) * tall * round];
  }), body);
  for (const side of [-1, 1]) add(surface(64, 2, (u, v) => {
    const a = u * TAU;
    return [side * (0.0165 - 0.003 * v), 0.004 + Math.cos(a) * (0.0335 + 0.004 * Math.cos(a)), Z + Math.sin(a) * (0.0182 - 0.0045 * Math.max(0, Math.cos(a)))];
  }), trim);
  // Carcasa continua que sigue el perfil de las tapas y deja arriba la ventana de la bobina.
  add(surface(28, 90, (u, v) => {
    const a = Math.PI * (0.66 + 1.62 * v);
    const x = (u - 0.5) * 2;
    const puff = 1.02 + 0.05 * (1 - x ** 4);
    const thumb = 0.0022 * Math.exp(-(((a - Math.PI * 0.8) / 0.35) ** 2)); // apoyo del pulgar
    return [x * 0.0168, 0.004 + Math.cos(a) * (0.0335 + 0.004 * Math.cos(a)) * puff, Z + Math.sin(a) * (0.0182 - 0.0045 * Math.max(0, Math.cos(a))) * puff + thumb];
  }), body);
  add(cylinder([-0.0165, 0.0195, Z + 0.0138], [0.0165, 0.0195, Z + 0.0138], 0.0016, 14), trim);
  // Bobina con sedal trenzado.
  ({ add, drum } = spin);
  drum([[0.0001, -0.0158], [0.0152, -0.0158], [0.0156, -0.0148], [0.0122, -0.0135], [0.0122, 0.0135], [0.0156, 0.0148], [0.0152, 0.0158], [0.0001, 0.0158]], trim, { y: 0.004, z: Z });
  add(surface(56, 110, (u, v) => {
    const a = u * TAU;
    const x = (v - 0.5) * 0.0276;
    const r = 0.0140 + 0.00022 * Math.abs(Math.sin(v * 37 * Math.PI + a));
    return [x, 0.004 + Math.cos(a) * r, Z + Math.sin(a) * r];
  }), { color: look.line, kind: KIND.gloss });
  // Guía del hilo, delante.
  ({ add, drum } = still);
  add(torus(0.0033, 0.0009, 10, 28).rotateX(Math.PI / 2).translate(0, 0.0368, Z - 0.0035), steel);
  // Lado derecho: tensor, estrella del freno y manivela doble.
  const turnAt = [0.004, Z - 0.001];
  drum([[0.0001, 0.0268], [0.0125, 0.0268], [0.0118, 0.0290], [0.0001, 0.0292]], trim, { y: turnAt[0], z: turnAt[1] });
  ({ add, drum } = turn);
  for (let i = 0; i < 5; i++) { // estrella
    const a = (i / 5) * TAU + 0.3;
    add(rope([[0.0305, 0, 0], [0.0318, Math.cos(a) * 0.011, Math.sin(a) * 0.011], [0.0350, Math.cos(a) * 0.0195, Math.sin(a) * 0.0195]], 0.0024, 16, 12), trim);
    add(sphere(0.0030, 16, 12).translate(0.0352, Math.cos(a) * 0.0198, Math.sin(a) * 0.0198), trim);
  }
  add(cylinder([0.026, 0, 0], [0.0440, 0, 0], 0.0036, 24), steel);
  const reach = 0.044;
  const onArm = (x, d) => [x, d, 0];
  add(surface(40, 20, (u, v) => { // brazo plano, algo más ancho en el centro
    const d = (v - 0.5) * 2 * (reach + 0.005);
    const w = (0.0062 - 0.0022 * Math.abs(v - 0.5) * 2) * Math.sqrt(Math.max(0, 1 - (Math.abs(v - 0.5) * 2) ** 14));
    const a = u * TAU;
    const [x, y, z] = onArm(0.0425 + 0.0042 * ((v - 0.5) * 2) ** 2, d);
    return [x + Math.cos(a) * 0.0013, y, z + Math.sin(a) * w];
  }), trim);
  add(cylinder(onArm(0.041, 0), onArm(0.0465, 0), 0.0058, 6), steel);
  for (const side of [-1, 1]) {
    add(cylinder(onArm(0.045, side * reach), onArm(0.052, side * reach), 0.0022, 16), steel);
    const profile = [[0.0001, 0.0105], [0.0072, 0.0100], [0.0100, 0.0050], [0.0088, -0.0010], [0.0100, -0.0065], [0.0062, -0.0110], [0.0035, -0.0115]].map(([r, x]) => new THREE.Vector2(r, x));
    add(revolve(new THREE.SplineCurve(profile).getPoints(few(36)), 36).rotateZ(-Math.PI / 2).translate(...onArm(0.0625, side * reach)), { color: '#c39a68', kind: KIND.cork, grain: 0 });
    add(cylinder(onArm(0.0726, side * reach), onArm(0.0736, side * reach), 0.0042, 20), trim);
  }
  return {
    body: still.build(),
    rotor: spin.build().translate(0, -0.004, -Z), rotorAt: [0, 0.004, Z], axis: 'x',
    crank: turn.build(), lean: 0.75, crankAt: { x: 0, y: turnAt[0], z: turnAt[1], arm: reach, knob: 0.0625 },
  };
}

/** Carrete de curricán, de dos velocidades y freno de palanca. */
function trollingReel(look) {
  const [still, spin, turn] = [kit(), kit(), kit()];
  let { add, drum } = still;
  const gold = metalOf(look.metal);
  const dark = metalOf('#4b5157');
  const R = 0.056;
  const Z = 0.019 + R + 0.004;
  const at = { z: Z };
  // Pie y abrazadera.
  add(rope([[0, -0.052, 0.0192], [0, 0, 0.0212], [0, 0.052, 0.0192]], 0.0052, 26, 14), gold);
  for (const side of [-1, 1]) add(cylinder([side * 0.012, -0.018, 0.021], [side * 0.028, -0.026, 0.034], 0.0042, 16), gold);
  // Platos laterales con canto y cara trabajada.
  for (const side of [-1, 1]) {
    const x = (d) => side * d;
    drum([[R - 0.006, x(0.0345)], [R, x(0.0345)], [R + 0.0012, x(0.0362)], [R + 0.0012, x(0.0432)], [R - 0.0015, x(0.0455)], [R - 0.012, x(0.0462)]], gold, { ...at, sides: 96 });
    drum([[R - 0.012, x(0.0462)], [R - 0.0135, x(0.0448)], [0.026, x(0.0448)], [0.0245, x(0.0475)]], dark, { ...at, sides: 96 });
    drum([[0.0245, x(0.0475)], [0.0225, x(0.0505)], [0.0001, x(0.0508)]], gold, { ...at, sides: 72 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      const [y, z] = [Math.cos(a) * (R - 0.0062), Z + Math.sin(a) * (R - 0.0062)];
      add(cylinder([x(0.0455), y, z], [x(0.0472), y, z], 0.0024, 16), metalOf('#d6dadd'));
    }
  }
  // Travesaños y anclajes del arnés.
  for (const a of [-2.3, -1.57, -0.85, 0.55, 2.6]) add(cylinder([-0.036, Math.cos(a) * (R - 0.003), Z + Math.sin(a) * (R - 0.003)], [0.036, Math.cos(a) * (R - 0.003), Z + Math.sin(a) * (R - 0.003)], 0.0034, 18), gold);
  for (const side of [-1, 1]) add(torus(0.0062, 0.0019, 12, 28).rotateY(Math.PI / 2).translate(side * 0.0395, -0.012, Z + R + 0.006), gold);
  // Bobina ancha, llena de sedal.
  ({ add, drum } = spin);
  drum([[0.012, -0.0325], [R - 0.0075, -0.0325], [R - 0.0068, -0.031], [R - 0.0135, -0.0285]], gold, { ...at, sides: 96 });
  drum([[R - 0.0135, 0.0285], [R - 0.0068, 0.031], [R - 0.0075, 0.0325], [0.012, 0.0325]], gold, { ...at, sides: 96 });
  add(surface(96, 200, (u, v) => {
    const a = u * TAU;
    const x = (v - 0.5) * 0.058;
    const r = R - 0.0115 + 0.0009 * Math.sin(v * Math.PI) + 0.0004 * Math.abs(Math.sin(v * 50 * Math.PI + a));
    return [x, Math.cos(a) * r, Z + Math.sin(a) * r];
  }), { color: look.line, kind: KIND.gloss });
  ({ add, drum } = still);
  // Lado derecho: palanca del freno, cuadrante y manivela con pomo en T.
  drum([[0.0225, 0.0505], [0.0220, 0.0535], [0.0001, 0.0538]], dark, at);
  const lever = 2.2;
  const onLever = (x, d) => [x, Math.cos(lever) * d, Z + Math.sin(lever) * d];
  add(rope([onLever(0.0550, 0), onLever(0.0555, 0.022), onLever(0.0545, 0.040), onLever(0.0575, 0.050)], 0.0034, 26, 14), gold);
  add(sphere(0.0062, 24, 18).translate(...onLever(0.0590, 0.0525)), { color: look.knob, kind: KIND.gloss });
  add(cylinder([0.050, 0, Z], [0.0690, 0, Z], 0.0062, 28), metalOf('#d6dadd'));
  ({ add, drum } = turn);
  const reach = 0.074;
  const onArm = (x, d) => [x, d, 0];
  add(surface(40, 24, (u, v) => {
    const d = -0.014 + (reach + 0.021) * v;
    const w = (0.0098 - 0.0030 * v) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 16));
    const a = u * TAU;
    const [x, y, z] = onArm(0.0672 + 0.006 * v * v, d);
    return [x + Math.cos(a) * 0.0024, y, z + Math.sin(a) * w];
  }), gold);
  add(cylinder(onArm(0.0660, 0), onArm(0.0735, 0), 0.0092, 6), metalOf('#d6dadd'));
  add(cylinder(onArm(0.0720, reach), onArm(0.0880, reach), 0.0044, 20), metalOf('#d6dadd'));
  const [kx, ky, kz] = onArm(0.0960, reach);
  add(surface(36, 30, (u, v) => { // pomo en T: se agarra con toda la mano
    const a = u * TAU;
    const s = (v - 0.5) * 2;
    const r = 0.0112 * Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 5)) * (1 + 0.14 * s * s);
    return [kx + Math.cos(a) * r, ky + Math.sin(a) * r, kz + s * 0.0275];
  }), { color: look.knob, kind: KIND.shirt });
  return {
    body: still.build(),
    rotor: spin.build().translate(0, 0, -Z), rotorAt: [0, 0, Z], axis: 'x',
    crank: turn.build(), lean: -0.75, crankAt: { x: 0, y: 0, z: Z, arm: reach, knob: 0.096 },
  };
}

/** Anilla con aro de cerámica, pies y atado. Se coloca ya a su tamaño. */
function addGuide(add, look, y, thick, size, side, both) {
  const frame = metalOf(look.guide);
  const R = 0.0098 * size;
  const wire = 0.00085 + 0.0006 * size;
  const out = side * (thick + R + 0.005 * size + 0.0012);
  add(torus(R, wire * 1.25, 14, 44).rotateX(Math.PI / 2 + side * 0.18).translate(0, y, out), frame);
  add(torus(R - wire * 1.35, wire * 0.95, 12, 44).rotateX(Math.PI / 2 + side * 0.18).translate(0, y, out), { color: look.ceramic, kind: KIND.gloss });
  const foot = 0.010 + 0.010 * size;
  const ways = both ? [-1, 1] : [-1];
  for (const way of ways) {
    for (const x of [-1, 1]) add(rope([
      [x * R * 0.92, y, out], [x * R * 0.62, y + way * foot * 0.35, side * (thick + (Math.abs(out) - thick) * 0.42)],
      [x * 0.0009, y + way * foot * 0.8, side * (thick + 0.0008)], [0, y + way * foot * 1.55, side * (thick + 0.0002)],
    ], wire * 0.85, 24, 9), frame);
    wrapAt(add, look, y + way * foot * 1.22, thick, foot * 1.15);
  }
}
/** Atado de hilo bajo barniz, con remates de otro color. */
function wrapAt(add, look, y, thick, long) {
  const tube = (from, to, r, color) => add(revolve([[thick, from], [r, from + 0.0012], [r, to - 0.0012], [thick, to]].map(([a, b]) => new THREE.Vector2(a, b)), 28), { color, kind: KIND.gloss });
  tube(y - long / 2, y + long / 2, thick + 0.00095, look.wrap);
  for (const end of [-1, 1]) tube(y + end * (long / 2 - 0.0022) - 0.0014, y + end * (long / 2 - 0.0022) + 0.0014, thick + 0.0012, look.trim);
}
/** Anilla de rodillo de las cañas de altura: horquilla y dos rodillos. */
function addRoller(add, look, y, thick, size, last) {
  const frame = metalOf(look.guide);
  const gold = metalOf(look.metal);
  const [w, h] = [0.0085 * size, 0.017 * size];
  for (const x of [-1, 1]) {
    add(rope([[x * w * 0.5, y - 0.021 * size, thick], [x * w, y - 0.008 * size, thick + h * 0.35], [x * w, y, thick + h]], 0.0021 * size, 24, 12), frame);
    if (!last) add(rope([[x * w * 0.5, y + 0.021 * size, thick], [x * w, y + 0.008 * size, thick + h * 0.35], [x * w, y, thick + h]], 0.0021 * size, 24, 12), frame);
    add(cylinder([x * w * 0.95, y, thick + h * 0.62], [x * w * 1.35, y, thick + h * 0.62], 0.0042 * size, 24), frame);
  }
  const profile = [[0.0050, -0.9], [0.0036, -0.25], [0.0036, 0.25], [0.0050, 0.9]].map(([r, x]) => new THREE.Vector2(r * size, x * w));
  add(revolve(new THREE.SplineCurve(profile).getPoints(few(20)), 32).rotateZ(-Math.PI / 2).translate(0, y, thick + h * 0.62), gold);
  add(cylinder([-w, y, thick + h * 1.06], [w, y, thick + h * 1.06], 0.0021 * size, 18), frame);
  for (const way of last ? [-1] : [-1, 1]) wrapAt(add, look, y + way * 0.025 * size, thick, 0.021 * size);
}

function buildBlank(look, shape) {
  const { add, build, lathe } = kit();
  const { base, length, thick, thin, guides, ring, side } = shape;
  const radiusAt = (t) => {
    const r = thin + (thick - thin) * (1 - t) ** (shape.rollers ? 0.9 : 1.05);
    return shape.joint && t < shape.joint ? r + 0.0011 : r;
  };
  const rings = 160;
  add(surface(look.hex ? 72 : 36, rings, (u, v) => {
    const a = u * TAU;
    let r = radiusAt(v);
    if (look.hex) { // seis caras con los cantos apenas matados
      const s = ((a / (TAU / 6)) % 1) - 0.5;
      r *= 0.965 / Math.max(0.9, Math.cos(s * (TAU / 6)));
    }
    return [Math.cos(a) * r, base + length * v, Math.sin(a) * r];
  }), { decal: strip(0, base, base + length), kind: KIND.gloss, glow: look.glowTip ? (x, y) => 1.1 * Math.max(0, (y - base) / length - 0.8) * 5 : 0 });
  dressing(add, lathe, look, shape);
  if (shape.joint) { // unión de los dos tramos
    const y = base + length * shape.joint;
    const w = radiusAt(shape.joint * 0.98);
    wrapAt(add, look, y - 0.03, w, 0.06);
    band(lathe, w + 0.0014, y - 0.004, 0.006, metalOf(look.trim));
  }
  guides.forEach((t, i) => {
    const y = base + length * t;
    const w = radiusAt(t);
    if (shape.rollers) return addRoller(add, look, y, w, 1.12 - 0.3 * t, i === guides.length - 1);
    return addGuide(add, look, y - (t === 1 ? 0.004 : 0), w, ring * (0.26 + 1.25 * (1 - t) ** 1.35), side, i < 3);
  });
  return build();
}

/** Atado decorativo, justo encima de la empuñadura. */
function dressing(add, lathe, look, { base, thick, joint }) {
  const start = base + 0.004;
  const dress = joint ? 0.16 : 0.12;
  const r = thick + (joint ? 0.0011 : 0) + 0.0009;
  lathe([[r - 0.0008, start], [r + 0.0002, start + 0.004], [r, start + dress * 0.5], [r - 0.0004, start + dress - 0.004], [r - 0.0012, start + dress]], { decal: strip(1, start, start + dress), kind: KIND.gloss });
  band(lathe, r, start + dress - 0.003, 0.004, metalOf(look.trim));
}

const handleOf = (model, look, shape) => (model === 'casting' ? castingHandle(look, shape) : model === 'trolling' ? trollingHandle(look, shape) : spinningHandle(look, shape, model === 'surf'));
const reelOf = (model, look) => (model === 'casting' ? castingReel(look) : model === 'trolling' ? trollingReel(look) : spinningReel(look, model === 'surf' ? 1.32 : 1, model === 'surf'));

/** Caña completa y quieta, para retratos. */
export function createRodModel(model, look, material) {
  const shape = SHAPES[model];
  const group = new THREE.Group();
  const part = (geometry) => {
    const mesh = new THREE.Mesh(geometry, material);
    castsShadow(mesh);
    group.add(mesh);
    return mesh;
  };
  part(buildBlank(look, shape));
  part(handleOf(model, look, shape));
  const reel = reelOf(model, look);
  part(reel.body);
  part(reel.rotor).position.set(...reel.rotorAt);
  const crank = part(reel.crank);
  crank.position.set(reel.crankAt.x, reel.crankAt.y, reel.crankAt.z);
  crank.rotation.x = reel.lean;
  return { group, from: { spinning: -0.31, surf: -0.64, casting: -0.275, trolling: -0.44 }[model], to: shape.base + shape.length };
}

// Cómo se lleva cada tipo en la mano. scale: para que la empuñadura mida lo que el puño · shift: el carrete de encima va por
// delante de la mano · length: de la vara a la vista · bend: cuánto se dobla.
const HELD = {
  spinning: { scale: 1, shift: 0, length: 1.75, bend: 1 },
  surf: { scale: 1, shift: 0, length: 2.15, bend: 0.95 },
  casting: { scale: 1, shift: 0.09, length: 1.55, bend: 0.9 },
  trolling: { scale: 0.77, shift: 0.155, length: 1.25, bend: 0.7 },
};

/** Refleja una pieza a izquierda y derecha: los carretes de encima, con la manivela para la mano izquierda. */
function mirrored(geometry) {
  geometry.scale(-1, 1, 1);
  const { array } = geometry.index;
  for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
  return geometry;
}

/** Anilla unitaria (se escala en rod.js), con el pie en el origen. */
function unitGuide(look, rollers, side) {
  const { add, build } = kit();
  const frame = metalOf(look.guide);
  if (rollers) {
    addRoller(add, { ...look, wrap: look.wrap }, 0, 0.12, 46, false);
    return build();
  }
  add(torus(0.42, 0.065, 12, 36).rotateX(Math.PI / 2).translate(0, 0, side * 0.62), frame);
  add(torus(0.352, 0.05, 10, 36).rotateX(Math.PI / 2).translate(0, 0, side * 0.62), { color: look.ceramic, kind: KIND.gloss });
  for (const x of [-1, 1]) add(rope([[x * 0.05, -0.75, side * 0.02], [x * 0.12, -0.3, side * 0.14], [x * 0.3, 0, side * 0.34]], 0.045, 12, 8), frame);
  return build();
}
function unitWrap(look) {
  const { add, build } = kit();
  const tube = (points, color) => add(revolve(points.map(([r, y]) => new THREE.Vector2(r, y)), 20), { color, kind: KIND.gloss });
  tube([[1, -0.5], [1.16, -0.44], [1.16, 0.44], [1, 0.5]], look.wrap);
  for (const end of [-1, 1]) tube([[1.1, end * 0.36 - 0.05], [1.2, end * 0.36 - 0.04], [1.2, end * 0.36 + 0.04], [1.1, end * 0.36 + 0.05]], look.trim);
  return build();
}

/** Piezas de una caña para usarla en la partida: src/fishing/view/rod.js. detail: finura, de 0 a 1. */
export function heldParts(model, look, detail = 0.55) {
  fine = detail;
  try {
    return partsOf(model, look);
  } finally {
    fine = 1;
  }
}
function partsOf(model, look) {
  const shape = SHAPES[model];
  const { scale, shift, length, bend } = HELD[model];
  const onTop = shape.side > 0;
  const place = (geometry) => {
    geometry.scale(scale, scale, scale);
    return onTop ? mirrored(geometry) : geometry;
  };
  const deco = kit();
  dressing(deco.add, deco.lathe, look, shape);
  const reel = reelOf(model, look);
  const { x, y, z, arm, knob } = reel.crankAt;
  const thick = (shape.thick + (shape.joint ? 0.0011 : 0)) * scale;
  return {
    still: [handleOf(model, look, shape), reel.body, deco.build()].map((g) => place(g).translate(0, shift, 0)),
    rotor: place(reel.rotor), rotorAt: reel.rotorAt.map((v, i) => v * scale + (i === 1 ? shift : 0)), axis: reel.axis,
    crank: place(reel.crank),
    crankAt: { x: x * scale, y: y * scale + shift, z: z * scale, arm: arm * scale, knob: (onTop ? -knob : knob) * scale },
    guide: unitGuide(look, shape.rollers, shape.side), wrap: unitWrap(look),
    base: shape.base * scale + shift, length, bend, side: shape.side, rollers: Boolean(shape.rollers), hex: Boolean(look.hex), glow: Boolean(look.glowTip),
    guides: shape.guides, thick, thin: shape.thin * scale,
  };
}
