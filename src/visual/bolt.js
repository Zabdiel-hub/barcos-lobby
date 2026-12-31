// El rayo: canal quebrado con ramas, brillo de neón, su reflejo en el agua y el destello que ilumina la bahía.
// Se dibuja aparte, a media resolución, y se suma a la imagen ya mezclada, como la lluvia.
import * as THREE from '../three.js';
import { compilePass, createPass, createTarget, runPass } from './pass.js';

const MAX = 260;     // tramos
const LIFE = 0.75;   // s
const GLOW = new THREE.Color(0.62, 0.56, 1); // luz que echa sobre todo
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.35 : 1; // sin destellos fuertes para quien los evita

/** Brillo a los t segundos: baja la guía, descarga y dos réplicas cada vez más débiles. */
export function boltGlow(t) {
  if (t < 0 || t > LIFE) return 0;
  if (t < 0.07) return 0.22;
  const hit = (at, power, fade) => (t < at ? 0 : power * Math.exp(-(t - at) / fade));
  return Math.min(1, hit(0.07, 1, 0.09) + hit(0.24, 0.6, 0.07) + hit(0.38, 0.35, 0.12));
}

/** Tramos [x, y, z, x2, y2, z2, grosor, momento en que baja 0..1] de un rayo de (0, top) a (0, 0). */
export function boltPath(top, random = Math.random) {
  const out = [];
  function crack(from, to, rough, levels) {
    let points = [from, to];
    for (let l = 0; l < levels; l++) {
      const next = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const size = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * rough;
        next.push([(a[0] + b[0]) / 2 + (random() - 0.5) * size, (a[1] + b[1]) / 2 + (random() - 0.5) * size * 0.4, (a[2] + b[2]) / 2 + (random() - 0.5) * size], b);
      }
      points = next;
    }
    return points;
  }
  const add = (points, width) => {
    for (let i = 1; i < points.length && out.length < MAX; i++) {
      out.push([...points[i - 1], ...points[i], width * (1 - 0.6 * (width < 1 ? i / points.length : 0)), 1 - points[i - 1][1] / top]);
    }
  };
  const lean = (random() - 0.5) * top * 0.5;
  const main = crack([lean, top, (random() - 0.5) * top * 0.3], [0, 0, 0], 0.42, 6);
  add(main, 1);
  const branches = 6 + Math.floor(random() * 4);
  for (let i = 0; i < branches; i++) {
    const at = main[Math.floor(main.length * (0.12 + 0.7 * random()))];
    const reach = at[1] * (0.25 + 0.35 * random());
    const side = (random() < 0.5 ? -1 : 1) * reach * (0.5 + 0.6 * random());
    const limb = crack(at, [at[0] + side, Math.max(at[1] - reach, top * 0.04), at[2] + (random() - 0.5) * reach], 0.45, 4);
    add(limb, 0.5);
    if (random() < 0.6) {
      const twig = limb[8];
      add(crack(twig, [twig[0] + side * 0.4, Math.max(twig[1] - reach * 0.35, top * 0.03), twig[2]], 0.5, 3), 0.28);
    }
  }
  return out;
}

export function createBolt(shared) {
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const count = MAX * 2; // la segunda mitad es el reflejo
  const [from, to, look] = [3, 3, 3].map((size) => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
  quad.setAttribute('aFrom', from);
  quad.setAttribute('aTo', to);
  quad.setAttribute('aLook', look); // grosor, momento, reflejo
  const uniforms = {
    uTime: shared.uTime, uNoise: shared.uNoise,
    uDepth: { value: null }, uLens: { value: new THREE.Vector4(1, 1, 0.1, 100) }, uGlow: { value: 0 }, uFall: { value: 0 }, uPixel: { value: 0.001 },
  };
  const target = createTarget();
  target.texture.minFilter = target.texture.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // sin nudos donde se juntan dos tramos
    vertexShader: /* glsl */ `
      attribute vec3 aFrom;
      attribute vec3 aTo;
      attribute vec3 aLook;
      uniform vec4 uLens;
      uniform float uFall;
      varying vec2 vEnd;   // px a lo largo y largo total
      varying float vSide; // px a un lado
      varying vec3 vWorld;
      varying float vDepth;
      varying vec2 vLook;
      void main() {
        vec4 a = projectionMatrix * viewMatrix * vec4(aFrom, 1.0);
        vec4 b = projectionMatrix * viewMatrix * vec4(aTo, 1.0);
        vec2 size = uLens.xy * 0.5;
        vec2 pa = a.xy / a.w * size;
        vec2 pb = b.xy / b.w * size;
        float len = max(length(pb - pa), 0.01);
        vec2 way = (pb - pa) / len;
        float reach = uLens.y * 0.05;
        float along = position.y > 0.5 ? len + reach : -reach;
        vec2 p = pa + way * along + vec2(-way.y, way.x) * position.x * reach;
        vEnd = vec2(along, len);
        vSide = position.x * reach;
        vWorld = mix(aFrom, aTo, clamp(along / len, 0.0, 1.0));
        vDepth = mix(a.w, b.w, clamp(along / len, 0.0, 1.0));
        vLook = aLook.xz;
        bool hidden = a.w < 0.5 || b.w < 0.5 || aLook.x <= 0.0 || aLook.y > uFall;
        gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p / size, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDepth;
      uniform sampler2D uNoise;
      uniform vec4 uLens;
      uniform float uGlow;
      uniform float uTime;
      varying vec2 vEnd;
      varying float vSide;
      varying vec3 vWorld;
      varying float vDepth;
      varying vec2 vLook;
      void main() {
        float z = texture2D(uDepth, gl_FragCoord.xy / uLens.xy).r;
        float scene = uLens.z * uLens.w / (uLens.w - z * (uLens.w - uLens.z));
        float side = vSide;
        float power = uGlow;
        if (vLook.y < 0.5) {
          if (scene < vDepth) discard;
        } else {
          // Reflejo: solo sobre el agua, roto por las olas.
          float k = scene / vDepth;
          vec3 hit = mix(cameraPosition, vWorld, k);
          if (k > 1.0 || abs(hit.y) > 0.16) discard;
          float wave = texture2D(uNoise, hit.xz * vec2(0.35, 1.1) + uTime * 0.05).r - 0.5;
          float fine = texture2D(uNoise, hit.xz * vec2(0.9, 3.1) - uTime * 0.08).r;
          side += wave * uLens.y * 0.05;
          power *= 0.3 * smoothstep(0.3, 0.65, fine);
        }
        float past = max(max(-vEnd.x, vEnd.x - vEnd.y), 0.0);
        float d = length(vec2(side, past)) / uLens.y;    // en alturas de pantalla
        float wide = 0.0016 * vLook.x + 0.0005;
        float core = exp(-d * d / (wide * wide));
        float halo = 0.55 * exp(-d / 0.0052) * vLook.x + 0.2 * exp(-d / 0.014) * vLook.x;
        halo *= smoothstep(0.05, 0.034, d);
        vec3 neon = mix(vec3(0.42, 0.28, 1.0), vec3(0.35, 0.72, 1.0), 0.35 * core);
        gl_FragColor = vec4((neon * halo + vec3(0.93, 0.92, 1.0) * core) * power, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const blend = createPass('varying vec2 vUv; uniform sampler2D uImage; void main() { gl_FragColor = vec4(texture2D(uImage, vUv).rgb, 0.0); }', { uImage: { value: target.texture } });
  blend.transparent = true;
  blend.blending = THREE.CustomBlending;
  blend.blendSrc = blend.blendDst = THREE.OneFactor;

  let age = Infinity;
  let near = 1;
  return {
    get glow() { return boltGlow(age); },
    /** Cae en (x, z), a `distance` del barco. */
    strike(x, z, distance) {
      const top = 14 + distance * 0.75;
      const path = boltPath(top);
      look.array.fill(0);
      path.forEach(([ax, ay, az, bx, by, bz, width, when], i) => {
        for (const [o, sign] of [[i, 1], [i + MAX, -1]]) {
          from.array.set([x + ax, ay * sign, z + az], o * 3);
          to.array.set([x + bx, by * sign, z + bz], o * 3);
          look.array.set([width, when, sign < 0 ? 1 : 0], o * 3);
        }
      });
      from.needsUpdate = to.needsUpdate = look.needsUpdate = true;
      near = Math.min(1, Math.max(0.45, 34 / distance));
      age = 0;
    },
    /** Después del cielo: suma el destello a la luz de la escena. */
    update(dt) {
      if (age > LIFE) return;
      age += dt;
      uniforms.uGlow.value = boltGlow(age);
      uniforms.uFall.value = Math.min(1.01, age / 0.07);
      const f = age < 0.07 ? 0 : boltGlow(age) * near * calm;
      const light = (uniform, amount) => {
        const c = uniform.value;
        c.r += GLOW.r * f * amount;
        c.g += GLOW.g * f * amount;
        c.b += GLOW.b * f * amount;
      };
      light(shared.uAmbient, 0.55);
      light(shared.uWaterLight, 0.45);
      light(shared.uSkyHigh, 0.22);
      light(shared.uSkyHaze, 0.3);
      light(shared.uSkyGlow, 0.3);
    },
    setSize(width, height) {
      target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      uniforms.uLens.value.x = target.width;
      uniforms.uLens.value.y = target.height;
    },
    compile(renderer, camera, mixed) {
      renderer.setRenderTarget(target);
      renderer.compile(scene, camera);
      compilePass(renderer, blend, mixed);
    },
    /** Lo suma al destino activo. */
    draw(renderer, camera, depth) {
      if (age > LIFE) return;
      const back = renderer.getRenderTarget();
      uniforms.uDepth.value = depth;
      uniforms.uLens.value.z = camera.near;
      uniforms.uLens.value.w = camera.far;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      runPass(renderer, blend, back);
      renderer.autoClear = clear;
    },
  };
}
