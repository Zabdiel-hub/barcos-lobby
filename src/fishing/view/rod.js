// Caña y carrete en primera persona, con las manos. La caña se dobla en la CPU: su
// punta es el origen del sedal, así que malla y simulación comparten la misma curva.
import * as THREE from '../../three.js';
import { createBuilder, rod as cylinder } from '../../visual/geometry.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND } from '../../visual/solidMaterial.js';
import { ROD } from '../settings.js';
import { buildLeftHand, buildRightHand } from './hands.js';

const RINGS = 30;
const SIDES = 8;
const BASE = 0.13;                                   // donde el blank sale de la empuñadura
const GUIDES = [0.2, 0.38, 0.54, 0.68, 0.8, 0.91, 1]; // fracción del blank
const REEL_Z = -0.075;
const CRANK = { x: -0.034, arm: 0.036, knob: -0.022 };

const radiusAt = (t) => 0.0052 * (1 - t) + 0.0011;
const guideDrop = (t) => 0.022 * (1 - t) ** 1.4 + 0.004;

function buildHandle() {
  const { add, build } = createBuilder();
  const cork = { color: C.cork, kind: KIND.cork, grain: 1 };
  const metal = { color: C.reel, kind: KIND.gloss };
  const profile = [[0.012, -0.30], [0.0155, -0.285], [0.0145, -0.2], [0.0125, -0.09], [0.0135, -0.02], [0.0135, 0.05], [0.0115, 0.10], [0.0070, 0.13]];
  add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 18), cork);
  add(cylinder([0, -0.31, 0], [0, -0.297, 0], 0.0135, 16), metal);
  for (const y of [0.055, -0.052]) add(cylinder([0, y, 0], [0, y + 0.007, 0], 0.0150, 18), metal);
  add(cylinder([0, 0.122, 0], [0, 0.145, 0], 0.0082, 14), { color: C.wrap, kind: KIND.gloss });
  // Pie, cuerpo y bobina del carrete.
  add(cylinder([0, 0, -0.012], [0, 0.006, REEL_Z + 0.018], 0.0055, 10), metal);
  add(new THREE.SphereGeometry(1, 18, 12).scale(0.017, 0.026, 0.020).translate(0, 0.002, REEL_Z), metal);
  add(cylinder([0, 0.02, REEL_Z], [0, 0.036, REEL_Z], 0.0235, 22), metal);
  add(cylinder([0, 0.036, REEL_Z], [0, 0.057, REEL_Z], 0.0180, 22), { color: C.spool, kind: KIND.rope });
  add(cylinder([0, 0.057, REEL_Z], [0, 0.062, REEL_Z], 0.0222, 22), { color: C.reelTrim, kind: KIND.gloss });
  add(cylinder([0, 0.062, REEL_Z], [0, 0.071, REEL_Z], 0.0110, 16), metal);
  add(cylinder([-0.012, 0.004, REEL_Z], [CRANK.x, 0.004, REEL_Z], 0.0045, 10), metal);
  return build();
}

function buildCrank() { // gira alrededor de X; pomo a distancia `arm`
  const { add, build } = createBuilder();
  const metal = { color: C.reelTrim, kind: KIND.gloss };
  add(cylinder([0, -0.008, 0], [0, CRANK.arm, 0], 0.0033, 8), metal);
  add(cylinder([0, CRANK.arm, 0], [CRANK.knob * 0.5, CRANK.arm, 0], 0.0026, 8), metal);
  add(new THREE.SphereGeometry(1, 14, 10).scale(0.0100, 0.0075, 0.0075).translate(CRANK.knob, CRANK.arm, 0), { color: C.wrap, kind: KIND.gloss });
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
  add(new THREE.TorusGeometry(0.42, 0.09, 6, 14).rotateX(Math.PI / 2).translate(0, 0, -0.62), { color: C.reelTrim, kind: KIND.gloss });
  add(cylinder([0, -0.5, 0], [0, 0, -0.24], 0.08, 5), { color: C.reelTrim, kind: KIND.gloss });
  return build();
}

export function createRod(material) {
  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  const blank = createBlank(material);
  const guides = new THREE.InstancedMesh(buildGuide(), material, GUIDES.length);
  guides.frustumCulled = false;
  const crank = new THREE.Mesh(buildCrank(), material);
  crank.position.set(CRANK.x, 0.004, REEL_Z);
  const left = new THREE.Mesh(buildLeftHand(), material);
  pivot.add(new THREE.Mesh(buildHandle(), material), new THREE.Mesh(buildRightHand(), material), crank, left, blank, guides);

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

  return {
    pivot,
    /** Puntos del sedal pegados a la caña: bobina, anillas y punta. */
    path: Array.from({ length: GUIDES.length + 1 }, () => new THREE.Vector3()),
    tip: new THREE.Vector3(),

    /**
     * pull: dirección del sedal en la punta, en el mundo · force: 0..1
     * swing: rad que ha girado la caña este fotograma (la punta se queda atrás)
     */
    update(dt, pull, force, swing, crankAngle) {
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
      this.path[0].set(0, 0.05, REEL_Z + 0.019).applyMatrix4(pivot.matrixWorld);
      GUIDES.forEach((t, i) => {
        const c = centers[Math.round(t * RINGS)];
        directionAt(t, direction);
        quaternion.setFromUnitVectors(Y, direction);
        const drop = guideDrop(t);
        guides.setMatrixAt(i, matrix.compose(c, quaternion, size.setScalar(drop * 1.3)));
        this.path[i + 1].set(0, 0, -drop * 0.8).applyQuaternion(quaternion).add(c).applyMatrix4(pivot.matrixWorld);
      });
      guides.instanceMatrix.needsUpdate = true;
      this.tip.copy(this.path[GUIDES.length]);

      crank.rotation.x = crankAngle;
      left.position.set(CRANK.x + CRANK.knob, 0.004 + Math.cos(crankAngle) * CRANK.arm, REEL_Z + Math.sin(crankAngle) * CRANK.arm);
    },
  };
}
