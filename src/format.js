// Único formato de los números que ve el jugador: punto decimal y sin separador de miles,
// sin depender del idioma del sistema. La coma queda para separar X de Y en un par ordenado.

/** 6.5 · Redondea a `most` decimales y quita los ceros sobrantes, dejando al menos `least`. */
export function number(value, most = 6, least = 0) {
  let text = value.toFixed(most);
  if (Number(text) === 0) text = text.replace('-', '');
  const [whole, part = ''] = text.split('.');
  const kept = part.slice(0, least) + part.slice(least).replace(/0+$/, '');
  return kept ? `${whole}.${kept}` : whole;
}

/** Kilos de un pez: un decimal hasta 10 kg y ninguno por encima. */
export const kilos = (weight) => number(weight, weight < 10 ? 1 : 0);

/** Dinero: ₡700 · ₡15 000. Espacio de miles (que no se parte de línea) desde cinco cifras. */
export const colones = (n) => `₡${n < 10000 ? n : String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}`;

/** Par ordenado: (3, 6.5). El espacio es fijo: no se parte de línea. */
export const pair = ([x, y], most = 6, least = 0) => `(${number(x, most, least)},\u00a0${number(y, most, least)})`;
