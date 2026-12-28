// Sedal: cinta orientada a la cámara, con un grosor mínimo de un píxel para que no parpadee.
import * as THREE from '../../three.js';

export function createLineMesh(shared, count) {
  const geometry = new THREE.BufferGeometry();
  const make = (size) => new THREE.BufferAttribute(new Float32Array(count * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
  const position = make(3);
  const tangent = make(3);
  const side = make(1);
  const index = [];
  for (let i = 0; i < count; i++) {
    side.setX(i * 2, -1);
    side.setX(i * 2 + 1, 1);
    if (i < count - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('aTangent', tangent);
  geometry.setAttribute('aSide', side);
  geometry.setIndex(index);

  const uPixel = { value: 0.001 }; // m por píxel a 1 m de distancia
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uSun: shared.uSun, uSunColor: shared.uSunColor, uWaterLight: shared.uWaterLight, uPixel },
    vertexShader: /* glsl */ `
      attribute vec3 aTangent;
      attribute float aSide;
      uniform float uPixel;
      varying vec3 vTangent;
      varying vec3 vEye;
      varying float vCover;
      varying float vSide;
      void main() {
        vec3 eye = cameraPosition - position;
        float real = 0.00028;
        float shown = max(real, uPixel * length(eye) * 0.8);
        vCover = clamp(real / shown, 0.62, 1.0);
        vTangent = aTangent;
        vEye = normalize(eye);
        vSide = aSide;
        vec3 p = position + normalize(cross(aTangent, vEye) + 1e-6) * aSide * shown;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform vec3 uSunColor;
      uniform vec3 uWaterLight;
      varying vec3 vTangent;
      varying vec3 vEye;
      varying float vCover;
      varying float vSide;
      void main() {
        // Brillo anisótropo de un hilo (Kajiya-Kay).
        float th = dot(normalize(vTangent), normalize(uSun + vEye));
        float shine = pow(sqrt(max(1.0 - th * th, 0.0)), 60.0);
        gl_FragColor = vec4(vec3(0.58, 0.63, 0.62) * uWaterLight + uSunColor * 0.45 * shine, vCover * (1.0 - 0.5 * vSide * vSide));
      }`,
    transparent: true,
    depthWrite: true, // el cielo se pinta donde no hay profundidad: sin esto taparía el sedal
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  const points = new Float32Array(count * 3);
  return {
    mesh,
    /** path: puntos sobre la caña · nodes: cuerda simulada (su primer nodo es la punta). */
    update(path, nodes, pixel) {
      uPixel.value = pixel;
      const head = path.length - 1;
      for (let i = 0; i < head; i++) path[i].toArray(points, i * 3);
      points.set(nodes, head * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.max(0, i - 1) * 3;
        const b = Math.min(count - 1, i + 1) * 3;
        const o = i * 3;
        const dx = points[b] - points[a];
        const dy = points[b + 1] - points[a + 1];
        const dz = points[b + 2] - points[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1;
        for (const j of [i * 2, i * 2 + 1]) {
          position.setXYZ(j, points[o], points[o + 1], points[o + 2]);
          tangent.setXYZ(j, dx / d, dy / d, dz / d);
        }
      }
      position.needsUpdate = tangent.needsUpdate = true;
    },
  };
}
