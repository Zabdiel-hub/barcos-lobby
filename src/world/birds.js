// Aves que dan vueltas sobre los bancos de pesca y la isla: señalan desde lejos dónde hay peces.
import * as THREE from '../three.js';
import { COMMON_GLSL } from '../visual/shared.js';
import { hash } from './noise.js';

function birdShape() {
  // x = envergadura, z = adelante. aWing: 0 cuerpo, 1 punta del ala.
  const p = [];
  const wing = [];
  const tri = (...v) => v.forEach(([x, y, z]) => { p.push(x, y, z); wing.push(Math.abs(x)); });
  for (const s of [-1, 1]) {
    tri([0.03 * s, 0, 0.1], [0.42 * s, 0.02, 0.06], [0.03 * s, 0, -0.1]);
    tri([0.42 * s, 0.02, 0.06], [0.4 * s, 0.02, -0.07], [0.03 * s, 0, -0.1]);
    tri([0.42 * s, 0.02, 0.06], [1 * s, 0, -0.14], [0.4 * s, 0.02, -0.07]);
    tri([0, 0.05, 0.12], [0.06 * s, 0, 0], [0, 0.0, 0.36]);
    tri([0, 0.05, 0.12], [0, 0.03, -0.3], [0.06 * s, 0, 0]);
    tri([0, -0.04, 0.05], [0.06 * s, 0, 0], [0, 0, 0.36]);
    tri([0, -0.04, 0.05], [0, 0.02, -0.3], [0.06 * s, 0, 0]);
    tri([0, 0.02, -0.24], [0.1 * s, 0.02, -0.46], [0, 0.02, -0.36]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

export function createBirds(shared, flocks) {
  const group = new THREE.Group();
  const shape = birdShape();
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...shared },
    vertexShader: /* glsl */ `
      attribute float aWing;
      attribute vec4 aFlight; // radio, altura, fase, velocidad
      varying vec3 vN;
      varying float vPale;
      ${COMMON_GLSL}
      void main() {
        float t = uTime * aFlight.w + aFlight.z * 6.2832;
        float r = aFlight.x * (1.0 + 0.25 * sin(t * 0.37 + aFlight.z * 9.0));
        float s = sign(aFlight.w);
        vec3 at = instanceMatrix[3].xyz + vec3(cos(t) * r, aFlight.y * (1.0 + 0.16 * sin(t * 0.61 + aFlight.z * 20.0)), sin(t) * r);
        vec3 forward = vec3(-sin(t), 0.0, cos(t)) * s;
        vec3 side = vec3(forward.z, 0.0, -forward.x);
        // Aletean a ratos y planean el resto.
        float beat = ramp(0.1, 0.5, sin(uTime * 0.5 + aFlight.z * 30.0));
        float flap = sin(uTime * 7.0 + aFlight.z * 50.0) * beat * 0.5 + 0.12;
        vec3 p = position * (0.42 + 0.14 * aFlight.z);
        p.y += aWing * aWing * flap * 0.45;
        vec3 up = normalize(vec3(0.0, 1.0, 0.0) - vec3(cos(t), 0.0, sin(t)) * 0.4);
        side = normalize(cross(up, forward));
        vec4 world = vec4(at + side * p.x + up * p.y + forward * p.z, 1.0);
        vN = up;
        vPale = 1.0 - ramp(0.1, 0.9, aWing);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying float vPale;
      ${COMMON_GLSL}
      void main() {
        vec3 albedo = mix(vec3(0.035, 0.03, 0.028), vec3(0.2, 0.18, 0.15), vPale);
        float light = max(dot(gl_FrontFacing ? vN : -vN, uSun), 0.0);
        gl_FragColor = vec4(albedo * (uAmbient * 0.8 + uSunColor * light * 0.7), 1.0);
      }`,
  });
  const matrix = new THREE.Matrix4();
  const meshes = flocks.map(({ x, z, radius, height, count, expansion }, f) => {
    const g = shape.clone();
    const flight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const k = f * 20 + i;
      flight.set([radius * (0.35 + 0.75 * hash(k)), height * (0.75 + 0.6 * hash(k + 1)), hash(k + 2), (hash(k + 3) > 0.5 ? 1 : -1) * (0.16 + 0.12 * hash(k + 4))], i * 4);
    }
    g.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 4));
    const mesh = new THREE.InstancedMesh(g, material, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, height, z), radius * 2);
    mesh.userData.expansion = expansion;
    group.add(mesh);
    return mesh;
  });
  return { group, show(isOpen) { for (const m of meshes) m.visible = isOpen(m.userData.expansion); } };
}
