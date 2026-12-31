// Tormenta: una de cada dos lluvias trae rayos. Decide cuándo y dónde caen; el dibujo está en
// src/visual/bolt.js y el trueno en src/audio/thunder.js.
export const STORM = {
  first: [4, 9],     // s de lluvia fuerte hasta el primer rayo
  every: [9, 17],    // s entre rayos: pocos
  near: 14, far: 70, // a qué distancia del barco caen, en unidades del juego
  soundSpeed: 42,    // unidades por segundo: lo que tarda en oírse
};
const between = ([a, b], random) => a + random() * (b - a);

/**
 * Un punto del mar donde pueda caer. clearance(x, z): distancia a la orilla, negativa en tierra.
 * heading: hacia dónde se mira (0 = -z). Delante si hay mar, para que se vea.
 */
export function pickSpot({ x, z, heading, clearance, random = Math.random }) {
  let spare = null;
  for (let i = 0; i < 40; i++) {
    const a = heading + (i < 28 ? (random() - 0.5) * 1.2 : random() * Math.PI * 2);
    const d = STORM.near + random() * (STORM.far - STORM.near);
    const [dx, dz] = [-Math.sin(a), -Math.cos(a)];
    const spot = { x: x + dx * d, z: z + dz * d, distance: d };
    if (clearance(spot.x, spot.z) < 1.5) continue; // solo en el mar, lejos de la orilla
    spare ??= spot;
    let open = true;
    for (let k = 1; k < 8 && open; k++) open = clearance(x + (dx * d * k) / 8, z + (dz * d * k) / 8) > 0;
    if (open) return spot; // sin tierra por medio
  }
  return spare;
}

/** spot(): dónde cae, o null · strike(spot): cae. */
export function createStorm({ spot, strike, prepare = () => {}, always = false, random = Math.random }) {
  let raining = false;
  let stormy = random() < 0.5; // la primera, al azar; luego, una sí y otra no
  let wait = 0;
  return {
    get stormy() { return raining && (stormy || always); },
    update(dt, rain) {
      if (!raining && rain > 0.05) {
        raining = true;
        stormy = !stormy;
        wait = between(STORM.first, random);
        if (stormy || always) prepare();
      } else if (raining && rain < 0.01) raining = false;
      if (!this.stormy || rain < 0.5) return;
      wait -= dt;
      if (wait > 0) return;
      const at = spot();
      wait = at ? between(STORM.every, random) : 1;
      if (at) strike(at);
    },
  };
}
