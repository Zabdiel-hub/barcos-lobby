// Caña y carrete en primera persona, con las manos. La caña se dobla en la CPU: su
// punta es el origen del sedal, así que malla y simulación comparten la misma curva.
import * as THREE from '../../three.js';
import { createBuilder, rod as cylinder, rope } from '../../visual/geometry.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND } from '../../visual/solidMaterial.js';
import { ROD } from '../settings.js';
import { castsShadow } from '../../visual/living.js';
import { CRANK, ELBOW as ELBOWS, REEL_Z } from './grip.js';
import { createHand, dressHand } from './hands.js';

const RINGS = 48;
const SIDES = 14;
const BASE = 0.13;                                   // donde el blank sale de la empuñadura
const GUIDES = [0.2, 0.38, 0.54, 0.68, 0.8, 0.91, 1]; // fracción del blank

const radiusAt = (t) => 0.0052 * (1 - t) + 0.0011;
const guideDrop = (t) => 0.022 * (1 - t) ** 1.4 + 0.004;

function buildHandle() {
  const { add, build } = createBuilder();
  const cork = { color: C.cork, kind: KIND.cork, grain: 1 };
  const metal = { color: C.reel, kind: KIND.gloss };
  const trim = { color: C.reelTrim, kind: KIND.metal };
  const lathe = (points, x, z, options, sides = 32) => add(
    new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(points.length * 5), sides).translate(x, 0, z), options);
  lathe([[0.0118, -0.298], [0.0152, -0.286], [0.0156, -0.262], [0.0140, -0.2], [0.0124, -0.12], [0.0126, -0.06]], 0, 0, cork); // culata
  lathe([[0.0136, 0.052], [0.0134, 0.075], [0.0118, 0.104], [0.0086, 0.126], [0.0066, 0.132]], 0, 0, cork); // empuñadura delantera
  lathe([[0.0001, -0.3125], [0.0095, -0.312], [0.0138, -0.306], [0.0142, -0.297], [0.0128, -0.294]], 0, 0, { color: C.wrap, kind: KIND.gloss });
  // Portacarretes: tubo oscuro con rosca y dos anillos metálicos.
  lathe([[0.0126, -0.062], [0.0132, -0.05], [0.0128, 0.0], [0.0132, 0.044], [0.0134, 0.054]], 0, 0, metal);
  for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(0.0131, 0.0006, 6, 28).rotateX(Math.PI / 2).translate(0, 0.022 + i * 0.0026, 0), metal);
  for (const [y, h] of [[-0.064, 0.005], [0.046, 0.008], [0.129, 0.003]]) {
    const r = y > 0.1 ? 0.0078 : 0.0146;
    lathe([[r * 0.9, y], [r, y + h * 0.2], [r, y + h * 0.8], [r * 0.9, y + h]], 0, 0, trim);
  }
  lathe([[0.0064, 0.130], [0.0072, 0.136], [0.0066, 0.158], [0.0054, 0.166]], 0, 0, { color: C.wrap, kind: KIND.gloss });
  // Carrete: pie curvo, cuerpo con tapa de engranajes y eje de la manivela.
  add(rope([[0, -0.022, -0.0125], [0, 0, -0.0145], [0, 0.024, -0.0125]], 0.0036, 14, 10), metal);
  add(rope([[0, 0.0, -0.014], [0, -0.003, -0.032], [0, -0.002, REEL_Z + 0.012]], 0.0048, 18, 12), metal);
  add(new THREE.SphereGeometry(1, 32, 22).scale(0.0150, 0.0225, 0.0190).translate(0, -0.001, REEL_Z), metal);
  for (const side of [-1, 1]) {
    add(cylinder([side * 0.009, -0.002, REEL_Z], [side * 0.0165, -0.002, REEL_Z], 0.0145, 32), metal);
    add(new THREE.TorusGeometry(0.0128, 0.0011, 8, 32).rotateY(Math.PI / 2).translate(side * 0.0166, -0.002, REEL_Z), trim);
  }
  add(cylinder([-0.014, CRANK.y, REEL_Z], [CRANK.x, CRANK.y, REEL_Z], 0.0040, 16), trim);
  return build();
}

/** Rotor con brazos, asa y bobina. Gira alrededor del eje Y del carrete. */
function buildRotor() {
  const { add, build } = createBuilder();
  const metal = { color: C.reel, kind: KIND.gloss };
  const trim = { color: C.reelTrim, kind: KIND.metal };
  const lathe = (points, options) => add(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 36), options);
  lathe([[0.010, 0.017], [0.0185, 0.019], [0.0215, 0.024], [0.0218, 0.034], [0.0200, 0.036]], metal);
  lathe([[0.0175, 0.034], [0.0205, 0.036], [0.0205, 0.0385], [0.0165, 0.040]], trim);
  lathe([[0.0165, 0.040], [0.0180, 0.047], [0.0165, 0.056]], { color: C.spool, kind: KIND.rope }); // sedal enrollado
  lathe([[0.0160, 0.0555], [0.0212, 0.0575], [0.0216, 0.0595], [0.0190, 0.0620], [0.0120, 0.0635]], trim);
  lathe([[0.0125, 0.0630], [0.0120, 0.0690], [0.0090, 0.0725], [0.0001, 0.0732]], metal);
  for (const side of [-1, 1]) {
    add(rope([[side * 0.0205, 0.024, 0], [side * 0.0262, 0.033, 0], [side * 0.0268, 0.047, 0]], 0.0031, 12, 10), metal);
    add(new THREE.SphereGeometry(0.0042, 16, 12).translate(side * 0.0268, 0.049, 0), trim);
  }
  add(rope([[-0.0268, 0.050, 0], [-0.0230, 0.058, 0.0150], [0, 0.063, 0.0265], [0.0230, 0.058, 0.0150], [0.0268, 0.050, 0]], 0.0009, 40, 8), trim);
  return build();
}

function buildCrank() { // gira alrededor de X; pomo a distancia `arm`
  const { add, build } = createBuilder();
  const metal = { color: C.reelTrim, kind: KIND.metal };
  add(rope([[0, -0.007, 0], [-0.0015, 0.008, 0], [-0.0035, 0.024, 0], [-0.002, CRANK.arm, 0]], 0.0029, 20, 12), metal);
  add(new THREE.SphereGeometry(0.0052, 20, 14), metal);
  add(cylinder([0, CRANK.arm, 0], [CRANK.knob * 0.5, CRANK.arm, 0], 0.0022, 14), metal);
  add(new THREE.SphereGeometry(1, 26, 18).scale(0.0175, 0.0098, 0.0105).translate(CRANK.knob, CRANK.arm, 0), { color: C.reel, kind: KIND.gloss });
  return build();
}

/** Tubo cuyos anillos se recolocan en cada fotograma. */
function createBlank(material) {
  const count = (RINGS + 1) * SIDES;
  const { add, build } = createBuilder();
  const shell = new THREE.CylinderGeometry(1, 1, 1, SIDES, RINGS, true);
  const flat = new THREE.BufferGeometry();
  const index = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const a = i * SIDES + j;
    const b = i * SIDES + ((j + 1) % SIDES);
    index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
  }
  shell.dispose();
  flat.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  flat.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  flat.setIndex(index);
  add(flat, { color: C.blank, kind: KIND.gloss });
  const geometry = build();
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function buildGuide() { // anilla unitaria con pie, colgando hacia -Z
  const { add, build } = createBuilder();
  add(new THREE.TorusGeometry(0.42, 0.065, 10, 28).rotateX(Math.PI / 2).translate(0, 0, -0.62), { color: C.reelTrim, kind: KIND.metal });
  for (const side of [-1, 1]) add(rope([[side * 0.05, -0.75, -0.02], [side * 0.12, -0.3, -0.14], [side * 0.3, 0, -0.34]], 0.045, 10, 7), { color: C.reelTrim, kind: KIND.metal });
  return build();
}

/** Hilo de atado que sujeta cada anilla: manguito unitario alrededor de la caña. */
function buildWrap() {
  const { add, build } = createBuilder();
  add(new THREE.LatheGeometry([[1, -0.5], [1.16, -0.44], [1.16, 0.44], [1, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 16), { color: C.wrap, kind: KIND.gloss });
  return build();
}

// Codos en reposo, en ejes de cámara (m reales).
const ELBOW = { right: new THREE.Vector3(...ELBOWS.right), left: new THREE.Vector3(...ELBOWS.left) };
const AXES = new THREE.Matrix4().makeRotationX(Math.PI / 2); // del modelo de las manos (caña a -Z) a la caña (+Y)
const AXES_BACK = AXES.clone().invert();

/** hands: las de primera persona, o null: la caña de otro jugador, cuyas manos lleva su personaje. */
export function createRod(material, handMaterial, hands) {
  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  const blank = createBlank(material);
  const guides = new THREE.InstancedMesh(buildGuide(), material, GUIDES.length);
  guides.frustumCulled = false;
  const crank = new THREE.Mesh(buildCrank(), material);
  crank.position.set(CRANK.x, CRANK.y, REEL_Z);
  const rotor = new THREE.Mesh(buildRotor(), material);
  rotor.position.z = REEL_Z;
  const wraps = new THREE.InstancedMesh(buildWrap(), material, GUIDES.length);
  wraps.frustumCulled = false;
  const [right, left] = (hands ?? []).map((hand) => createHand(hand, handMaterial));
  right?.mesh.matrix.copy(right.seat);
  const handle = new THREE.Mesh(buildHandle(), material);
  pivot.add(handle, rotor, crank, blank, guides, wraps);
  if (hands) pivot.add(right.mesh, left.mesh);
  for (const mesh of [handle, rotor, crank]) mesh.traverse(castsShadow);
  const elbow = new THREE.Vector3();
  const unturn = new THREE.Quaternion();
  const wobble = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const toPivot = (out) => out.sub(pivot.position).applyQuaternion(unturn.copy(pivot.quaternion).invert());

  const bend = { x: 0, z: 0, vx: 0, vz: 0 };
  const centers = Array.from({ length: RINGS + 1 }, () => new THREE.Vector3());
  const direction = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const point = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);

  /** Dirección del blank a la altura t: recto en la base, curvo hacia la punta. */
  function directionAt(t, out) {
    const amount = Math.hypot(bend.x, bend.z);
    const angle = amount * t ** 1.7;
    const s = amount > 1e-6 ? Math.sin(angle) / amount : 0;
    return out.set(bend.x * s, Math.cos(angle), bend.z * s);
  }

  const tackle = [handle, rotor, crank, blank, guides, wraps];
  return {
    pivot,
    /** Suelta la caña: solo quedan las manos, en ejes de cámara. on = false: vuelve a tenerla. */
    letGo(on) {
      for (const part of tackle) part.visible = !on;
      if (on) return;
      right.mesh.matrix.copy(right.seat);
      right.mesh.matrixWorldNeedsUpdate = true;
      for (const hand of [right, left]) hand.open(0);
    },
    /** Manos sobre un pez. at: [izquierda, derecha] · f, p: dedos y palma de cada una · open: cuánto se abren. */
    cradle(at, f, p, open) {
      [left, right].forEach((hand, i) => {
        hand.lay(at[i], f[i], p[i]);
        hand.open(open[i], open[i] * 0.8);
        elbow.copy(i ? ELBOW.right : ELBOW.left);
        elbow.y += Math.min(0, at[i].y + 0.2);
        hand.reach(elbow);
      });
    },
    /** Tiñe piel y manga con los colores de quien pesca. */
    dress(looks) {
      for (const { mesh } of [right, left]) dressHand(mesh.geometry, looks);
    },
    exposed: hands ? [handle, right.mesh, left.mesh] : [handle], // donde salpica la lluvia
    /** Puntos del sedal pegados a la caña: bobina, anillas y punta. */
    path: Array.from({ length: GUIDES.length + 1 }, () => new THREE.Vector3()),
    tip: new THREE.Vector3(),

    /**
     * pull: dirección del sedal en la punta, en el mundo · force: 0..1
     * swing: rad que ha girado la caña este fotograma (la punta se queda atrás)
     * effort: 0 quieto .. 1 recogiendo a buen ritmo
     */
    update(dt, pull, force, swing, crankAngle, effort) {
      // El sedal tira de la punta solo en perpendicular a la caña.
      point.copy(pull).applyQuaternion(pivot.getWorldQuaternion(quaternion).invert());
      const target = force * ROD.maxBend;
      bend.x -= swing.yaw * 0.5;
      bend.z -= swing.pitch * 0.5;
      const steps = Math.max(1, Math.ceil(dt / 0.004));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        bend.vx += ((point.x * target - bend.x) * ROD.stiffness - bend.vx * ROD.damping) * h;
        bend.vz += ((point.z * target - bend.z) * ROD.stiffness - bend.vz * ROD.damping) * h;
        bend.x += bend.vx * h;
        bend.z += bend.vz * h;
      }
      const amount = Math.hypot(bend.x, bend.z);
      if (amount > 1.7) { // límite físico de la caña
        bend.x *= 1.7 / amount;
        bend.z *= 1.7 / amount;
      }

      const { position, normal } = blank.geometry.attributes;
      const segment = ROD.length / RINGS;
      centers[0].set(0, BASE, 0);
      for (let i = 0; i <= RINGS; i++) {
        const t = i / RINGS;
        if (i > 0) centers[i].copy(centers[i - 1]).addScaledVector(directionAt(t - 0.5 / RINGS, direction), segment);
        directionAt(t, direction);
        side.set(1, 0, 0).addScaledVector(direction, -direction.x).normalize();
        up.crossVectors(side, direction);
        for (let j = 0; j < SIDES; j++) {
          const a = (j / SIDES) * Math.PI * 2;
          const o = i * SIDES + j;
          const nx = side.x * Math.cos(a) + up.x * Math.sin(a);
          const ny = side.y * Math.cos(a) + up.y * Math.sin(a);
          const nz = side.z * Math.cos(a) + up.z * Math.sin(a);
          const r = radiusAt(t);
          normal.setXYZ(o, nx, ny, nz);
          position.setXYZ(o, centers[i].x + nx * r, centers[i].y + ny * r, centers[i].z + nz * r);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;

      pivot.updateMatrixWorld();
      const spin = crankAngle * 2.3;
      rotor.rotation.y = spin;
      this.path[0].set(Math.cos(spin) * 0.0268, 0.05, REEL_Z - Math.sin(spin) * 0.0268).applyMatrix4(pivot.matrixWorld); // sale del guiahílos
      GUIDES.forEach((t, i) => {
        const c = centers[Math.round(t * RINGS)];
        directionAt(t, direction);
        quaternion.setFromUnitVectors(Y, direction);
        const drop = guideDrop(t);
        guides.setMatrixAt(i, matrix.compose(c, quaternion, size.setScalar(drop * 1.3)));
        const wide = radiusAt(t) * 1.05;
        wraps.setMatrixAt(i, matrix.compose(point.copy(c).addScaledVector(direction, -drop * 0.8), quaternion, size.set(wide, 0.014 + drop * 0.5, wide)));
        this.path[i + 1].set(0, 0, -drop * 0.8).applyQuaternion(quaternion).add(c).applyMatrix4(pivot.matrixWorld);
      });
      guides.instanceMatrix.needsUpdate = wraps.instanceMatrix.needsUpdate = true;
      this.tip.copy(this.path[GUIDES.length]);

      crank.rotation.x = crankAngle;
      if (!hands) return;
      // La mano izquierda se apoya en el pomo: gira con él, y la muñeca acompaña la vuelta con el pomo de pivote.
      const turn = crankAngle + Math.PI / 2; // 0 = pomo arriba
      const s = Math.sin(turn);
      const c = Math.cos(turn);
      wobble.makeRotationFromEuler(euler.set(0.13 * c - 0.03, 0.1 * s, 0.09 * c)).premultiply(AXES).multiply(AXES_BACK);
      left.mesh.matrix.makeTranslation(CRANK.x + CRANK.knob, CRANK.y + Math.cos(crankAngle) * CRANK.arm, REEL_Z + Math.sin(crankAngle) * CRANK.arm)
        .multiply(wobble).multiply(left.seat);
      left.mesh.matrixWorldNeedsUpdate = true;
      const degree = Math.PI / 180;
      for (let i = 1; i < 4; i++) {
        const k = Math.sin(turn - 0.35 * i) * effort * degree;
        left.flex(i, 0, 2.2 * k);
        left.flex(i, 1, 2.6 * k);
        right.flex(i, 1, 0.5 * effort * degree * Math.sin(turn - 0.5));
      }
      left.flex(0, 1, 0.8 * s * effort * degree);
      left.flex(4, 2, c * effort * degree);
      right.flex(4, 2, 0.8 * effort * degree * Math.sin(turn - 0.9));

      // Los codos casi no se mueven: es la muñeca la que se dobla.
      const lifted = pivot.rotation.x + Math.PI / 2 - 0.6;
      elbow.copy(ELBOW.right);
      elbow.x += (pivot.position.x - 0.135) * 0.6;
      elbow.y += (pivot.position.y + 0.2) * 0.75 + Math.max(0, lifted) * 0.1;
      elbow.z += (pivot.position.z + 0.5) * 0.6;
      right.reach(toPivot(point.copy(elbow)));
      elbow.x += ELBOW.left.x - ELBOW.right.x;
      elbow.y += ELBOW.left.y - ELBOW.right.y;
      elbow.z += ELBOW.left.z - ELBOW.right.z;
      left.reach(toPivot(point.copy(elbow)));
    },
  };
}
