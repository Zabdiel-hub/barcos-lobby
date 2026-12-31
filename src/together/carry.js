// Cómo se sostiene un pez con las dos manos según su talla. Medidas en metros y en ejes de la persona:
// +x a su izquierda, +y arriba, +z hacia delante. La cabeza del pez queda a su izquierda. Sin gráficos.
import { curve } from '../fishing/view/curve.js';
import { LOOKS } from '../fishing/view/fishLooks.js';
import { TOO_BIG } from '../fishing/settings.js';
import { clamp, smooth } from './deck.js';
import { STAGE } from './wire.js';

const ARMS = 0.78; // m: lo más separadas que van las manos

export const SHOW = 10;           // s enseñándolo
export const RELEASE = { turn: 0.55, water: 2.5, go: 4.6, end: 6.1 }; // s desde que se oprime
const LIFT = { grab: 1.5, end: 3.7 };                                 // coger uno grande del agua
export const isBig = (length) => length > TOO_BIG;
export const takeTime = (length) => (isBig(length) ? LIFT.end : 1.9);

/**
 * En qué punto está quien sostiene un pez. Solo depende del reloj, así que en todas las pantallas es igual.
 * kneel: arrodillado en la banca, 0..1 · low: el pez, del pecho (0) al agua (1) · near: del sedal (0) a las manos (1)
 * grip: cuánto agarran las manos · free: s que lleva suelto, o -1 · done: la etapa terminó.
 */
export function holdState(stage, clock, length) {
  const s = { kneel: 0, low: 0, near: 1, grip: 1, free: -1, done: false };
  if (stage === STAGE.take) {
    s.done = clock >= takeTime(length);
    if (isBig(length)) {
      s.kneel = smooth(0.1, 1, clock) * (1 - smooth(2.3, 3.4, clock));
      s.low = 1 - smooth(LIFT.grab, 3.1, clock);
      s.near = smooth(0, 1.1, clock);
      s.grip = smooth(0.45, 1.25, clock);
    } else {
      s.near = smooth(0.35, 1.5, clock);
      s.grip = smooth(0.1, 0.9, clock);
    }
  } else if (stage === STAGE.show) s.done = clock >= SHOW;
  else if (stage === STAGE.release) {
    s.kneel = smooth(0.35, 1.4, clock) * (1 - smooth(4.9, 5.9, clock));
    s.low = smooth(0.8, RELEASE.water, clock) * (1 - smooth(4.95, 5.95, clock)); // y se incorpora
    s.grip = 1 - smooth(RELEASE.go - 0.25, RELEASE.go + 0.35, clock);
    s.free = clock >= RELEASE.go ? clock - RELEASE.go : -1;
    s.done = clock >= RELEASE.end;
  }
  return s;
}

/** id: especie · length: talla real en metros. */
export function holdFor(id, length, arms = ARMS) {
  const look = LOOKS[id];
  const { bottom, top } = look;
  const under = curve(bottom);
  const over = curve(top);
  const big = smooth(0.55, 2, length);
  const front = look.lip > 0.1 ? 0.36 : 0.32;                                // vientre, tras las aletas del pecho
  const tail = Math.min(look.lip > 0.1 ? 0.84 : 0.82, front + arms / length); // junto a la cola, o hasta donde den los brazos
  const middle = (front + tail) / 2;
  const at = (s) => (middle - s) * length; // x de ese punto del pez
  const thick = look.width * length;
  return {
    big, middle,
    wide: thick, // medio grosor
    /** Extremo más lejano al cuerpo, en metros. */
    reach: Math.max(middle, 1.06 - middle) * length,
    /** Centro de la malla (s = 0.5) respecto al punto medio entre las manos. */
    offset: at(0.5),
    /** Altura y distancia al pecho del eje del pez. */
    chest: [1.24 - 0.13 * big, clamp(0.36 - 0.05 * big, 0.17 + thick, 0.45)],
    tilt: 0.16 - 0.12 * big, // la cabeza, algo más alta
    lean: -0.05 - 0.13 * big, // el peso se compensa echándose atrás
    hands: [ // izquierda bajo la parte delantera, derecha junto a la cola
      { x: at(front), y: -under(front) * length, tall: (under(front) + over(front)) * length },
      { x: at(tail), y: -under(tail) * length, tall: (under(tail) + over(tail)) * length },
    ],
  };
}

/** Sacudidas del pez en brazos: 0 quieto .. 1. clock: s que lleva fuera · seed: distinto para cada pez. */
export function shakeAt(clock, seed) {
  const beat = Math.sin(clock * 0.83 + seed * 1.7) + 0.6 * Math.sin(clock * 1.9 + seed);
  return smooth(1.05, 1.4, beat) * Math.max(0.35, Math.exp(-clock / 45));
}
/** Boca y agallas: abren y cierran despacio, a la vez pero con las agallas un poco después. */
export const gaspAt = (clock) => {
  const t = clock * 2.6;
  return [0.25 + 0.75 * Math.max(0, Math.sin(t)) ** 1.5, 0.2 + 0.8 * Math.max(0, Math.sin(t - 0.9)) ** 1.5];
};
