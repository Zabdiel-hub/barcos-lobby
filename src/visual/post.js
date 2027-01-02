// Postproceso: oclusión + niebla a media resolución -> mezcla y ACES ->
// suavizado de bordes (FXAA) y viñeta.
import * as THREE from '../three.js';
import { compilePass, createPass, createTarget, runPass } from './pass.js';
import { POST } from './settings.js';
import { RAMP_GLSL } from './ramp.js';
import { COMMON_GLSL, FOG_GLSL } from './shared.js';

/** Curva de cine que pasa la luz a la pantalla. */
export const ACES_GLSL = /* glsl */ `
vec3 aces(vec3 x) { // ACES Filmic, ajuste RRT+ODT de Stephen Hill
  x = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  x = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x;
  return clamp(x, 0.0, 1.0);
}`;

const DEPTH_GLSL = /* glsl */ `
uniform sampler2D uDepth;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
uniform vec3 uEye;
// Lo mismo que multiplicar por la matriz entera: en una cámara con perspectiva el resto son ceros.
float viewDepth(float z) { return 1.0 / (uInverseProjection[2][3] * (z * 2.0 - 1.0) + uInverseProjection[3][3]); }
vec3 viewPosition(vec2 uv, float z) {
  return vec3((uv * 2.0 - 1.0) * vec2(uInverseProjection[0][0], uInverseProjection[1][1]), -1.0) * viewDepth(z);
}
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// R = oclusión, G = transmitancia de la niebla, B = brillo de la niebla.
const atmosphereShader = /* glsl */ `
varying vec2 vUv;
uniform float uFocal; // px de media altura por metro a 1 m
uniform vec2 uTexel;
${COMMON_GLSL}
${DEPTH_GLSL}
${FOG_GLSL}
void main() {
  float z = textureLod(uDepth, vUv, 0.0).r;
  vec3 p = viewPosition(vUv, z);
  float jitter = dither(gl_FragCoord.xy);
  vec3 dir = mat3(uCameraWorld) * p;
  float dist = length(dir);
  vec2 fog = marchFog(uEye, dir / dist, z >= 1.0 ? 100.0 : dist, jitter);

  float ao = 1.0;
  if (z < 1.0 && dist < 30.0) {
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float radius = clamp(${POST.aoRadius.toFixed(3)} * uFocal / -p.z, 3.0, 90.0);
    float sum = 0.0;
    for (int i = 0; i < AO_SAMPLES; i++) {
      float k = (float(i) + 0.5) / float(AO_SAMPLES);
      float a = 6.2831853 * (float(i) * 0.618034 + jitter);
      vec2 uv = vUv + vec2(cos(a), sin(a)) * radius * k * uTexel;
      vec3 d = viewPosition(uv, textureLod(uDepth, uv, 0.0).r) - p;
      float d2 = dot(d, d);
      float range = max(1.0 - d2 / ${(POST.aoRadius ** 2 * 1.6).toFixed(4)}, 0.0);
      sum += max(dot(d, n) / sqrt(d2 + 1e-5) - 0.12, 0.0) * range;
    }
    ao = clamp(1.0 - ${POST.aoStrength.toFixed(3)} * 1.7 * sum / float(AO_SAMPLES), 0.0, 1.0);
  }
  gl_FragColor = vec4(ao, fog, 1.0);
}`;

const combineShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
#ifdef ATMOSPHERE
  uniform sampler2D uAtmosphere;
  uniform vec2 uAtmosphereTexel;
#endif
${COMMON_GLSL}
${DEPTH_GLSL}
${FOG_GLSL}

uniform vec4 uMoon;
uniform vec3 uDisc;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

// Sol, luna y estrellas: solo en el fondo, no en los reflejos.
vec3 skyLights(vec3 d) {
  float s = max(dot(d, uSunPos), 0.0);
  vec3 c = uDisc * (pow(s, 900.0) * 1.6 + pow(s, 70.0) * 0.26);
  float m = dot(d, uMoon.xyz);
  if (uMoon.w > 0.0) {
    float seas = textureLod(uNoise, d.xy * 5.0 + 0.3, 0.0).r;
    c += vec3(0.62, 0.7, 0.82) * uMoon.w * (ramp(0.99952, 0.99962, m) * (0.5 + 0.7 * seas) + pow(max(m, 0.0), 500.0) * 0.12);
  }
  if (uSkyTune.y > 0.0 && d.y > 0.0) {
    vec3 q = d * 75.0;
    vec3 id = floor(q);
    float h = hash3(id);
    float r = length(fract(q) - 0.5 - 0.3 * (vec3(hash3(id + 7.0), hash3(id + 13.0), hash3(id + 23.0)) - 0.5));
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + 3.0 * h) + h * 90.0);
    c += vec3(0.75, 0.85, 1.0) * step(0.93, h) * ramp(0.16, 0.03, r) * (0.12 + 7.0 * (h - 0.93)) * twinkle * uSkyTune.y
      * ramp(0.02, 0.25, d.y) * step(m, 0.9995);
  }
  return c;
}

${ACES_GLSL}

void main() {
  float z = textureLod(uDepth, vUv, 0.0).r;
  vec3 p = viewPosition(vUv, z);
  vec3 dir = mat3(uCameraWorld) * p;
  float dist = length(dir);
  dir /= dist;

  #ifdef ATMOSPHERE
    // Desenfoque y reescalado guiados por profundidad: sin halos en la silueta.
    vec3 sum = vec3(0.0);
    float total = 1e-4;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 uv = vUv + vec2(x, y) * uAtmosphereTexel;
      float dz = abs(viewDepth(textureLod(uDepth, uv, 0.0).r) + p.z) / -p.z;
      float w = 1.0 / (0.02 + dz);
      sum += textureLod(uAtmosphere, uv, 0.0).rgb * w;
      total += w;
    }
    vec3 air = sum / total;
  #else
    vec3 air = vec3(1.0, marchFog(uEye, dir, z >= 1.0 ? 100.0 : dist, dither(gl_FragCoord.xy)));
  #endif

  vec3 c = z >= 1.0 ? skyColor(dir) : texture(uScene, vUv).rgb;
  c *= mix(vec3(0.1, 0.085, 0.08), vec3(1.0), air.x); // la oclusión tiende a sombra cálida
  vec3 haze = skyColor(normalize(vec3(dir.x, 0.04, dir.z))) * (0.55 + 0.7 * air.z);
  c = mix(haze, c, z >= 1.0 ? mix(air.y, 1.0, 0.55) : air.y); // el cielo asoma sobre la bruma
  if (z >= 1.0) c += skyLights(dir) * mix(0.35, 1.0, air.y);
  c = aces(c * ${POST.exposure.toFixed(3)} * 1.6 * uSkyTune.z);
  // El disco del sol va después de ACES, para que no se queme a blanco: más rojo cuanto más bajo.
  if (z >= 1.0) c = mix(c, mix(vec3(1.0, 0.42, 0.13), vec3(1.0, 0.86, 0.6), ramp(0.0, 0.35, uSunPos.y)),
    ramp(0.99935, 0.9995, dot(dir, uSunPos)) * min(uDisc.r * 1.5, 1.0) * ramp(-0.01, 0.01, dir.y));
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

// El objetivo de las cámaras: nítido a la distancia de enfoque y cada vez más suave delante y detrás.
const lensShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform vec3 uLens; // distancia enfocada, apertura y radio máximo en px
${DEPTH_GLSL}
float blur(float d) { return min(max(abs(1.0 - uLens.x / d) - 0.12, 0.0) * uLens.y, 1.0) * uLens.z; }
void main() {
  float here = viewDepth(textureLod(uDepth, vUv, 0.0).r);
  float own = blur(here);
  vec3 c = textureLod(uImage, vUv, 0.0).rgb;
  vec3 sum = c * c;
  float total = 1.0;
  for (int i = 0; i < 36; i++) {
    float r = sqrt((float(i) + 0.5) / 36.0) * uLens.z;
    float a = float(i) * 2.399963;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
    float d = viewDepth(textureLod(uDepth, uv, 0.0).r);
    float size = blur(d);
    if (d > here) size = min(size, own); // lo de atrás no mancha lo que está enfocado
    float w = clamp(size - r + 1.0, 0.0, 1.0);
    vec3 s = textureLod(uImage, uv, 0.0).rgb;
    sum += s * s * w;
    total += w;
  }
  gl_FragColor = vec4(sqrt(sum / total), 1.0);
}`;

const finishShader = /* glsl */ `

${RAMP_GLSL}
varying vec2 vUv;
uniform sampler2D uImage;
uniform vec2 uTexel;
const vec3 LUMA = vec3(0.3, 0.59, 0.11);
vec3 at(vec2 o) { return textureLod(uImage, vUv + o * uTexel, 0.0).rgb; }

// FXAA compacto: difumina solo a lo largo de los bordes con contraste.
vec3 smoothEdges() {
  vec3 center = at(vec2(0.0));
  float m = dot(center, LUMA);
  float nw = dot(at(vec2(-1.0, -1.0)), LUMA), ne = dot(at(vec2(1.0, -1.0)), LUMA);
  float sw = dot(at(vec2(-1.0, 1.0)), LUMA), se = dot(at(vec2(1.0, 1.0)), LUMA);
  float low = min(m, min(min(nw, ne), min(sw, se)));
  float high = max(m, max(max(nw, ne), max(sw, se)));
  if (high - low < max(0.04, high * 0.12)) return center;
  vec2 d = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
  d = clamp(d / (min(abs(d.x), abs(d.y)) + max((nw + ne + sw + se) * 0.03, 0.008)), -8.0, 8.0);
  vec3 near = 0.5 * (at(d * -0.1667) + at(d * 0.1667));
  vec3 wide = near * 0.5 + 0.25 * (at(d * -0.5) + at(d * 0.5));
  float l = dot(wide, LUMA);
  return l < low || l > high ? near : wide;
}

void main() {
  vec3 c = smoothEdges();
  vec2 e = vUv - 0.5;
  float bright = max(c.r, max(c.g, c.b));
  c *= mix(1.0 - ${POST.vignette.toFixed(3)} * ramp(0.12, 0.62, dot(e, e) * 1.5), 1.0, ramp(0.8, 1.0, bright)); // el sol y la luna no se apagan
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // evita bandas
  gl_FragColor = vec4(c, 1.0);
}`;

export function createPost(renderer, shared) {
  const depthUniforms = {
    uDepth: { value: null },
    uInverseProjection: { value: new THREE.Matrix4() },
    uCameraWorld: { value: new THREE.Matrix4() },
    uEye: { value: new THREE.Vector3() },
  };
  let sceneTarget = null;
  const airTarget = createTarget({ hdr: true });
  const mixedTarget = createTarget();

  const atmosphere = createPass(atmosphereShader, {
    ...shared, ...depthUniforms, uFocal: { value: 1 }, uTexel: { value: new THREE.Vector2() },
  });
  atmosphere.defines = { AO_SAMPLES: 1, FOG_STEPS: 1 };
  const combine = createPass(combineShader, {
    ...shared, ...depthUniforms, uScene: { value: null },
    uAtmosphere: { value: airTarget.texture }, uAtmosphereTexel: { value: new THREE.Vector2() },
  });
  combine.defines = { FOG_STEPS: 1 };
  const finish = createPass(finishShader, {
    uImage: { value: mixedTarget.texture }, uTexel: { value: new THREE.Vector2() },
  });
  const lensTarget = createTarget();
  const lens = createPass(lensShader, { ...depthUniforms, uImage: { value: mixedTarget.texture }, uTexel: finish.uniforms.uTexel, uLens: { value: new THREE.Vector3() } });
  let focus = null;
  let quality = null;

  return {
    /** Enfoca a una distancia, o null para verlo todo nítido. */
    setFocus(distance) {
      focus = distance;
      if (!focus) lensTarget.setSize(1, 1);
    },
    setQuality(q) {
      quality = q;
      sceneTarget?.depthTexture.dispose();
      sceneTarget?.dispose();
      sceneTarget = createTarget({ hdr: true, depth: true, samples: q.msaa });
      sceneTarget.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      depthUniforms.uDepth.value = sceneTarget.depthTexture;
      combine.uniforms.uScene.value = sceneTarget.texture;

      atmosphere.defines = { AO_SAMPLES: Math.max(1, q.aoSamples), FOG_STEPS: q.fogSteps };
      combine.defines = { FOG_STEPS: q.fogSteps, ...(q.aoSamples ? { ATMOSPHERE: '' } : {}) };
      for (const m of [atmosphere, combine]) m.needsUpdate = true;
    },

    /** Recalcula la escala de la oclusión cuando cambia el campo de visión. */
    setLens(height, fov) {
      atmosphere.uniforms.uFocal.value = height / (2 * Math.tan((fov * Math.PI) / 360));
    },

    setSize(width, height, camera) {
      const w2 = Math.ceil(width / 2);
      const h2 = Math.ceil(height / 2);
      sceneTarget.setSize(width, height);
      airTarget.setSize(w2, h2);
      mixedTarget.setSize(width, height);
      atmosphere.uniforms.uTexel.value.set(1 / width, 1 / height);
      this.setLens(height, camera.fov);
      combine.uniforms.uAtmosphereTexel.value.set(1 / w2, 1 / h2);
      finish.uniforms.uTexel.value.set(1 / width, 1 / height);
    },

    /** Destino de la escena: los materiales se compilan para él. */
    get target() { return sceneTarget; },
    get mixed() { return mixedTarget; },
    compile() {
      if (quality.aoSamples) compilePass(renderer, atmosphere, airTarget);
      compilePass(renderer, combine, mixedTarget);
      compilePass(renderer, lens, lensTarget);
      compilePass(renderer, finish, null);
    },

    /** overlay(profundidad): se dibuja encima de la mezcla, antes del suavizado. */
    render(scene, camera, overlay) {
      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);
      depthUniforms.uInverseProjection.value.copy(camera.projectionMatrixInverse);
      depthUniforms.uCameraWorld.value.copy(camera.matrixWorld);
      depthUniforms.uEye.value.copy(camera.position);

      if (quality.aoSamples) runPass(renderer, atmosphere, airTarget);
      runPass(renderer, combine, mixedTarget);
      overlay(sceneTarget.depthTexture);
      if (focus) {
        const { width, height } = mixedTarget;
        lensTarget.setSize(width, height);
        lens.uniforms.uLens.value.set(focus, 1.5, height * 0.011);
        runPass(renderer, lens, lensTarget);
      }
      finish.uniforms.uImage.value = (focus ? lensTarget : mixedTarget).texture;
      runPass(renderer, finish, null);

    },
  };
}
