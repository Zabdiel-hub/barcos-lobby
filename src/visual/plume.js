// Vapor y cortinas de agua de la ballena: partículas blandas que se pintan sobre la imagen ya
// mezclada con el cielo, así que comprueban ellas mismas si algo las tapa (como la lluvia).
import * as THREE from '../three.js';

const MAX = 420;

export function createPlume(shared) {
  const position = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const look = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // tamaño, opacidad, giro, 1 = gota
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('aLook', look);
  const uDepth = { value: null };
  const uLens = { value: new THREE.Vector4() }; // tamaño en px, cerca, lejos
  const uScale = { value: 1 };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uNoise: shared.uNoise, uSkyHaze: shared.uSkyHaze, uAmbient: shared.uAmbient, uSunColor: shared.uSunColor, uDepth, uLens, uScale },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aLook;
      uniform float uScale;
      varying vec4 vLook;
      varying float vDepth;
      void main() {
        vec4 view = viewMatrix * vec4(position, 1.0);
        vLook = aLook;
        vDepth = -view.z;
        gl_Position = aLook.y <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
        gl_PointSize = clamp(aLook.x * uScale / max(vDepth, 0.1), 1.0, 220.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform sampler2D uDepth;
      uniform vec4 uLens;
      uniform vec3 uSkyHaze;
      uniform vec3 uAmbient;
      uniform vec3 uSunColor;
      varying vec4 vLook;
      varying float vDepth;
      void main() {
        float z = texture2D(uDepth, gl_FragCoord.xy / uLens.xy).r;
        float scene = uLens.z * uLens.w / (uLens.w - z * (uLens.w - uLens.z));
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p) * 2.0;
        if (r > 1.0 || scene < vDepth - 0.02) discard;
        p = mat2(cos(vLook.z), sin(vLook.z), -sin(vLook.z), cos(vLook.z)) * p;
        float wisp = texture2D(uNoise, p * 0.7 + vLook.z * 0.37).r;
        float soft = (1.0 - r * r) * clamp(wisp * 3.2 - 1.0 + 0.4 * (1.0 - r), 0.0, 1.0);
        float shape = mix(soft, 1.0 - r * r * r, vLook.w);
        float near = clamp((scene - vDepth) * 5.0, 0.0, 1.0); // sin corte al tocar el agua
        vec3 light = pow(uSkyHaze * 0.8 + uAmbient * 0.9 + uSunColor * 0.16, vec3(0.4545));
        gl_FragColor = vec4(min(light, vec3(0.97)), shape * vLook.y * mix(near, 1.0, vLook.w) * exp(-vDepth * 0.035));
      }`,
  }));
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const parts = Array.from({ length: MAX }, () => ({ life: 0 }));
  let next = 0;
  let alive = 0;

  return {
    /** Partícula: x, y, z, vx, vy, vz, size y grow (m, m/s), life (s), alpha, fall (m/s²), drag (1/s), drop (0 vapor, 1 gota). */
    emit(options) {
      Object.assign(parts[next], { drag: 0.6, fall: 0.4, grow: 0, alpha: 0.5, drop: 0 }, options, { age: 0, turn: Math.random() * 6.3 });
      next = (next + 1) % MAX;
      alive = 1;
    },
    update(dt) {
      if (!alive) return;
      alive = 0;
      parts.forEach((p, i) => {
        if (p.life > 0 && (p.age += dt) < p.life) {
          alive++;
          const keep = Math.exp(-p.drag * dt);
          p.vx *= keep;
          p.vz *= keep;
          p.vy = p.vy * keep - p.fall * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.size += p.grow * dt;
          if (p.y < -0.1) p.life = 0;
        } else p.life = 0;
        position.setXYZ(i, p.x || 0, p.y || 0, p.z || 0);
        const t = p.life ? p.age / p.life : 1;
        look.setXYZW(i, p.size || 0, p.life ? p.alpha * Math.min(1, p.age * 12) * (1 - t) ** 1.2 : 0, p.turn || 0, p.drop || 0);
      });
      position.needsUpdate = look.needsUpdate = true;
    },
    setSize(width, height, fov) {
      uLens.value.x = width;
      uLens.value.y = height;
      uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
    },
    compile(renderer, camera) { renderer.compile(scene, camera); },
    draw(renderer, camera, depth) {
      if (!alive) return;
      uDepth.value = depth;
      uLens.value.z = camera.near;
      uLens.value.w = camera.far;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = clear;
    },
  };
}
