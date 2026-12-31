// Olas largas. La misma tabla genera la versión GLSL y la de CPU, así que la
// panga cabecea exactamente con el agua que se ve.
import { SWELL, WAVES } from './settings.js';

const table = WAVES.map(({ angle, length, amplitude, speed }) => {
  const k = (2 * Math.PI) / length;
  return { kx: Math.cos(angle) * k, kz: Math.sin(angle) * k, amplitude, speed };
});

let swell = 1;
/** Con lluvia (0..1) las olas crecen un poco. En GLSL lo hace uWeather.x. */
export function setSwell(rain) { swell = 1 + SWELL * rain; }

export function waveHeight(x, z, time) {
  let h = 0;
  for (const w of table) h += w.amplitude * Math.sin(x * w.kx + z * w.kz + time * w.speed);
  return h * swell;
}

const f = (n) => n.toFixed(6);

/** vec3 waves(p): x = altura, yz = pendiente. */
export const WAVES_GLSL = /* glsl */ `
vec3 waves(vec2 p) {
  vec3 r = vec3(0.0);
  float a;
  ${table.map((w) => `
  a = dot(p, vec2(${f(w.kx)}, ${f(w.kz)})) + uTime * ${f(w.speed)};
  r += ${f(w.amplitude)} * vec3(sin(a), cos(a) * ${f(w.kx)}, cos(a) * ${f(w.kz)});`).join('')}
  return r * (1.0 + ${f(SWELL)} * uWeather.x);
}`;
