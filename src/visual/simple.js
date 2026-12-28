// Presentación del modo sencillo: mismo barco, agua y pesca, sin texturas flotantes,
// reflejos ni postproceso. Tiene la misma interfaz que createPresentation.
import * as THREE from '../three.js';
import { HULL_GLSL } from './hull.js';
import { createMotion } from './motion.js';
import { createPanga } from './panga.js';
import { createPerimeter } from './perimeter.js';
import { PALETTE, SUN } from './settings.js';
import { createSharedUniforms } from './shared.js';
import { createSpray } from './spray.js';
import { WAVES_GLSL } from './waves.js';

const HAZE = 0x8fa3ab;

function createSimpleWater(shared) {
  const rings = Array.from({ length: 4 }, () => new THREE.Vector4());
  const tint = (hex) => ({ value: new THREE.Color(hex) });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uSun: shared.uSun, uBoat: shared.uBoat, uRings: { value: rings },
      uDeep: tint(PALETTE.waterDeep), uScatter: tint(PALETTE.waterScatter), uHaze: tint(HAZE),
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      ${WAVES_GLSL}
      void main() {
        vWorld = position;
        vWorld.y += waves(position.xz).x;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSun;
      uniform vec4 uBoat;
      uniform vec4 uRings[4];
      uniform vec3 uDeep;
      uniform vec3 uScatter;
      uniform vec3 uHaze;
      varying vec3 vWorld;
      ${WAVES_GLSL}
      ${HULL_GLSL}
      vec2 ring(vec2 p, vec4 r) {
        float age = uTime - r.z;
        if (r.w <= 0.0 || age > 3.0) return vec2(0.0);
        vec2 d = p - r.xy;
        float l = length(d) + 0.001;
        float front = 0.05 + age * 0.5;
        float band = clamp(1.0 - abs(l - front + 0.15) / 0.2, 0.0, 1.0);
        return d / l * sin((l - front) * 48.0) * band * r.w * exp(-age) * 0.4;
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 boat = toBoat(p, uBoat);
        float hull = hullDistance(boat);
        if (hull < -0.085 && boat.y < 0.5) discard;
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 v = toEye / dist;
        float t = uTime;
        vec2 g = waves(p).yz;
        g += 0.07 * vec2(sin(p.x * 5.1 + p.y * 2.3 + t * 1.9), cos(p.y * 4.7 - p.x * 1.9 + t * 1.6));
        g += 0.05 * vec2(cos(p.x * 9.7 - p.y * 6.1 - t * 2.6), sin(p.y * 11.3 + p.x * 4.3 + t * 2.9));
        g += ring(p, uRings[0]) + ring(p, uRings[1]) + ring(p, uRings[2]) + ring(p, uRings[3]);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fresnel = 0.03 + 0.8 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
        vec3 c = mix(uDeep, uScatter, clamp(0.25 + vWorld.y * 4.0 + g.x * 0.8, 0.0, 0.6));
        c = mix(c, uHaze, fresnel);
        c += vec3(1.0, 0.8, 0.5) * pow(max(dot(n, normalize(v + uSun)), 0.0), 220.0) * 1.4;
        c *= mix(0.5, 1.0, clamp(hull * 6.0 + 0.2, 0.0, 1.0));
        c = mix(c, uHaze, 1.0 - exp(-max(dist - 9.0, 0.0) * 0.045));
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(0.4545)), 1.0);
      }`,
  });
  const geometry = new THREE.PlaneGeometry(2, 2, 72, 72).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const spread = (u) => 13 * u + 60 * u ** 7;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, spread(p.getX(i)), 0, spread(p.getZ(i)));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let next = 0;
  return {
    mesh,
    ring(x, z, strength) {
      rings[next].set(x, z, shared.uTime.value, strength);
      next = (next + 1) % rings.length;
    },
  };
}

export function createSimplePresentation({ canvas, qualityPanel, lobby, camera }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(HAZE);
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = [vertex, fragment].map((s) => gl.getShaderInfoLog(s)).join(' ').trim() || gl.getProgramInfoLog(program);
    window.gameFailed?.('efecto básico: ' + String(log).slice(0, 220));
  };
  const shared = createSharedUniforms(null, lobby);
  const absorption = { value: 6 };
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, 0.022);
  const sun = new THREE.DirectionalLight(SUN.color, 3);
  sun.position.set(...SUN.direction);
  scene.add(sun, new THREE.HemisphereLight(0xc4d6e4, 0x2c4a4c, 1.7));

  const panga = createPanga(shared, absorption);
  panga.setDetailed(true);
  const water = createSimpleWater(shared);
  const spray = createSpray(shared);
  spray.setLimit(60);
  const move = createMotion();
  scene.add(panga.group, createPerimeter(shared, absorption, lobby), water.mesh, spray.points);

  const retry = document.createElement('button');
  retry.textContent = 'Modo sencillo · probar efectos';
  retry.addEventListener('click', () => { location.search = '?modo=completo'; });
  qualityPanel.append(retry);
  try { // el motivo queda a la vista: es lo que permite arreglar el modo completo
    const reason = localStorage.getItem('barcos.fallo');
    if (reason) {
      const why = document.createElement('small');
      why.className = 'why';
      why.textContent = reason;
      qualityPanel.append(why);
    }
  } catch { /* sin almacenamiento */ }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  addEventListener('resize', resize);
  resize();

  let time = 0;
  return {
    scene, shared, absorption,
    splash(x, z, strength) {
      spray.burst(x, z, strength);
      water.ring(x, z, strength);
    },
    churn() {}, // sin mapa de estela en este modo
    render(pose, boat, input, dt, elapsed, placeCamera) {
      time += dt;
      shared.uTime.value = time;
      shared.uBoat.value.set(pose.x, pose.z, Math.sin(pose.heading), Math.cos(pose.heading));
      const motion = move(pose, boat, input, time, dt);
      panga.group.position.set(pose.x, motion.heave, pose.z);
      panga.group.rotation.set(motion.pitch, pose.heading, motion.roll);
      panga.rudder.rotation.y = -boat.rudder * 0.6;
      panga.sync();
      placeCamera(panga.group);
      spray.setSize(renderer.domElement.height, camera.fov);
      spray.update(pose, motion, dt);
      renderer.render(scene, camera);
    },
  };
}
