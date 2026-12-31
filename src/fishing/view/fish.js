// Peces y señuelo. Cada especie se construye al necesitarla: cuerpo, aletas y piel pintada.
// La malla mide 1 de talla y mira a +Z; nada doblando el cuerpo en el shader.
import * as THREE from '../../three.js';
import { bakeOcclusion } from '../../visual/bake.js';
import { createBuilder, surface } from '../../visual/geometry.js';
import { addOutline, castsShadow } from '../../visual/living.js';
import { createRig, limbAt, spineAt } from '../../visual/rig.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND, createSolidMaterial } from '../../visual/solidMaterial.js';
import { ROD } from '../settings.js';
import { curve } from './curve.js';
import { LOOKS } from './fishLooks.js';

const RINGS = 64;
const AROUND = 40;
const zAt = (s) => 0.5 - s;
const lerp = (a, b, t) => a + (b - a) * t;

// Celdas del atlas: [x, y, ancho, alto] en fracciones.
const CELL = { body: [0, 0, 1, 0.5], dorsal: [0, 0.5, 0.5, 0.25], anal: [0.5, 0.5, 0.5, 0.25], tail: [0, 0.75, 0.5, 0.25], side: [0.5, 0.75, 0.5, 0.25] };
const inCell = (cell, u, v) => {
  const [x, y, w, h] = CELL[cell];
  return [x + w * (0.012 + 0.976 * Math.min(1, Math.max(0, u))), y + h * (0.02 + 0.96 * Math.min(1, Math.max(0, v)))];
};

function buildFish(look) {
  const { add, build } = createBuilder();
  const top = curve(look.top);
  const bottom = curve(look.bottom);
  const end = look.top[look.top.length - 1][0];
  const w = look.width;
  const half = curve(look.widths ?? [[0, w * 0.22], [0.06, w * 0.55], [0.17, w * 0.92], [0.33, w], [0.58, w * 0.74], [0.8, w * 0.27], [end, w * 0.16]]);
  const skin = (cell, map = (u, v) => [u, v]) => ({ color: 0xffffff, kind: KIND.fish, bone: spineAt, decal: (u, v) => inCell(cell, ...map(u, v)) });

  // Cuerpo: el primer anillo se cierra en un punto para que el hocico no quede abierto.
  const body = surface(RINGS, AROUND, (u, v) => {
    const s = u === 0 ? 0 : end * (0.004 + 0.996 * u ** 1.25);
    const a = v * Math.PI * 2;
    const c = Math.cos(a);
    const t = top(s);
    const b = bottom(s);
    const middle = (t - b) / 2;
    if (u === 0) return [0, middle, zAt(0) + 0.002];
    const tall = (t + b) / 2;
    return [Math.sin(a) * half(s) * (0.9 + 0.1 * Math.abs(c)), middle + c * tall, zAt(s)];
  });
  const { normal } = body.attributes;
  for (let j of [0, AROUND]) for (let i = 0; i <= RINGS; i++) { // sin costura en el lomo
    const k = j * (RINGS + 1) + i;
    const m = Math.hypot(normal.getY(k), normal.getZ(k)) || 1;
    normal.setXYZ(k, 0, normal.getY(k) / m, normal.getZ(k) / m);
  }
  add(body, skin('body', (u, v) => [end * u ** 1.25, v < 0.5 ? v * 2 : 2 - v * 2]));

  for (const fin of look.fins) {
    const up = fin.on === 'top' ? 1 : -1;
    const base = fin.on === 'top' ? top : bottom;
    const shape = curve(fin.shape);
    add(surface(fin.sail ? 44 : 30, 6, (u, v) => {
      const s = lerp(fin.from, fin.to, u);
      // Entre espina y espina la membrana cede: borde festoneado.
      const notch = fin.spikes ? 1 - 0.16 * Math.abs(Math.sin(u * Math.PI * fin.spikes)) ** 0.7 : 1;
      const h = shape(u) * notch * v;
      const ripple = 0.0035 * Math.sin(u * 21) * v; // no son planas
      return [ripple, up * (base(s) * 0.93 + h), zAt(s) - h * fin.lean];
    }), { ...skin(fin.on === 'top' ? 'dorsal' : 'anal'), glow: 0.7 });
  }
  if (look.comb) { // espinas largas del pez gallo
    const { from, to, heights } = look.comb;
    heights.forEach((h, i) => {
      const s = lerp(from, to, i / (heights.length - 1));
      add(surface(2, 14, (u, v) => {
        const wide = 0.016 * (1 - v) ** 0.8 + 0.0015;
        return [0.004 * Math.sin(v * 5 + i), top(s) * 0.93 + h * v, zAt(s) + (0.5 - u) * wide - h * (0.18 * v + 0.75 * v ** 2.6)];
      }), { ...skin('dorsal', (u, v) => [i / heights.length + 0.05, v]), glow: 0.5 });
    });
  }
  if (look.finlets) {
    const [from, to, count] = look.finlets;
    for (let i = 0; i < count; i++) for (const up of [1, -1]) {
      const s = lerp(from, to, i / (count - 1)) + (up < 0 ? 0.03 : 0);
      if (s > end - 0.01) continue;
      const y = (up > 0 ? top(s) : bottom(s)) * 0.9;
      add(surface(3, 2, (u, v) => [0, up * (y + 0.021 * v * (1 - 0.5 * u)), zAt(s) - 0.018 * u - 0.012 * v]), { ...skin('anal', () => [0.6, 0.85]), glow: 0.4 });
    }
  }

  const { span, sweep, notch } = look.tail;
  add(surface(8, 28, (u, v) => { // cola: lóbulos barridos con horquilla
    const y = (v - 0.5) * 2;
    const a = Math.abs(y);
    const lead = sweep * a ** 1.25;
    const trail = notch + (sweep - notch) * a ** 1.5 + 0.02 * (1 - a);
    return [0.006 * Math.sin(y * 9) * u, y * span, zAt(end - 0.022) - lerp(lead, Math.max(lead + 0.002, trail), u)];
  }), { ...skin('tail'), glow: 0.5, bone: limbAt(2, zAt(end - 0.022), (x, y, z, u) => 0.3 + 0.7 * u) });

  for (const side of [-1, 1]) {
    const p = look.pectoral;
    add(surface(14, 6, (u, v) => { // pectorales, algo separadas del cuerpo
      const chord = p.width * (1 - u) ** (p.sickle ? 0.9 : 0.5) * (0.5 + 0.9 * Math.min(1, u * 4 + 0.3)) + 0.002;
      return [side * (half(p.at) * 0.93 + u * p.length * 0.3), p.y - u * p.length * 0.22 - (p.sickle ?? 0) * 0.05 * u * u * p.length + (v - 0.5) * chord, zAt(p.at) - u * p.length * 0.92];
    }), { ...skin('side'), glow: 0.6, bone: limbAt(side < 0 ? 0 : 1, zAt(p.at), (x, y, z, u) => 0.15 + 0.85 * u) });
    const q = look.pelvic;
    add(surface(8, 3, (u, v) => [
      side * (half(q.at) * 0.3 + u * q.length * 0.12),
      -bottom(q.at) * 0.96 - u * q.length * (q.thin ? 0.3 : 0.42),
      zAt(q.at) - u * q.length * 0.85 + (v - 0.5) * (q.thin ? 0.006 : q.length * 0.38) * (1 - u * 0.8),
    ]), { ...skin('side'), glow: 0.5 });

    // Ojo: globo con iris, pupila y brillo húmedo.
    const [s, y, r] = look.eye;
    const middle = (top(s) - bottom(s)) / 2;
    const tall = (top(s) + bottom(s)) / 2;
    const x = half(s) * Math.sqrt(Math.max(0.05, 1 - ((y - middle) / tall) ** 2));
    const eye = (radius, out, flat, color) => add(new THREE.SphereGeometry(radius, 20, 14).scale(flat, 1, 1).translate(side * (x * 0.93 + out), y, zAt(s)), { color, kind: KIND.gloss, bone: spineAt });
    eye(r * 1.12, -0.001, 0.3, 0x1a1a18);
    eye(r, 0.0006, 0.36, look.iris);
    eye(r * 0.58, r * 0.3, 0.3, 0x050505);
  }
  const root = half(look.pectoral.at) * 0.93;
  const long = look.pectoral.length;
  return {
    geometry: bakeOcclusion(build(), { views: 16, strength: 0.6 }),
    // Dónde nacen y se doblan las pectorales y la cola.
    limbs: [...[-1, 1].map((side) => ({ at: [side * root, look.pectoral.y, zAt(look.pectoral.at)], joint: [side * (root + long * 0.15), look.pectoral.y - long * 0.11, zAt(look.pectoral.at) - long * 0.46] })),
      { at: [0, 0, zAt(end - 0.022)], joint: [0, 0, zAt(end - 0.022) - look.tail.notch] }],
  };
}

function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const SIZE = 1024;
function paintSkin(look, canvas) {
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.setTransform(1, 0, 0, 1, 0, 0);
  const H = SIZE / 2;
  const [, , , bodyHeight] = CELL.body;
  const X = (s) => (0.012 + 0.976 * s) * SIZE;
  const Y = (t) => (0.02 + 0.96 * t) * bodyHeight * SIZE;
  const p = { c, X, Y, rnd: random(977) };

  c.save();
  c.beginPath();
  c.rect(0, 0, SIZE, H);
  c.clip();
  const shade = c.createLinearGradient(0, 0, 0, H);
  for (const [t, color] of look.colors) shade.addColorStop(t, color);
  c.fillStyle = shade;
  c.fillRect(0, 0, SIZE, H);
  // Manchas suaves: ningún costado es de un solo tono.
  for (let i = 0; i < 260; i++) {
    const x = p.rnd() * SIZE;
    const y = p.rnd() * H;
    const r = 14 + p.rnd() * 46;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const tone = p.rnd() < 0.5 ? '0,0,0' : '255,250,235';
    g.addColorStop(0, `rgba(${tone},.075)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  look.paint?.(p);

  // Rasgos comunes: boca, orificio nasal, opérculo y línea lateral.
  const tAt = (s, y) => { // altura -> coordenada del atlas
    const top = curve(look.top)(s);
    const bottom = curve(look.bottom)(s);
    const m = (top - bottom) / 2;
    return Math.acos(Math.max(-1, Math.min(1, (y - m) / ((top + bottom) / 2)))) / Math.PI;
  };
  const [eyeS, eyeY, eyeR] = look.eye;
  const [mouthS, mouthDrop] = look.mouth;
  const lip = look.lip ?? 0.002;
  const line = [];
  for (let i = 0; i <= 6; i++) {
    const s = lerp(lip, mouthS, i / 6);
    line.push([s, tAt(s, -mouthDrop * (0.35 + 0.65 * (i / 6)) + (look.lip ? 0.004 : 0.006))]);
  }
  const darker = (points, width, alpha, blur) => stroke(p, points, width, `rgba(18,14,12,${alpha})`, blur);
  darker(line, 0.0045, 0.85, 0);
  const gill = eyeS + (look.lip ? 0.055 : 0.105);
  const arc = (s0, reach, from, to) => Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return [s0 + reach * Math.sin(Math.PI * t ** 0.85) - reach * 0.8 * t, from + (to - from) * t];
  });
  const edge = arc(gill - 0.012, 0.03, 0.24, 0.86);

  darker(edge, 0.016, 0.16, 1);
  darker(edge, 0.0028, 0.42, 0);
  stroke(p, edge.map(([s, t]) => [s - 0.006, t]), 0.0035, 'rgba(255,248,230,.3)', 0);
  darker(arc(gill - 0.048, 0.024, 0.36, 0.78), 0.0035, 0.2, 0);
  c.fillStyle = 'rgba(15,12,10,.7)';
  c.beginPath();
  c.ellipse(X(eyeS - eyeR * 1.9), Y(tAt(eyeS - eyeR * 1.9, eyeY + eyeR * 0.5)), 3.4, 5, 0, 0, 7);
  c.fill();
  if (!look.lip) {
    const lateral = [];
    for (let i = 0; i <= 8; i++) lateral.push([lerp(gill + 0.02, 0.87, i / 8), 0.36 + 0.13 * Math.min(1, i / 5)]);
    darker(lateral, 0.0025, 0.35, 0);
  }
  c.restore();

  // Aletas: degradado de la base al borde y radios finos.
  for (const [name, [base, tip]] of Object.entries(look.fin)) {
    const [cx, cy, cw, ch] = CELL[name].map((v) => v * SIZE);
    c.save();
    c.beginPath();
    c.rect(cx, cy, cw, ch);
    c.clip();
    const along = name === 'tail' || name === 'side'; // radios a lo ancho de la celda
    const g = along ? c.createLinearGradient(cx, 0, cx + cw, 0) : c.createLinearGradient(0, cy, 0, cy + ch);
    g.addColorStop(0, base);
    g.addColorStop(1, tip);
    c.fillStyle = g;
    c.fillRect(cx, cy, cw, ch);
    const rays = along ? 52 : 84;
    for (let i = 0; i < rays; i++) {
      const k = (i + 0.5) / rays;
      c.strokeStyle = i % 2 ? 'rgba(0,0,0,.15)' : 'rgba(255,245,220,.1)';
      c.lineWidth = along ? 2 : 2.6;
      c.beginPath();
      if (along) {
        c.moveTo(cx, cy + ch * (0.5 + (k - 0.5) * 0.8));
        c.lineTo(cx + cw, cy + ch * k);
      } else {
        c.moveTo(cx + cw * k, cy);
        c.lineTo(cx + cw * k, cy + ch);
      }
      c.stroke();
    }
    if (name === 'dorsal' && look.fins.some((f) => f.sail)) {
      c.fillStyle = 'rgba(6,8,24,.75)';
      for (let i = 0; i < 90; i++) {
        c.beginPath();
        c.arc(cx + cw * p.rnd(), cy + ch * (0.12 + 0.8 * p.rnd()), 2.5 + 3 * p.rnd(), 0, 7);
        c.fill();
      }
    }
    c.restore();
  }
}
function stroke(p, points, width, color, blur) {
  const { c, X, Y } = p;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = color;
  for (let i = blur ? 3 : 1; i > 0; i--) {
    c.lineWidth = width * SIZE * (blur ? i / 3 : 1);
    c.beginPath();
    points.forEach(([s, t], k) => (k ? c.lineTo(X(s), Y(t)) : c.moveTo(X(s), Y(t))));
    c.stroke();
  }
}

function buildLure() {
  const { add, build } = createBuilder();
  const body = new THREE.SphereGeometry(1, 28, 20);
  add(body, { color: C.lure, kind: KIND.gloss });
  const g = build();
  // Mitad roja y mitad crema, con vientre afinado.
  const color = new THREE.Color(C.hullCream);
  for (let i = 0; i < g.attributes.position.count; i++) {
    if (g.attributes.position.getZ(i) < 0.1) g.attributes.color.setXYZ(i, color.r, color.g, color.b);
  }
  return g.scale(0.0125, 0.0145, 0.036);
}

/** Malla reutilizable de pez: setSpecies cambia forma, piel y movimiento. */
export function createFishMesh(shared, absorption) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  const uniforms = {
    uAbsorption: absorption,
    uSkin: { value: texture },
    uFish: { value: new THREE.Vector2(0.5, 80) },       // plata, escamas por talla
    uGasp: { value: new THREE.Vector4(0.1, 0.03, 0, 0) }, // comisura y altura de la boca, boca y agallas abiertas
  };
  const swim = new THREE.Vector4(0, 0.03, 7, 0); // fase, amplitud, ondas por talla, giro
  let look = null;
  const blank = { at: [0, 0, 0] };
  const rig = createRig({
    swim, limbs: [{ ...blank }, { ...blank }, { ...blank }],
    // Cuánto se mueve cada parte: los atunes solo la cola; las barracudas, medio cuerpo.
    wave(z) {
      const start = lerp(0.12, 0.62, look?.stiff ?? 0.5);
      return 0.06 + Math.max(0, (0.5 - z - start) / (1 - start)) ** 1.5;
    },
    bend: (z) => Math.max(0.25 - z, 0) ** 2,
    pose(turn) {
      const row = Math.sin(swim.x * 0.37);
      [-1, 1].forEach((side, k) => { // reman y se pliegan al acelerar
        turn[k][0].set(0.12 * row, side * (0.25 - 5 * swim.y), side * 0.5 * row);
        turn[k][1].set(0, 0, side * 0.35 * Math.sin(swim.x * 0.37 - 0.8));
      });
      const lag = Math.cos(swim.x - 0.4 * swim.z) * Math.min(0.5, swim.y * 7);
      turn[2][0].set(0, lag * 0.4, 0);
      turn[2][1].set(0, lag, 0); // el borde de la cola llega tarde
    },
  });
  const mesh = rig.skin(buildFish(LOOKS.snapper).geometry, createSolidMaterial(shared, { defines: { DRY: '', FISH: '', RIGGED: '', LIVE: '0.8', SHADED: '' }, uniforms }));
  castsShadow(mesh);
  const line = addOutline(mesh, 0.003);
  return {
    mesh,
    swim,
    gasp: uniforms.uGasp.value,
    texture,
    get look() { return look; },
    setShape(id) {
      look = LOOKS[id];
      mesh.geometry.dispose();
      const { geometry, limbs } = buildFish(look);
      mesh.geometry = geometry;
      if (line) line.geometry = geometry;
      limbs.forEach((limb, k) => Object.assign(rig.limbs[k], limb));
      uniforms.uFish.value.set(look.sheen, look.scales);
      uniforms.uGasp.value.set(look.mouth[0], look.mouth[1], 0, 0);
      swim.z = lerp(9.5, 4.5, look.stiff);
    },
    paint() {
      paintSkin(look, canvas);
      texture.needsUpdate = true;
    },
  };
}

/** size.value: unidades del mundo por metro de pez. */
export function createCatch(shared, absorption, size = { value: ROD.scale }) {
  const { mesh: fish, swim, setShape, paint, gasp, texture } = createFishMesh(shared, absorption);
  const lure = new THREE.Mesh(buildLure(), createSolidMaterial(shared, { defines: { DRY: '' }, uniforms: { uAbsorption: absorption } }));
  fish.rotation.order = 'YXZ';
  for (const mesh of [fish, lure]) {
    mesh.layers.enable(1); // también se ve bajo el agua y reflejado
    mesh.visible = false;
  }
  let phase = 0;
  let current = null;
  let painted = null;
  let length = 0.4;
  let mouth = 0;
  let effort = 0;
  let heading = 0;
  let arc = 0;
  const tilt = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  setShape('snapper');
  return {
    fish,
    lure,
    /** Prepara la próxima captura. Forma y piel van en fotogramas distintos para no dar tirones. */
    prepare(next) {
      if (next === current) {
        if (painted !== current) {
          paint();
          painted = current;
        }
        return;
      }
      current = next;
      setShape(next.species.id);
      length = next.length * size.value;
      fish.scale.setScalar(length);
      mouth = 0.5 - (LOOKS[next.species.id].lip ?? 0.01);
    },
    dispose() {
      for (const mesh of [fish, lure]) {
        mesh.traverse((o) => o.material?.dispose());
        mesh.geometry.dispose();
      }
      texture.dispose();
    },
    /** En brazos: bend arquea el cuerpo; mouth y gill, 0..1, abren boca y agallas. */
    breathe(bend, mouth, gill) {
      swim.w = bend;
      gasp.z = mouth;
      gasp.w = gill;
    },
    /** speed: rapidez de nado, que marca el ritmo de la cola · fight: 0..1, coletazos · calm: 0..1, casi quieto. */
    swim(speed, dt, fight = 0, calm = 0) {
      const target = Math.min(1, speed / 3.2);
      effort += (target - effort) * (1 - Math.exp(-6 * dt));
      // Los grandes baten la cola más despacio.
      const tempo = Math.min(1.5, 0.62 / Math.sqrt(length));
      phase += (4 + 26 * effort + 16 * fight) * tempo * dt;
      swim.x = phase;
      swim.y = (0.022 + 0.05 * effort) * (1 - 0.75 * calm) + 0.075 * fight;
    },
    /**
     * Pez con la boca en p. hanging: 0 = nadando, 1 = colgado del sedal.
     * pitch: subida o bajada al saltar · roll: tumbado de costado.
     * bend: arqueo del cuerpo · sway: balanceo bajo la boca, rad en x y z del mundo.
     */
    place(p, next, hanging, { pitch = 0, roll = 0, bend = 0, sway = null, dt = 0 } = {}) {
      // El cuerpo se arquea hacia el lado al que gira.
      if (dt > 0) {
        const turn = Math.atan2(Math.sin(next - heading), Math.cos(next - heading)) / dt;
        const target = Math.max(-0.55, Math.min(0.55, turn * 0.07)) * (1 - hanging);
        arc += (target - arc) * (1 - Math.exp(-9 * dt));
      }
      heading = next;
      swim.w = arc + bend;
      fish.rotation.set(-hanging * Math.PI / 2 - pitch, next, roll);
      if (sway) { // la cola se va hacia (sway.x, sway.z)
        const angle = Math.hypot(sway.x, sway.z) * hanging;
        if (angle > 1e-4) fish.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(-sway.z, 0, sway.x).normalize(), angle));
      }
      fish.position.set(0, 0, -mouth * length).applyQuaternion(fish.quaternion).add(p);
    },
  };
}
