// Agua realista: oleaje a varias escalas, reflejo de Fresnel, brillo solar por
// microfacetas, dispersión con la profundidad y espuma de encaje en la estela.
import * as THREE from '../three.js';
import { CANOPY } from './canopy.js';
import { HULL_GLSL } from './hull.js';
import { createRippleTexture } from './ripples.js';
import { WATER } from './settings.js';
import { COMMON_GLSL, color } from './shared.js';
import { WAKE_SIZE } from './wake.js';

const WAKE_GLSL = /* glsl */ `
uniform sampler2D uWake;
uniform float uWakeTexel;
vec2 wakeUv(vec2 p) { return p / ${WAKE_SIZE.toFixed(1)} + 0.5; }
float wakeFade(vec2 uv) {
  vec2 e = min(uv, 1.0 - uv);
  return ramp(0.0, 0.04, min(e.x, e.y));
}`;

const vertexShader = /* glsl */ `
varying vec3 vWorld;
varying float vHeight;
${COMMON_GLSL}
${WAKE_GLSL}
${HULL_GLSL}
void main() {
  vec3 p = position;
  vec2 uv = wakeUv(p.xz);
  // Pegada al casco la superficie se aplana: la ola nace fuera, no trepa por la borda.
  float lift = ramp(-0.05, 0.3, hullDistance(toBoat(p.xz, uBoat)));
  vHeight = waves(p.xz).x + textureLod(uWake, uv, 0.0).r * wakeFade(uv) * mix(0.25, 1.0, lift);
  p.y += vHeight;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
varying float vHeight;
uniform sampler2D uRipples;
uniform vec4 uTune;  // rizado, velocidad, rugosidad, brillo del sol
uniform vec2 uTune2; // dispersión, espuma
uniform vec4 uRings[4]; // ondas concéntricas: x, z, instante, fuerza
#ifdef MIRROR
  uniform sampler2D uMirror;
  uniform sampler2D uSunken;
  uniform mat4 uMirrorMatrix;
  uniform vec2 uResolution;
#endif
${COMMON_GLSL}
${WAKE_GLSL}
${HULL_GLSL}

float pileDistance(vec2 p) {
  if (uLobby.y > 0.5) {
    float cell = 6.2831853 / 32.0;
    float a = atan(p.y, p.x);
    a = (a - cell * floor(a / cell + 0.5));
    return length(vec2(length(p) - uLobby.x, a * uLobby.x));
  }
  vec2 a = abs(p);
  vec2 q = a.x > a.y ? vec2(a.x - uLobby.x, p.y) : vec2(a.y - uLobby.x, p.x);
  return length(vec2(q.x, q.y - 2.0 * floor(q.y * 0.5 + 0.5)));
}

// Oleaje fino: la misma textura a cuatro escalas, girada y a distinta velocidad.
vec3 ripples(vec2 p, float t) {
  const mat2 A = mat2(0.80, 0.60, -0.60, 0.80);
  const mat2 B = mat2(0.42, -0.91, 0.91, 0.42);
  vec3 a = texture(uRipples, p * 0.13 + t * vec2(0.020, 0.012)).xyz * 2.0 - 1.0;
  vec3 b = texture(uRipples, A * p * 0.29 - t * vec2(0.031, 0.017)).xyz * 2.0 - 1.0;
  vec3 c = texture(uRipples, B * p * 0.61 + t * vec2(0.024, -0.052)).xyz * 2.0 - 1.0;
  vec3 d = texture(uRipples, A * p * 1.47 + t * vec2(-0.09, 0.07)).xyz * 2.0 - 1.0;
  // Las pendientes giran con sus coordenadas (v * M = transpuesta por v).
  return vec3(a.xy * 0.24 + b.xy * A * 0.24 + c.xy * B * 0.24 + d.xy * A * 0.2, a.z + b.z * 0.5);
}

// Pendiente del anillo que abre un impacto.
vec2 ring(vec2 p, vec4 hit) {
  float age = uTime - hit.z;
  if (hit.w <= 0.0 || age > 3.5) return vec2(0.0);
  vec2 d = p - hit.xy;
  float r = length(d) + 1e-4;
  float front = 0.05 + age * 0.5;
  float train = ramp(front + 0.06, front - 0.04, r) * ramp(front - 0.5, front - 0.1, r);
  return d / r * sin((r - front) * 48.0) * train * hit.w * exp(-age * 1.1) * 0.42;
}
// Sin bucle a propósito: leer un uniform con índice variable tumba la gráfica en iOS 18.
vec2 rings(vec2 p) {
  return ring(p, uRings[0]) + ring(p, uRings[1]) + ring(p, uRings[2]) + ring(p, uRings[3]);
}

// Anillos de lluvia: uno por celda y ciclo, en un punto al azar.
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec2 drops(vec2 p, float cell, float rate) {
  vec2 q = p / cell;
  vec2 id = mod(floor(q), 289.0);
  float c = uTime * rate + hash2(id).x * 7.0;
  float turn = mod(floor(c), 97.0);
  float age = fract(c);
  vec2 h = hash2(id + turn * 1.7);
  vec2 d = fract(q) - (0.5 + 0.34 * (h - 0.5));
  float r = length(d) + 1e-3;
  float front = age * 0.31;
  float wave = sin((r - front) * 52.0) * ramp(0.1, 0.0, abs(r - front)) * (1.0 - age) * (1.0 - age);
  return d / r * wave * step(fract(h.x * 13.0 + h.y * 7.0), uWeather.x);
}

uniform vec4 uBeast;
uniform vec4 uBeastLook;
uniform vec3 uBeastBend;
uniform vec4 uFoam;

// Animal que nada a poca profundidad, con la misma ondulación que la malla.
// x: sombra de su silueta · y: agua que remueve a su alrededor.
vec2 beastShade(vec2 p) {
  if (uBeastLook.w <= 0.0) return vec2(0.0);
  vec2 d = p - uBeast.xy;
  float f = dot(d, uBeast.zw) / uBeastLook.x;
  float s = (d.x * uBeast.w - d.y * uBeast.z) / uBeastLook.x;
  if (abs(f) > 0.75 || abs(s) > 0.6) return vec2(0.0);
  float tail = max(0.5 - f - 0.3, 0.0) / 0.7;
  s -= (0.05 + tail * sqrt(tail)) * sin(uBeastLook.z + f * uBeastBend.y) * uBeastBend.x + uBeastBend.z * f * f;
  float a = abs(s);
  float w;
  if (uBeastLook.y < 0.5) { // cocodrilo: hocico fino, cabeza, tronco, patas y cola larga
    w = f > 0.33 ? mix(0.015, 0.037, ramp(0.46, 0.37, f)) : f > 0.05 ? mix(0.061, 0.034, ramp(0.15, 0.32, f)) : 0.061 * pow(max((f + 0.5) / 0.55, 0.0), 0.95);
    w += 0.045 * (exp(-pow((f - 0.23) / 0.02, 2.0)) + exp(-pow((f - 0.01) / 0.022, 2.0)));
  } else { // tiburón martillo
    w = f > 0.2 ? 0.062 * sqrt(max((0.52 - f) / 0.32, 0.0)) : 0.062 * pow(max((f + 0.5) / 0.7, 0.0), 1.15);
    w = max(w, 0.14 * ramp(0.425, 0.445, f) * ramp(0.505, 0.485, f));
    w = max(w, (0.06 + (0.27 - f) * 0.95) * ramp(0.275, 0.265, f) * ramp(0.1, 0.14, f));
  }
  float shade = ramp(0.034, -0.02, a - w) * ramp(0.53, 0.49, abs(f));
  // Sobre todo junto a la cola y la cabeza, que es lo que más mueve.
  float stir = ramp(0.2, -0.02, a - w) * ramp(0.74, 0.4, abs(f)) * (0.35 + 1.6 * f * f + 0.6 * tail) * (1.0 - shade);
  return vec2(shade, stir) * uBeastLook.w;
}

void main() {
  vec2 p = vWorld.xz;

  vec2 boat = toBoat(p, uBoat);
  float hull = hullDistance(boat);
  if (hull < -0.085 && boat.y < 0.5) discard; // el interior del bote es hueco (la proa va por encima)

  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  float t = uTime * uTune.y;

  // Estela simulada.
  vec2 wuv = wakeUv(p);
  float fade = wakeFade(wuv);
  vec4 wake = texture(uWake, wuv) * fade;
  float e = uWakeTexel * 1.4;
  vec2 wakeGrad = vec2(
    texture(uWake, wuv + vec2(e, 0.0)).r - texture(uWake, wuv - vec2(e, 0.0)).r,
    texture(uWake, wuv + vec2(0.0, e)).r - texture(uWake, wuv - vec2(0.0, e)).r
  ) * fade / (2.0 * e * ${WAKE_SIZE.toFixed(1)});

  vec3 fine = ripples(p + wakeGrad * 0.25, t);
  // Rachas: zonas algo más rizadas y otras más lisas.
  float gust = 0.65 + 0.7 * texture(uNoise, p * 0.03 + t * 0.004).r;
  vec2 grad = waves(p).yz + wakeGrad + rings(p) + fine.xy * uTune.x * gust;
  if (uWeather.x > 0.01) {
    vec2 rain = drops(p, 0.17, 1.7) + drops(p + 3.37, 0.12, 2.1) + drops(p * 0.98 + 7.91, 0.23, 1.4);
    grad += rain * 0.55 * ramp(9.0, 2.0, dist);
  }
  vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
  float nv = max(dot(n, v), 0.02);

  // Sombra blanda del toldo.
  vec2 lit = p + uSun.xz / max(uSun.y, 0.2) * ${CANOPY.height.toFixed(3)};
  vec2 cd = abs(toBoat(lit, uBoat) + vec2(0.0, ${((CANOPY.back + CANOPY.front) / 2).toFixed(3)}))
    - vec2(${CANOPY.halfWidth.toFixed(3)}, ${((CANOPY.back - CANOPY.front) / 2).toFixed(3)});
  float sunlit = ramp(-0.12, 0.14, max(cd.x, cd.y));

  // Luz que sale del agua: absorbida en lo hondo, verde azulada donde la ola es fina.
  float crest = clamp((vHeight + fine.z * 0.012) * 9.0 + 0.35, 0.0, 1.6);
  float back = pow(max(dot(-v, uSun), 0.0), 3.0);
  vec3 body = ${color('waterDeep')} * (0.75 + 0.25 * nv);
  body += ${color('waterScatter')} * uTune2.x * (0.1 + 0.3 * crest * (0.35 + back)) * mix(0.45, 1.0, sunlit);
  body *= uWaterLight;

  #ifdef MIRROR
    vec2 suv = gl_FragCoord.xy / uResolution + grad * vec2(0.07, 0.05) * min(1.0, 5.0 / dist);
    vec4 sunken = texture(uSunken, suv);
    body = mix(body, sunken.rgb * vec3(0.4, 0.75, 0.68), clamp(sunken.a, 0.0, 1.0) * 0.75);
  #endif

  // Reflejo del cielo, con Fresnel.
  float fresnel = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.02;
  vec3 mirrored = skyColor(normalize(r));
  #ifdef MIRROR
    vec2 bend = grad * 0.55 / (1.0 + 4.0 * length(grad)); // acotado: en la ola de proa no se desgarra
    vec4 m = uMirrorMatrix * vec4(vWorld.x + bend.x, 0.0, vWorld.z + bend.y, 1.0);
    vec4 solid = texture(uMirror, m.xy / m.w * 0.5 + 0.5);
    mirrored = mix(mirrored, solid.rgb, solid.a);
    fresnel = mix(fresnel, max(fresnel, 0.13), solid.a * ramp(0.35, 0.1, length(wakeGrad))); // que el reflejo del barco se lea desde arriba
  #endif
  vec3 col = mix(body, mirrored, fresnel);

  // Sol: microfacetas GGX. La rugosidad crece con la distancia, donde el rizo ya no se resuelve.
  vec3 h = normalize(v + uSun);
  float rough = uTune.z + min(dist * 0.004, 0.16) + 0.1 * uWeather.x;
  float a2 = rough * rough * rough * rough;
  float nh = max(dot(n, h), 0.0);
  float q = nh * nh * (a2 - 1.0) + 1.0;
  float spec = a2 / (3.14159 * q * q) * (0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * 0.25 / nv;
  col += SUN_COLOR * min(spec, 6.0) * uTune.w * sunlit;

  // Lo que nada debajo apaga el agua y su reflejo.
  vec2 beast = beastShade(p + grad * 0.12);
  col *= 1.0 - 0.72 * beast.x;
  // Bioluminiscencia del Golfo Dulce: de noche el plancton brilla donde algo remueve el agua.
  if (beast.y > 0.0) {
    float cloud = texture(uNoise, p * 0.55 + uTime * 0.015).r;
    float grain = texture(uNoise, p * 5.3 - uTime * 0.05).r * texture(uNoise, p * 2.3 + uTime * 0.04).b;
    float glow = ramp(0.3, 0.75, cloud) * (0.1 + 1.5 * ramp(0.2, 0.55, grain));
    col += vec3(0.012, 0.12, 0.14) * beast.y * glow * uSkyTune.y;
  }

  // Espuma: masa blanca donde es densa, filamentos según se deshace.
  vec2 drift = p + fine.xy * 0.05 + wakeGrad * 0.12;
  float lace = texture(uRipples, drift * 0.42).a * 0.6 + texture(uRipples, drift.yx * 1.05 + 0.3).a * 0.4;
  float patchy = uFoam.w * ramp(1.0, 0.25, length(p - uFoam.xy) / uFoam.z);
  float amount = clamp(max(wake.b * uTune2.y, patchy), 0.0, 1.0);
  float foam = ramp(1.0 - amount * 0.95, 1.22 - amount * 0.75, lace) * ramp(0.02, 0.15, amount);
  float light = max(dot(n, uSun), 0.0) * sunlit;
  col = mix(col, vec3(0.62, 0.66, 0.66) * (0.3 * uWaterLight + light * SUN_COLOR * 0.42), foam * 0.92);
  col += ${color('waterScatter')} * uWaterLight * amount * 0.12; // burbujas bajo la superficie

  // Oclusión de contacto con casco y pilotes.
  col *= mix(0.45, 1.0, ramp(-0.03, 0.14, hull));
  col *= mix(0.55, 1.0, ramp(0.06, 0.32, pileDistance(p)));

  gl_FragColor = vec4(col, 1.0);
}`;

/** Rejilla densa en el lobby y progresivamente más abierta hacia la bruma. */
function waterGeometry(segments) {
  const geometry = new THREE.PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const spread = (u) => 13 * u + 57 * u ** 7;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, spread(p.getX(i)), 0, spread(p.getZ(i)));
  return geometry;
}

export function createWater(shared, wake, mirror) {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      ...shared,
      uWake: wake.texture,
      uWakeTexel: wake.texel,
      uRipples: { value: createRippleTexture() },
      uTune: { value: new THREE.Vector4(WATER.ripple, WATER.speed, WATER.roughness, WATER.sunGlints) },
      uTune2: { value: new THREE.Vector2(WATER.scatter, WATER.foam) },
      ...mirror.uniforms,
    },
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1; // después de los sólidos: el test Z ahorra píxeles tapados
  const rings = Array.from({ length: 4 }, () => new THREE.Vector4());
  material.uniforms.uRings = { value: rings };
  let nextRing = 0;
  return {
    mesh,
    ring(x, z, strength) {
      rings[nextRing].set(x, z, shared.uTime.value, strength);
      nextRing = (nextRing + 1) % rings.length;
    },
    setQuality({ waterSegments, mirrorScale }) {
      mesh.geometry.dispose();
      mesh.geometry = waterGeometry(waterSegments);
      material.defines = mirrorScale > 0 ? { MIRROR: '' } : {};
      material.needsUpdate = true;
    },
  };
}
