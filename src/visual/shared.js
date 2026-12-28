// Uniforms y funciones GLSL comunes a todos los materiales.
import * as THREE from '../three.js';
import { RAMP_GLSL } from './ramp.js';
import { FOG, PALETTE, SUN } from './settings.js';
import { WAVES_GLSL } from './waves.js';

const vec3 = (c) => {
  const { r, g, b } = new THREE.Color(c); // sRGB -> lineal
  return `vec3(${r.toFixed(5)}, ${g.toFixed(5)}, ${b.toFixed(5)})`;
};
const float = (n) => n.toFixed(5);

/** Constante GLSL a partir de un color de la paleta. */
export const color = (name) => vec3(PALETTE[name]);

export function createSharedUniforms(noise, lobby) {
  return {
    uTime: { value: 0 },
    uNoise: { value: noise },
    uSun: { value: new THREE.Vector3(...SUN.direction).normalize() },
    uBoat: { value: new THREE.Vector4(0, 0, 0, 1) }, // x, z, sin, cos
    uLobby: { value: new THREE.Vector2(lobby.size / 2, lobby.shape === 'circle' ? 1 : 0) },
  };
}

export const COMMON_GLSL = /* glsl */ `
${RAMP_GLSL}
uniform float uTime;
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform vec4 uBoat;
uniform vec2 uLobby;
const vec3 SUN_COLOR = ${vec3(SUN.color)} * ${float(SUN.intensity)};

${WAVES_GLSL}

// Metros más allá del borde del lobby (negativo = dentro).
float lobbyDistance(vec2 p) {
  return (uLobby.y > 0.5 ? length(p) : max(abs(p.x), abs(p.y))) - uLobby.x;
}

vec3 skyColor(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  vec3 c = mix(${color('skyHaze')}, ${color('skyHigh')}, ramp(0.0, 0.55, up));
  c = mix(c, ${color('skyGlow')}, pow(toSun, 3.0) * exp(-up * 3.5) * 0.45);
  float a = atan(d.x, d.z);
  float clouds = textureLod(uNoise, vec2(a * 0.3183099, up * 1.1 + uTime * 0.002), 1.0).r; // periódico en a
  return c * (0.7 + 0.6 * clouds);
}`;

export const FOG_GLSL = /* glsl */ `
// Niebla marchada: x = transmitancia, y = brillo medio de la bruma atravesada.
vec2 marchFog(vec3 from, vec3 dir, float dist, float jitter) {
  float len = min(dist, 45.0);
  float stepLen = len / float(FOG_STEPS);
  float depth = 0.0;
  float light = 0.0;
  float weight = 1e-4;
  for (int i = 0; i < FOG_STEPS; i++) {
    vec3 p = from + dir * stepLen * (float(i) + jitter);
    float n = textureLod(uNoise, p.xz * 0.035 + vec2(uTime * 0.006, uTime * 0.003), 1.0).r;
    float outside = ramp(-2.5, 9.0, lobbyDistance(p.xz));
    float density = mix(${float(FOG.inside)}, ${float(FOG.outside)}, outside)
      * exp(-max(p.y, 0.0) / ${float(FOG.height)}) * (1.0 + ${float(FOG.variation)} * (n * 2.0 - 1.0));
    depth += density * stepLen;
    light += n * density;
    weight += density;
  }
  return vec2(exp(-depth), light / weight);
}`;
