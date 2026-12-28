// Transición suave que admite extremos en cualquier orden. ramp(a, b, x) con a > b
// no está definido en GLSL: cada gráfica hace lo que quiere, y aquí se usa mucho.
export const RAMP_GLSL = /* glsl */ `
#ifndef RAMP
#define RAMP
float ramp(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
#endif`;
