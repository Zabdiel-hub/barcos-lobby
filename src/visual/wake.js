// Estela: ecuación de onda 2D en la GPU sobre un mapa cenital del lobby.
// El casco desplaza agua al moverse, así que el arco de proa y las curvas al
// girar o frenar salen solos. Es puramente visual: nunca devuelve nada a la física.
// Canales: R = altura, G = altura anterior, B = espuma.
import * as THREE from '../three.js';
import { HULL_GLSL, LENGTH } from './hull.js';
import { compilePass, createPass, createTarget, runPass } from './pass.js';
import { WATER } from './settings.js';

export const WAKE_SIZE = 25; // m cubiertos por el mapa
const STEP = 1 / 60;
const WAVE_SPEED = 1.5; // m/s

const shader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uPrevious;
uniform vec4 uFrom;  // pose anterior del casco
uniform vec4 uTo;    // pose nueva
uniform vec4 uFoam;  // proa, popa, contorno (freno), babor/estribor al girar
uniform vec4 uDrop;  // pez o impacto: x, z, empuje (m), espuma
uniform float uTexel;
uniform float uCourant;
uniform vec2 uCenter; // la ventana sigue al barco
uniform vec2 uShift;  // uv que se ha movido desde el paso anterior
${HULL_GLSL}

float footprint(vec2 p, vec4 pose) { return ramp(0.1, -0.16, hullDistance(toBoat(p, pose))); }

void main() {
  vec2 from = vUv + uShift;
  vec4 c = texture(uPrevious, from);
  vec4 l = texture(uPrevious, from - vec2(uTexel, 0.0));
  vec4 r = texture(uPrevious, from + vec2(uTexel, 0.0));
  vec4 d = texture(uPrevious, from - vec2(0.0, uTexel));
  vec4 u = texture(uPrevious, from + vec2(0.0, uTexel));
  float around = l.r + r.r + d.r + u.r;

  float h = c.r + (c.r - c.g) * 0.985 + uCourant * (around - 4.0 * c.r);
  h = mix(h, around * 0.25, 0.012) * 0.997;
  vec2 p = (vUv - 0.5) * ${WAKE_SIZE.toFixed(1)} + uCenter;
  h += (footprint(p, uTo) - footprint(p, uFrom)) * ${WATER.wakeHeight.toFixed(4)};

  // Los bordes del mapa absorben la onda en vez de reflejarla.
  vec2 edge = min(vUv, 1.0 - vUv);
  h *= ramp(0.0, 0.05, min(edge.x, edge.y)) * 0.04 + 0.96;

  vec2 b = toBoat(p, uTo);
  float dist = hullDistance(b);
  float skin = ramp(0.13, 0.0, abs(dist - 0.02));
  float along = b.y / ${LENGTH.toFixed(3)};
  float inject = skin * (uFoam.x * ramp(0.1, 0.45, along) + uFoam.z
    + max(0.0, sign(b.x) * uFoam.w) * ramp(0.1, -0.3, along))
    + uFoam.y * ramp(0.24, 0.05, length(b - vec2(0.0, -0.98)));
  float foam = mix(c.b, (l.b + r.b + d.b + u.b) * 0.25, 0.12) * 0.986 - 0.0012;
  foam = clamp(max(foam, inject), 0.0, 1.0);

  if (uDrop.z != 0.0 || uDrop.w > 0.0) {
    float r = length(p - uDrop.xy);
    float x2 = r * r / 0.035;
    h += uDrop.z * (1.0 - x2) * exp(-x2);
    foam = max(foam, uDrop.w * ramp(0.36, 0.1, r));
  }

  gl_FragColor = vec4(clamp(h, -0.2, 0.2), c.r, foam, 1.0);
}`;

export function createWake(renderer) {
  let read = createTarget({ hdr: true });
  let write = createTarget({ hdr: true });
  const uniforms = {
    uPrevious: { value: null },
    uFrom: { value: new THREE.Vector4(0, 0, 0, 1) },
    uTo: { value: new THREE.Vector4(0, 0, 0, 1) },
    uFoam: { value: new THREE.Vector4() },
    uDrop: { value: new THREE.Vector4() },
    uTexel: { value: 1 },
    uCourant: { value: 0 },
    uCenter: { value: new THREE.Vector2() },
    uShift: { value: new THREE.Vector2() },
  };
  const material = createPass(shader, uniforms);
  const last = { x: 0, z: 0, heading: 0 };
  let pending = 0;
  const texture = { value: read.texture };
  const texel = { value: 1 };

  const setPose = (v, x, z, heading) => v.set(x, z, Math.sin(heading), Math.cos(heading));
  const lerp = (a, b, t) => a + (b - a) * t;

  function clear() {
    for (const target of [read, write]) {
      renderer.setRenderTarget(target);
      renderer.clear();
    }
  }

  /** Mueve la ventana en téxeles enteros: así la estela no se emborrona al desplazarla. */
  function follow(x, z) {
    const size = WAKE_SIZE * texel.value;
    const { uCenter, uShift } = uniforms;
    const cx = Math.round(x / size) * size;
    const cz = Math.round(z / size) * size;
    uShift.value.set((cx - uCenter.value.x) / WAKE_SIZE, (cz - uCenter.value.y) / WAKE_SIZE);
    uCenter.value.set(cx, cz);
  }

  return {
    center: uniforms.uCenter,
    texture,
    texel,
    compile: () => compilePass(renderer, material, write),

    /** Empuja el agua en un punto durante la próxima actualización. */
    drop(x, z, push, foam) {
      // Entre dos avisos del mismo fotograma manda el más fuerte.
      if (Math.abs(push) >= Math.abs(uniforms.uDrop.value.z)) uniforms.uDrop.value.set(x, z, push, foam);
    },

    setResolution(size) {
      read.setSize(size, size);
      write.setSize(size, size);
      texel.value = uniforms.uTexel.value = 1 / size;
      uniforms.uCourant.value = Math.min(0.45, ((WAVE_SPEED * STEP * size) / WAKE_SIZE) ** 2);
      clear();
    },

    /** foam: { bow, stern, around, turn } en 0..1 (turn con signo). */
    update(pose, foam, dt) {
      if (Math.hypot(pose.x - last.x, pose.z - last.z) > 1) { // reinicio: teletransporte
        Object.assign(last, { x: pose.x, z: pose.z, heading: pose.heading });
        clear();
      }
      pending = Math.min(pending + dt, 3 * STEP);
      const steps = Math.floor(pending / STEP);
      if (steps === 0) return;
      pending -= steps * STEP;
      uniforms.uFoam.value.set(foam.bow, foam.stern, foam.around, foam.turn);
      for (let i = 0; i < steps; i++) {
        const a = i / steps;
        const b = (i + 1) / steps;
        setPose(uniforms.uFrom.value, lerp(last.x, pose.x, a), lerp(last.z, pose.z, a), lerp(last.heading, pose.heading, a));
        setPose(uniforms.uTo.value, lerp(last.x, pose.x, b), lerp(last.z, pose.z, b), lerp(last.heading, pose.heading, b));
        follow(uniforms.uTo.value.x, uniforms.uTo.value.y);
        uniforms.uPrevious.value = read.texture;
        runPass(renderer, material, write);
        [read, write] = [write, read];
      }
      uniforms.uDrop.value.set(0, 0, 0, 0);
      last.x = pose.x;
      last.z = pose.z;
      last.heading = pose.heading;
      texture.value = read.texture;
    },
  };
}
