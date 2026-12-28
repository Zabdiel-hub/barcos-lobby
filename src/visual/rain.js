// Lluvia: vetas que caen alrededor de la cámara y gotas que rebotan en lo que encuentran.
// Todo el movimiento va en la gráfica; aquí solo se reparten los puntos de impacto.
import * as THREE from '../three.js';
import { CANOPY } from './canopy.js';
import { COMMON_GLSL } from './shared.js';

const STREAKS = 3400;
const BOX = [7, 4.2, 7]; // m, volumen que acompaña a la cámara
const DROPS = 3;         // gotitas por impacto

/**
 * Reparte `count` puntos por las caras que miran hacia arriba. Devuelve [x, y, z, nx, ny, nz].
 * tilts: el objeto gira en la mano, así que valen todas las caras y el shader descarta las que no miran al cielo.
 */
function sampleTops(geometry, count, { keep = () => true, tilts = false } = {}) {
  const p = geometry.attributes.position;
  const index = geometry.index;
  const total = (index ? index.count : p.count) / 3;
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faces = [];
  let area = 0;
  for (let f = 0; f < total; f++) {
    corners.forEach((c, i) => c.fromBufferAttribute(p, index ? index.getX(f * 3 + i) : f * 3 + i));
    const n = ab.subVectors(corners[1], corners[0]).cross(ac.subVectors(corners[2], corners[0]));
    const size = n.length();
    if (size < 1e-10) continue;
    n.divideScalar(size);
    if (n.y < 0 && !tilts) n.negate(); // láminas de dos caras
    if (geometry.attributes.aSurface.getW(index ? index.getX(f * 3) : f * 3) > 0.02) continue; // antebrazo y bandera: se mueven en el shader
    const x = (corners[0].x + corners[1].x + corners[2].x) / 3;
    const y = (corners[0].y + corners[1].y + corners[2].y) / 3;
    const z = (corners[0].z + corners[1].z + corners[2].z) / 3;
    if ((n.y < 0.3 && !tilts) || !keep(x, y, z)) continue;
    area += size * (tilts ? 1 : n.y);
    faces.push({ area, points: corners.map((c) => c.toArray()), n: n.toArray() });
  }
  const out = [];
  for (let i = 0; i < count && faces.length; i++) {
    const target = Math.random() * area;
    const face = faces.find((f) => f.area >= target);
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const [a, b, c] = face.points;
    out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v).concat(face.n));
  }
  return out;
}

const NOISE = /* glsl */ `
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`;

export function createRain(shared) {
  const uScale = { value: 1 };
  const splashMaterial = () => new THREE.ShaderMaterial({
    uniforms: { ...shared, uScale },
    vertexShader: /* glsl */ `
      attribute vec3 aNormal;
      attribute vec3 aSeed; // impacto, gota, 1 = flota, 2 = superficie del agua
      uniform float uScale;
      varying float vFade;
      ${COMMON_GLSL}
      ${NOISE}
      void main() {
        float rate = 1.5 + aSeed.x * 1.3;
        float cycle = uTime * rate + aSeed.x * 41.0;
        float turn = mod(floor(cycle), 911.0);
        float key = aSeed.x * 97.0 + turn * 1.37;
        float age = fract(cycle) / rate;
        vec3 at;
        vec3 n;
        if (aSeed.z > 1.5) {
          vec2 around = (vec2(hash(key + 3.0), hash(key + 5.0)) - 0.5) * 7.0;
          vec2 q = floor(cameraPosition.xz) + around;
          at = vec3(q.x, waves(q).x + 0.004, q.y);
          n = vec3(0.0, 1.0, 0.0);
          vec2 boat = q - uBoat.xy;
          boat = vec2(boat.x * uBoat.w - boat.y * uBoat.z, boat.x * uBoat.z + boat.y * uBoat.w);
          if (abs(boat.x) < 0.36 && abs(boat.y) < 1.0) at.y = -9.0;
        } else {
          at = (modelMatrix * vec4(position, 1.0)).xyz;
          n = normalize(mat3(modelMatrix) * aNormal);
          if (aSeed.z > 0.5) at.y += waves(at.xz).x;
        }
        float a = 6.2832 * (hash(key + 1.0) + aSeed.y / ${DROPS.toFixed(1)});
        float push = 0.12 + 0.26 * hash(key + aSeed.y * 7.0);
        vec3 v = n * (0.45 + 0.5 * hash(key + aSeed.y * 3.0 + 2.0)) + vec3(cos(a), 0.0, sin(a)) * push;
        vec3 p = at + v * age - vec3(0.0, 2.5 * age * age, 0.0);
        float life = 0.34;
        vFade = 1.0 - age / life;
        bool off = hash(key + 9.0) > uWeather.x * 0.85 || age > life || p.y < at.y - 0.03 || n.y < 0.15 || at.y < -5.0;
        gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = off ? 0.0 : clamp((0.0013 + 0.0014 * hash(key + aSeed.y)) * uScale / gl_Position.w, 1.3, 6.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vFade;
      uniform vec3 uAmbient;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHaze;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p);
        if (r > 0.5 * (0.55 + 0.45 * vFade)) discard;
        // Gota: oscura en el centro, con el cielo en el borde y un punto de luz.
        float shine = 1.0 - smoothstep(0.05, 0.22, length(p + vec2(0.12, 0.14)));
        gl_FragColor = vec4(uSkyHaze * (0.3 + 0.7 * r) + uAmbient * 0.1 + (uAmbient * 0.5 + uSunColor * 0.3) * shine, 1.0);
      }`,
  });

  function splashes(points, material) {
    const count = points.length * DROPS;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    points.forEach(([x, y, z, nx, ny, nz, mode = 0], i) => {
      const s = Math.random();
      for (let d = 0; d < DROPS; d++) {
        const o = (i * DROPS + d) * 3;
        position.set([x, y, z], o);
        normal.set([nx, ny, nz], o);
        seed.set([s, d, mode], o);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aNormal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    const mesh = new THREE.Points(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    groups.push(mesh);
    return mesh;
  }
  const groups = [];
  const material = splashMaterial();

  // Vetas: cintas finas orientadas a la cámara. Se dibujan sobre la imagen ya mezclada con el
  // cielo, así que comprueban ellas mismas si algo las tapa.
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const places = new Float32Array(STREAKS * 4);
  for (let i = 0; i < places.length; i++) places[i] = Math.random();
  quad.setAttribute('aPlace', new THREE.InstancedBufferAttribute(places, 4));
  const uDepth = { value: null };
  const uLens = { value: new THREE.Vector4() }; // tamaño en px, cerca, lejos
  const uPixel = { value: 0.001 };
  const streaks = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { ...shared, uDepth, uLens, uPixel },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      uniform float uPixel;
      uniform vec3 uWeather;
      uniform float uTime;
      uniform vec4 uBoat;
      varying vec2 vAlong;
      varying float vAlpha;
      varying float vDepth;
      const vec3 BOX = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
      void main() {
        float speed = 5.2 + 1.6 * aPlace.w;
        vec3 fall = vec3(0.55, -speed, 0.3);
        vec3 p = aPlace.xyz * BOX + fall * uTime;
        p = mod(p - cameraPosition + BOX * 0.5, BOX) - BOX * 0.5 + cameraPosition;
        vec3 eye = cameraPosition - p;
        float dist = length(eye);
        float width = max(0.0009, uPixel * dist * 0.55);
        vec3 side = normalize(cross(fall, eye) + 1e-6);
        vec3 w = p + normalize(fall) * position.y * (0.1 + 0.1 * aPlace.w) + side * position.x * width;
        // Bajo el toldo no llueve.
        vec2 boat = p.xz - uBoat.xy;
        boat = vec2(boat.x * uBoat.w - boat.y * uBoat.z, boat.x * uBoat.z + boat.y * uBoat.w);
        bool dry = p.y < ${(CANOPY.height + 0.05).toFixed(3)} && abs(boat.x) < ${CANOPY.halfWidth.toFixed(3)} && boat.y < ${CANOPY.back.toFixed(3)} && boat.y > ${CANOPY.front.toFixed(3)};
        vAlong = vec2(position.x, position.y);
        vAlpha = clamp(0.0009 / width, 0.25, 1.0) * smoothstep(0.25, 0.7, dist) * (1.0 - smoothstep(2.6, 3.6, dist));
        vec4 view = viewMatrix * vec4(w, 1.0);
        vDepth = -view.z;
        gl_Position = dry || p.y < 0.02 || aPlace.w > uWeather.x ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDepth;
      uniform vec4 uLens;
      uniform vec3 uSkyHaze;
      uniform vec3 uAmbient;
      varying vec2 vAlong;
      varying float vAlpha;
      varying float vDepth;
      void main() {
        float z = texture2D(uDepth, gl_FragCoord.xy / uLens.xy).r;
        float scene = uLens.z * uLens.w / (uLens.w - z * (uLens.w - uLens.z));
        if (scene < vDepth) discard;
        float shape = (1.0 - vAlong.x * vAlong.x) * sin(3.1416 * vAlong.y);
        vec3 light = pow(uSkyHaze * 1.5 + uAmbient * 0.5, vec3(0.4545));
        gl_FragColor = vec4(light, shape * vAlpha * 0.5);
      }`,
  }));
  streaks.frustumCulled = false;
  const overlay = new THREE.Scene();
  overlay.add(streaks);

  return {
    /** Puntos donde salpica un objeto. parent: grupo que se mueve con él. */
    addObject(parent, geometry, count, options) {
      parent.add(splashes(sampleTops(geometry, count, options), material));
    },
    /** Objetos repetidos y quietos (pilotes, boyas), más la superficie del agua. */
    addWorld(scene, instanced) {
      const points = [];
      const matrix = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const n = new THREE.Vector3();
      for (const { mesh, each, floats } of instanced) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          for (const s of sampleTops(mesh.geometry, each)) {
            p.set(s[0], s[1], s[2]).applyMatrix4(matrix);
            n.set(s[3], s[4], s[5]).transformDirection(matrix);
            points.push([p.x, p.y, p.z, n.x, n.y, n.z, floats ? 1 : 0]);
          }
        }
      }
      for (let i = 0; i < 230; i++) points.push([0, 0, 0, 0, 1, 0, 2]);
      scene.add(splashes(points, material));
    },
    setSize(width, height, fov) {
      uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
      uPixel.value = 1 / uScale.value;
      uLens.value.x = width;
      uLens.value.y = height;
    },
    setLimit(share) { quad.instanceCount = Math.round(STREAKS * share); },
    update() {
      const on = shared.uWeather.value.x > 0.01;
      for (const mesh of groups) mesh.visible = on;
    },
    /** Para compilar durante la carga. */
    compile(renderer, camera) { renderer.compile(overlay, camera); },
    /** Pinta las vetas sobre el destino activo. */
    draw(renderer, camera, depth) {
      if (shared.uWeather.value.x <= 0.01) return;
      uDepth.value = depth;
      uLens.value.z = camera.near;
      uLens.value.w = camera.far;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(overlay, camera);
      renderer.autoClear = clear;
    },
  };
}
