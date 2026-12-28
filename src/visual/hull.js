// Forma del casco, compartida por la malla (JS) y por agua/estela (GLSL).
import { BOAT } from '../config.js';
import { RAMP_GLSL } from './ramp.js';

export const LENGTH = BOAT.length;
export const HALF_BEAM = 0.3; // más estrecha que la caja de colisión (0.4), nunca mayor

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Semimanga en la borda. s: 0 = popa, 1 = proa. */
export function hullHalf(s) {
  const bow = Math.min(1, Math.max(0, (s - 0.42) / 0.58));
  return HALF_BEAM * (0.8 + 0.2 * smooth(0, 0.4, s)) * (1 - bow ** 1.5) ** 0.7 + 0.012;
}

export const HULL_GLSL = /* glsl */ `
${RAMP_GLSL}
float hullHalf(float s) {
  float bow = max(0.0, (s - 0.42) / 0.58);
  return ${HALF_BEAM} * (0.8 + 0.2 * ramp(0.0, 0.4, s)) * pow(max(0.0, 1.0 - pow(bow, 1.5)), 0.7) + 0.012;
}
// Mundo -> ejes del barco: x = derecha, y = adelante. pose = (x, z, sin, cos).
vec2 toBoat(vec2 p, vec4 pose) {
  vec2 d = p - pose.xy;
  return vec2(dot(d, vec2(pose.w, -pose.z)), dot(d, vec2(-pose.z, -pose.w)));
}
// Distancia aproximada al contorno del casco (negativa = dentro).
float hullDistance(vec2 b) {
  float s = clamp(b.y / ${LENGTH.toFixed(3)} + 0.5, 0.0, 1.0);
  vec2 d = vec2(abs(b.x) - hullHalf(s), abs(b.y) - ${(LENGTH / 2).toFixed(3)});
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}`;
