// La hora y el tiempo: mueve el sol y la luna, mezcla los colores del cielo y decide si
// llueve por la tarde. Solo cambia uniforms: todos los materiales comparten los mismos.
import * as THREE from '../three.js';
import { DAY } from './settings.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const COLORS = ['high', 'haze', 'glow', 'light', 'ambient', 'water'];
const DISC = new THREE.Color(0xffc36a); // el sol, más claro que la luz que da
const NUMBERS = ['power', 'warmth', 'exposure'];

const keys = DAY.keys.map((key) => ({
  ...key,
  ...Object.fromEntries(COLORS.map((name) => [name, new THREE.Color(key[name])])),
}));
keys.push({ ...keys[0], at: 1 });

export function createSky(shared, random = Math.random) {
  const query = new URLSearchParams(globalThis.location?.search); // ?hora=0.55 · ?lluvia, para verlos sin esperar
  const alwaysRain = query.has('lluvia');
  let time = query.has('hora') ? clamp01(Number(query.get('hora')) || 0) : alwaysRain ? 0.3 : DAY.start;
  let shower = null; // { from, to } de la lluvia de hoy
  let decided = false;
  const now = Object.fromEntries(COLORS.map((name) => [name, new THREE.Color()]));
  const grey = new THREE.Color();
  const weather = shared.uWeather.value;

  /** Tiñe hacia un gris de nube con la misma luminosidad. */
  function overcast(color, amount, level) {
    const l = (color.r * 0.3 + color.g * 0.59 + color.b * 0.11) * level;
    color.lerp(grey.setRGB(l * 0.94, l, l * 1.07), amount);
  }

  /** Coloca un astro que sale en `from` y se pone en `to`; el resto del ciclo vuelve por debajo del horizonte. */
  function aim(target, t, [from, to], height) {
    const passed = (t - from + 1) % 1;
    const up = to - from;
    const hidden = passed > up;
    const k = hidden ? (passed - up) / (1 - up) : passed / up;
    const elevation = Math.sin(Math.PI * k) * height * (hidden ? -1 : 1);
    const way = hidden ? 1 - smooth(0.25, 0.75, k) : k;
    const azimuth = DAY.rise + (DAY.set - DAY.rise) * way; // siempre delante: se ve salir y ponerse
    target.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
    return elevation;
  }

  function update(dt) {
    time += dt / DAY.length;
    if (time >= 1) {
      time -= 1;
      decided = false;
      shower = null;
    }
    if (!decided && time > DAY.afternoon) {
      decided = true;
      if (time < DAY.afternoon + 0.1 && (alwaysRain || random() < DAY.rainChance)) {
        const from = time + 0.045 + 0.03 * random();
        shower = { from, to: from + 0.12 + 0.06 * random() };
      }
    }
    const cloud = shower ? smooth(shower.from - 0.045, shower.from + 0.005, time) * smooth(shower.to + 0.06, shower.to, time) : 0;
    const rain = shower ? smooth(shower.from, shower.from + 0.03, time) * smooth(shower.to, shower.to - 0.03, time) : 0;
    weather.x = rain;
    weather.y += (rain > 0.05 ? (1 - weather.y) * 0.25 : -weather.y * 0.045) * dt; // se moja deprisa y se seca despacio
    weather.z = cloud;

    let i = 0;
    while (time >= keys[i + 1].at) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const k = (time - a.at) / (b.at - a.at);
    for (const name of COLORS) now[name].lerpColors(a[name], b[name], k);
    const [power, warmth, exposure] = NUMBERS.map((name) => a[name] + (b[name] - a[name]) * k);
    overcast(now.high, cloud * 0.9, 0.95);
    overcast(now.haze, cloud * 0.9, 0.8);
    overcast(now.glow, cloud * 0.9, 0.6);
    overcast(now.ambient, cloud * 0.8, 0.8);
    overcast(now.water, cloud * 0.6, 0.75);

    const sunUp = aim(shared.uSunPos.value, time, DAY.sun, DAY.sunHeight);
    const moon = shared.uMoon.value;
    const moonUp = aim(moon, time, DAY.moon, DAY.moonHeight);
    moon.w = smooth(-0.02, 0.1, moonUp) * smooth(-0.02, -0.12, sunUp) * (1 - cloud);

    // Una sola luz proyecta sombras y brillos: de día el sol, de noche la luna. Se relevan a oscuras.
    const night = sunUp < 0;
    const source = night ? moon : shared.uSunPos.value;
    shared.uSun.value.set(source.x, Math.max(source.y, 0.06), source.z).normalize();
    const strength = power * (night ? smooth(0, 0.25, moonUp) * smooth(0, -0.12, sunUp) : smooth(0, 0.1, sunUp)) * (1 - 0.985 * cloud);
    shared.uSunColor.value.setRGB(now.light.r, now.light.g, now.light.b).multiplyScalar(strength);
    shared.uDisc.value.copy(now.light).lerp(DISC, 0.5).multiplyScalar(night ? 0 : (1 - cloud) * smooth(-0.06, 0.02, sunUp) / exposure);

    shared.uSkyHigh.value.copy(now.high);
    shared.uSkyHaze.value.copy(now.haze);
    shared.uSkyGlow.value.copy(now.glow);
    shared.uAmbient.value.copy(now.ambient);
    shared.uWaterLight.value.copy(now.water);
    shared.uSkyTune.value.set(warmth * (1 - cloud), smooth(-0.1, -0.3, sunUp) * (1 - cloud), exposure);
  }
  update(0);
  return {
    update,
    /** Hora del ciclo, 0..1. */
    get time() { return time; },
    get rain() { return weather.x; },
    setTime(value) {
      if (!Number.isFinite(value)) return;
      time = clamp01(value) % 1;
      shower = null;
      decided = time > DAY.afternoon + 0.1;
    },
  };
}
