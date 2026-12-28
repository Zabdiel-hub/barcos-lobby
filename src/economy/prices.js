// Monedas y gasolina. Las monedas salen solo de los peces; la gasolina solo se compra al pelícano.
export const TANK = 20;            // litros
export const BURN = 5;             // litros por minuto a toda máquina
export const PRICE = 2;            // monedas por litro, antes de regatear
export const LOW = 4;              // litros: el pelícano avisa
export const ROWING = 0.16;        // fuerza del barco sin gasolina: a remo
const SCALE = 10;                  // monedas de un pez corriente

// Los que solo viven en un tipo de sitio valen más: hay que ir a buscarlos.
const SEEK = { snapper: 2.2, corvina: 1.8, lookdown: 1.8, rooster: 1.4, pompano: 1.2, yellowJack: 1.5, greatBarracuda: 1.4, yellowfin: 1.3 };

/** Lo difícil que es de sacar: rápido, fuerte, saltarín y que tarda en cansarse. */
const fight = (s) => (s.speed * s.strength * (1 + 0.6 * s.jump)) / Math.sqrt(s.tire);
/** Lo difícil que es de encontrar: cuanto menos pica, más vale. */
const rarity = (s) => (3 / s.weight) ** 0.7 * (SEEK[s.id] ?? 1);

/** Precio de un ejemplar mediano. */
export const typicalPrice = (species) => Math.max(1, Math.round(SCALE * fight(species) * rarity(species)));

/** Monedas por una captura { species, length }: el pequeño vale un 30 % menos y el enorme un 30 % más. */
export function coinsFor({ species, length }) {
  const [least, most] = species.length;
  const size = Math.min(1, Math.max(0, (length - least) / (most - least)));
  return Math.max(1, Math.round(SCALE * fight(species) * rarity(species) * (0.7 + 0.6 * size)));
}

/** Litros que gasta el motor con el acelerador en `throttle` (-1..1) durante dt segundos. */
export const burned = (throttle, dt) => (Math.abs(throttle) * BURN * dt) / 60;
