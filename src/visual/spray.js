// Salpicaduras: pocas gotas blancas, con balística simple en CPU.
import * as THREE from '../three.js';
import { LENGTH, hullHalf } from './hull.js';

const MAX = 180;
const GRAVITY = 5;

export function createSpray(shared) {
  const position = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const look = new THREE.BufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const velocity = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('aLook', look); // tamaño (m), giro
  const uScale = { value: 1 };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uWaterLight: shared.uWaterLight, uScale },
    vertexShader: /* glsl */ `
      attribute vec2 aLook;
      uniform float uScale;
      varying float vTurn;
      void main() {
        vTurn = aLook.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        gl_PointSize = aLook.x * uScale / gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vTurn;
      uniform vec3 uWaterLight;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * p;
        if (length(p * vec2(1.0, 2.1)) > 0.45 + 0.05 * sin(p.x * 30.0 + vTurn)) discard;
        gl_FragColor = vec4(vec3(0.75, 0.8, 0.8) * uWaterLight, 1.0);
      }`,
  }));
  points.frustumCulled = false;
  let limit = MAX;
  let next = 0;
  let debt = 0;

  function emit(pose, motion) {
    const i = next;
    next = (next + 1) % limit;
    const sin = Math.sin(pose.heading);
    const cos = Math.cos(pose.heading);
    const side = Math.random() < 0.5 - 0.35 * motion.turn ? 1 : -1;
    // En marcha salta en la proa; al frenar o derrapar, por todo el costado.
    const s = Math.random() < motion.foam.around ? 0.2 + Math.random() * 0.7 : 0.72 + Math.random() * 0.24;
    const f = (s - 0.5) * LENGTH;
    const r = side * (hullHalf(s) + 0.02);
    position.setXYZ(i, pose.x - sin * f + cos * r, 0.05, pose.z - cos * f - sin * r);
    const out = side * (0.25 + Math.random() * 0.5);
    const ahead = motion.speed * (0.25 + Math.random() * 0.35);
    velocity[i * 3] = -sin * ahead + cos * out;
    velocity[i * 3 + 1] = 0.35 + Math.random() * 0.75;
    velocity[i * 3 + 2] = -cos * ahead - sin * out;
    look.setXY(i, 0.014 + Math.random() ** 3 * 0.035, Math.random() * 6.3);
    life[i] = 1;
  }

  /** Corona de gotas en un punto del agua. */
  function burst(x, z, strength) {
    const count = Math.round(limit * 0.22 * strength);
    for (let n = 0; n < count; n++) {
      const i = next;
      next = (next + 1) % limit;
      const a = Math.random() * 6.283;
      const out = (0.12 + Math.random() * 0.55) * strength;
      position.setXYZ(i, x + Math.cos(a) * 0.03, 0.03, z + Math.sin(a) * 0.03);
      velocity[i * 3] = Math.cos(a) * out;
      velocity[i * 3 + 1] = (0.5 + Math.random() * 1.1) * (0.5 + 0.6 * strength);
      velocity[i * 3 + 2] = Math.sin(a) * out;
      look.setXY(i, 0.008 + Math.random() ** 3 * 0.024, Math.random() * 6.3);
      life[i] = 1;
    }
  }

  function drip(x, y, z) {
    const i = next;
    next = (next + 1) % limit;
    position.setXYZ(i, x, y, z);
    velocity.fill(0, i * 3, i * 3 + 3);
    look.setXY(i, 0.01 + Math.random() * 0.006, 0);
    life[i] = 1;
  }

  return {
    points,
    burst,
    drip,
    setLimit(count) {
      limit = Math.min(MAX, count);
      geometry.setDrawRange(0, limit);
      next = 0;
    },
    setSize(height, fov) {
      uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
    },
    update(pose, motion, dt) {
      debt = Math.min(6, debt + motion.splash * limit * dt);
      for (; debt >= 1; debt--) emit(pose, motion);
      for (let i = 0; i < MAX; i++) {
        if (life[i] === 0) continue;
        velocity[i * 3 + 1] -= GRAVITY * dt;
        position.array[i * 3] += velocity[i * 3] * dt;
        position.array[i * 3 + 1] += velocity[i * 3 + 1] * dt;
        position.array[i * 3 + 2] += velocity[i * 3 + 2] * dt;
        if (position.array[i * 3 + 1] < -0.05) {
          life[i] = 0;
          position.array[i * 3 + 1] = -100;
        }
      }
      position.needsUpdate = look.needsUpdate = true;
    },
  };
}
