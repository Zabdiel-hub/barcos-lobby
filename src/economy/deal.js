// Regateo de la gasolina: una rebaja a cambio de una cuenta bien hecha.
import { colones } from '../format.js';
import { PRICE } from './prices.js';

const FRACTIONS = [
  [0.25, 'la cuarta parte', 'el 25 %'],
  [0.2, 'la quinta parte', 'el 20 %'],
  [0.1, 'la décima parte', 'el 10 %'],
];

/** Tres respuestas distintas y desordenadas, con la buena dentro. near: errores típicos · step: separación de las de relleno. */
export function choices(answer, near, random = Math.random, step = 1) {
  const list = [answer];
  for (const n of [...near, answer + step, answer - step, answer + 2 * step, answer + 3 * step]) if (list.length < 3 && n > 0 && !list.includes(n)) list.push(n);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Cantidades que se ofrecen: las que caben en el tanque y se pueden pagar. */
export function amounts(room, coins) {
  const most = Math.min(Math.floor(room), Math.floor(coins / PRICE));
  return [...new Set([5, 10, most])].filter((n) => n > 0 && n <= most).sort((a, b) => a - b);
}

/** Rebaja para `litres` litros: { text, answer (lo que se paga si se acierta), full, options }. */
export function haggle(litres, random = Math.random) {
  const full = litres * PRICE;
  const exact = FRACTIONS.filter(([f]) => Number.isInteger(Number((full * f).toFixed(6))));
  if (exact.length && random() < 0.65) {
    const [part, words, percent] = exact[Math.floor(random() * exact.length)];
    const off = Math.round(full * part);
    const text = `${litres} litros a ${colones(PRICE)} son ${colones(full)}. Te rebajo ${random() < 0.5 ? words : percent}. ¿Cuánto me pagas?`;
    return { text, full, answer: full - off, options: choices(full - off, [off, full - off - 100, full - 100], random, 100) };
  }
  const off = 50 * Math.max(1, Math.floor((full / 50) * (0.1 + 0.15 * random())));
  const text = `Cada litro vale ${colones(PRICE)}. Te llevas ${litres} y te rebajo ${colones(off)} en total. ¿Cuánto me pagas?`;
  return { text, full, answer: full - off, options: choices(full - off, [full + off, full - 2 * off, full - off + 200], random, 100) };
}
