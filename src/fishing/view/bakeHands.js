// Genera las dos manos con manos-pescador.js, ajustadas a la caña del juego, y las empaqueta en
// assets/manos.bin. Tarda unos segundos: no se usa al jugar, solo desde herramientas/manos.html.
import * as THREE from '../../three.js';
import { bakeOcclusion } from '../../visual/bake.js';
import { CRANK, ELBOW, HANDLE, KNOB, REEL_Z, REST } from './grip.js';
import { agarreCana, agarrePerilla, crearMano } from './manos-pescador.js';

const CM = 0.01;
const vector = (a) => new THREE.Vector3(...a);
const place = (o, x, y, z) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
const AXES = new THREE.Matrix4().makeRotationX(Math.PI / 2); // el modelo apunta la caña a -Z; el juego, a +Y

/** Del espacio de la mano (cm) a los ejes de la caña, en metros. */
function toRod(matrix) {
  const m = AXES.clone().multiply(matrix);
  for (const i of [12, 13, 14]) m.elements[i] *= CM;
  return m;
}
/** Dirección al codo desde la muñeca, en el espacio de la mano. seat: mano -> caña. */
function forearm(seat, elbow) {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + REST.lift, REST.yaw, 0, 'YXZ')).invert();
  const at = vector(elbow).sub(vector(REST.position)).applyQuaternion(turn);
  return at.applyMatrix4(seat.clone().invert()).normalize();
}

/** La manga, con menos aros pasado el puño: allí solo hay pliegues suaves. */
function lighten(geometry, columns = 193, cuff = 26) {
  const { array } = geometry.index;
  const rows = geometry.attributes.position.count / columns;
  const kept = Array.from({ length: rows }, (_, b) => b).filter((b) => b < cuff || (b - cuff) % 3 === 2 || b === rows - 1);
  const outward = array[1] === columns; // sentido de los triángulos: cambia en la mano reflejada
  const index = [];
  for (let k = 0; k < kept.length - 1; k++) for (let a = 0; a < columns - 1; a++) {
    const [o, p] = [kept[k] * columns + a, kept[k + 1] * columns + a];
    index.push(...(outward ? [o, p, o + 1, o + 1, p, p + 1] : [p, o, o + 1, p, o + 1, p + 1]));
  }
  const used = new Map([...new Set(index)].sort((a, b) => a - b).map((v, i) => [v, i]));
  const light = new THREE.BufferGeometry();
  for (const [name, { itemSize, array: from }] of Object.entries(geometry.attributes)) {
    const to = new Float32Array(used.size * itemSize);
    for (const [v, i] of used) to.set(from.subarray(v * itemSize, (v + 1) * itemSize), i * itemSize);
    light.setAttribute(name, new THREE.BufferAttribute(to, itemSize));
  }
  return light.setIndex(index.map((v) => used.get(v)));
}

/** Una sola malla por mano: piel, uñas y manga, con dos huesos por vértice. */
function flatten(hand, side) {
  const out = { position: [], normal: [], color: [], kind: [], bones: [], blend: [], index: [] };
  const add = (geometry, kind, offset, bone) => {
    const { position, normal, color, skinIndex, skinWeight } = geometry.attributes;
    const base = out.kind.length;
    for (let i = 0; i < position.count; i++) {
      out.position.push((position.getX(i) + offset[0]) * CM, (position.getY(i) + offset[1]) * CM, (position.getZ(i) + offset[2]) * CM);
      out.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      out.color.push(color.getX(i), color.getY(i), color.getZ(i));
      out.kind.push(kind);
      const [a, b] = skinIndex ? [0, 1].map((k) => [skinIndex.getComponent(i, k), skinWeight.getComponent(i, k)]) : [[bone, 1], [bone, 0]];
      out.bones.push(a[0], b[0]);
      out.blend.push(b[1] / (a[1] + b[1] || 1));
    }
    for (const i of geometry.index.array) out.index.push(i + base);
  };
  add(hand.mesh.geometry, 0, [0, 0, 0]);
  hand.S.forEach((s, i) => add(hand.huesos[4 + i * 3].children[0].geometry, 1, [s[2].a[0] * side, s[2].a[1], s[2].a[2]], 4 + i * 3));
  add(lighten(hand.huesos[0].children.find((o) => o.isMesh).geometry), 2, [0, 0, 0], 0);
  // Cuánto cielo ve cada punto, además de la sombra de pliegues que ya trae el color.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('aSurface', new THREE.Float32BufferAttribute(new Float32Array(out.kind.length * 4).fill(1), 4));
  geometry.setIndex(out.index);
  bakeOcclusion(geometry, { views: 24, strength: 0.5 });
  out.shade = out.kind.map((_, i) => geometry.attributes.aSurface.getX(i));
  const joints = [];
  const axes = [];
  hand.S.forEach((s) => s.forEach((g) => {
    joints.push([g.a[0] * side, g.a[1], g.a[2]].map((v) => v * CM));
    const w = vector(g.d).cross(vector(g.n)).normalize();
    axes.push([w.x, w.y * side, w.z * side]); // eje reflejado: es un pseudovector
  }));
  return { ...out, joints, axes };
}

// La yema, ya con su carne, abulta algo más de lo que supone agarrePerilla: sin esto se hundía 3 mm en el pomo.
const PAD = 0.14;

export function bakeHands({ detail = 0.17, pad = PAD } = {}) {
  const rod = agarreCana({ radio: HANDLE.radius / CM });
  const knob = agarrePerilla({ radio: KNOB.radius / CM + pad, largo: KNOB.length / CM });

  // Derecha: su eje de agarre es la caña y el pie del carrete pasa entre medio y anular.
  const mirror = (p) => new THREE.Vector3(-p[0], p[1], p[2]);
  const back = mirror(rod.eje).negate();
  const up = mirror(rod.arriba);
  const right = toRod(place(mirror(rod.punto), up.clone().cross(back), up, back).invert());
  right.premultiply(new THREE.Matrix4().makeTranslation(0, HANDLE.foot - rod.pie * CM, 0));

  // Izquierda: el pomo es redondo, así que la mano gira a su alrededor hasta dejar recta la muñeca.
  const axis = vector(knob.eje).normalize();
  const down = new THREE.Vector3(0, -1, 0).addScaledVector(axis, axis.y).normalize();
  const held = place(vector(knob.centro), axis, down.clone().cross(axis), down).invert();
  const center = new THREE.Matrix4().makeTranslation(CRANK.x + CRANK.knob, CRANK.y, REEL_Z);
  let left = null;
  let best = 9;
  for (let a = -1.6; a < 1.6; a += 0.02) {
    const seat = toRod(new THREE.Matrix4().makeRotationX(a).multiply(held));
    const bent = forearm(center.clone().multiply(seat), ELBOW.left).angleTo(new THREE.Vector3(0, -1, 0));
    if (bent < best) [best, left] = [bent, seat];
  }

  const arms = [forearm(right, ELBOW.right), forearm(center.clone().multiply(left), ELBOW.left)];
  const build = (lado, pose, arm, side) => flatten(crearMano({ lado, pose, antebrazo: [arm.x * side, arm.y, arm.z], detalle: detail }), side);
  const degrees = (v) => Math.round((v.angleTo(new THREE.Vector3(0, -1, 0)) * 180) / Math.PI);
  return {
    hands: [
      { ...build('derecha', rod.pose, arms[0], -1), seat: right.toArray(), arm: arms[0].toArray() },
      { ...build('izquierda', knob.pose, arms[1], 1), seat: left.toArray(), arm: arms[1].toArray() },
    ],
    report: { wrists: arms.map(degrees), foot: rod.pie, footClearance: rod.holguraPie, rod, knob },
  };
}

/** Cabecera JSON + datos: posiciones en 16 bits, el resto en 8. */
export function packHands(hands) {
  const chunks = [];
  const header = hands.map((h) => {
    const n = h.kind.length;
    const reach = Math.max(...h.position.reduce((m, v) => (Math.abs(v) > m[0] ? [Math.abs(v)] : m), [0]));
    const byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
    chunks.push(
      Int16Array.from(h.position, (v) => Math.round((v / reach) * 32767)),
      Uint16Array.from(h.index),
      Int8Array.from(h.normal, (v) => Math.round(v * 127)),
      Uint8Array.from(h.color, (v) => byte(Math.sqrt(v))), // en raíz: más precisión en lo oscuro
      Uint8Array.from(h.shade, byte), Uint8Array.from(h.kind), Uint8Array.from(h.bones), Uint8Array.from(h.blend, byte),
    );
    return { vertices: n, indices: h.index.length, reach, joints: h.joints, axes: h.axes, seat: h.seat, arm: h.arm };
  });
  const text = new TextEncoder().encode(JSON.stringify(header));
  const pad = (size) => (4 - (size % 4)) % 4;
  const parts = [Uint32Array.of(text.length), text, new Uint8Array(pad(text.length))];
  for (const c of chunks) parts.push(c, new Uint8Array(pad(c.byteLength)));
  return new Blob(parts, { type: 'application/octet-stream' });
}
