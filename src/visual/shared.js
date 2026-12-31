// Uniforms y funciones GLSL comunes a todos los materiales.
import * as THREE from '../three.js';
import { RAMP_GLSL } from './ramp.js';
import { FOG, PALETTE } from './settings.js';
import { WAVES_GLSL } from './waves.js';

const vec3 = (c) => {
  const { r, g, b } = new THREE.Color(c); // sRGB -> lineal
  return `vec3(${r.toFixed(5)}, ${g.toFixed(5)}, ${b.toFixed(5)})`;
};
const float = (n) => n.toFixed(5);

/** Color de la luz del farol de queroseno. */
export const KEROSENE = [1, 0.55, 0.21];

/** Constante GLSL a partir de un color de la paleta. */
export const color = (name) => vec3(PALETTE[name]);

export function createSharedUniforms(noise, lobby) {
  return {
    uTime: { value: 0 },
    uNoise: { value: noise },
    // Cielo y luz: los mueve sky.js.
    uSun: { value: new THREE.Vector3(0, 1, 0) },    // hacia la luz principal: sol o luna
    uSunColor: { value: new THREE.Color() },        // ya multiplicado por su fuerza
    uSunPos: { value: new THREE.Vector3(0, 1, 0) }, // hacia el sol, aunque se haya puesto
    uMoon: { value: new THREE.Vector4(0, 1, 0, 0) }, // dirección y visibilidad
    uDisc: { value: new THREE.Color() },
    uSkyHigh: { value: new THREE.Color() },
    uSkyHaze: { value: new THREE.Color() },
    uSkyGlow: { value: new THREE.Color() },
    uAmbient: { value: new THREE.Color() },
    uWaterLight: { value: new THREE.Color() },
    uSkyTune: { value: new THREE.Vector3(1, 0, 1) }, // resplandor, estrellas, exposición
    // Animales salvajes: los mueve src/wildlife.
    uBeast: { value: new THREE.Vector4() },     // x, z, seno y coseno del rumbo
    uBeastLook: { value: new THREE.Vector4() }, // largo, 0 cocodrilo o 1 tiburón, fase, opacidad
    uBeastBend: { value: new THREE.Vector3() }, // amplitud, ondas, arco
    uFoam: { value: new THREE.Vector4(0, 0, 1, 0) }, // mancha de espuma: x, z, radio, cantidad
    // Misión de la boya: círculo de encuentro (x, z, radio, fuerza) y estela marcada en el mapa (x, z de cada extremo).
    uSpot: { value: new THREE.Vector4(0, 0, 1, 0) },
    uTrail: { value: new THREE.Vector4() },
    uTrailGlow: { value: 0 },
    uWeather: { value: new THREE.Vector3() },        // lluvia, mojado, nubes (0..1)
    uOthers: { value: Array.from({ length: 4 }, () => new THREE.Vector4(1e5, 1e5, 0, 1)) }, // barcos de otros jugadores, como uBoat
    // Faroles encendidos: x, y, z y fuerza. A es el propio; B y C, los de los barcos más cercanos.
    uLampA: { value: new THREE.Vector4() }, uLampB: { value: new THREE.Vector4() }, uLampC: { value: new THREE.Vector4() },
    uTintA: { value: new THREE.Vector3(...KEROSENE) }, uTintB: { value: new THREE.Vector3(...KEROSENE) }, uTintC: { value: new THREE.Vector3(...KEROSENE) }, // su color
    uBoat: { value: new THREE.Vector4(0, 0, 0, 1) }, // x, z, sin, cos
    uShade: { value: null },                        // sombra de los seres vivos: living.js
    uShadeMatrix: { value: new THREE.Matrix4() },
    uShadeTune: { value: new THREE.Vector4() },     // px del mapa, fuerza, separación, unidades por px a 1 u
    uAir: { value: 0 }, // calima por metro: solo en el mapa abierto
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
uniform float uAir;
uniform vec3 uSunColor;
uniform vec3 uSunPos;
uniform vec3 uSkyHigh;
uniform vec3 uSkyHaze;
uniform vec3 uSkyGlow;
uniform vec3 uAmbient;
uniform vec3 uWaterLight;
uniform vec3 uSkyTune;
uniform vec3 uWeather;
#define SUN_COLOR uSunColor
uniform vec4 uLampA;
uniform vec4 uLampB;
uniform vec4 uLampC;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec3 uTintC;

// Luz cálida de un farol colgado bajo un toldo: la lona no la deja pasar hacia arriba.
vec3 lampLight(vec3 p, vec3 n, vec4 lamp, vec3 tint) {
  if (lamp.w <= 0.0) return vec3(0.0);
  vec3 d = lamp.xyz - p;
  float r2 = dot(d, d);
  if (r2 > 25.0) return vec3(0.0);
  float facing = clamp(dot(n, d) / sqrt(r2 + 1e-5) * 0.75 + 0.25, 0.0, 1.0);
  float roof = mix(1.0, ramp(0.1, -0.3, n.y), ramp(0.03, 0.07, -d.y)) * ramp(0.26, 0.2, -d.y);
  return tint * 1.7 * lamp.w * facing * roof * ramp(25.0, 6.0, r2) / (0.25 + r2 * 3.2);
}

${WAVES_GLSL}

// Metros más allá del borde del lobby (negativo = dentro).
float lobbyDistance(vec2 p) {
  return (uLobby.y > 0.5 ? length(p) : max(abs(p.x), abs(p.y))) - uLobby.x;
}

vec3 skyColor(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSunPos.x, 0.0, uSunPos.z))), 0.0);
  vec3 c = mix(uSkyHaze, uSkyHigh, ramp(0.0, 0.48, up));
  float near = pow(toSun, 3.0) * exp(-up * 3.5);
  c = mix(c, uSkyGlow, min(near * 0.75 * uSkyTune.x, 0.95));
  float a = atan(d.x, d.z);
  float slow = uTime * 0.002;
  float clouds = textureLod(uNoise, vec2(a * 0.3183099, up * 1.1 + slow), 1.0).r; // periódico en a
  float wisps = textureLod(uNoise, vec2(a * 0.6366198 + slow, up * 3.4 - slow), 1.0).g;
  // Nubes alargadas: junto al sol bajo se encienden; lejos, toman el color del horizonte.
  float cover = ramp(0.44 - 0.3 * uWeather.z, 0.7 - 0.15 * uWeather.z, clouds * 0.55 + wisps * 0.45) * ramp(0.0, 0.08, up);
  vec3 cloudColor = mix(uSkyHaze * 1.12, uSkyGlow * 1.25, min(toSun * toSun * exp(-up * 1.6) * uSkyTune.x, 1.0));
  c = mix(c, cloudColor, cover * mix(0.8, 0.3, uWeather.z));
  return c * (0.76 + 0.48 * clouds);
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
      * exp(-max(p.y, 0.0) / ${float(FOG.height)}) * (1.0 + ${float(FOG.variation)} * (n * 2.0 - 1.0)) * (1.0 + 1.2 * uWeather.x);
    depth += density * stepLen;
    light += n * density;
    weight += density;
  }
  depth += dist * uAir * (1.0 + 2.2 * uWeather.x);
  return vec2(exp(-depth), light / weight);
}`;
