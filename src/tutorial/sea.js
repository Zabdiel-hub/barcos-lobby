// El recinto cuadrado de prácticas en la forma que espera el mapa (src/chart/): agua abierta de 20 × 20 m,
// sin tierra ni lugares. El plano va en metros, con el origen en la esquina suroeste.
import { LOBBY } from '../config.js';

export function createPracticeSea(area) {
  const { size } = LOBBY;
  const relief = {
    bounds: { x: -size / 2, z: -size / 2, width: size, depth: size },
    scale: 0.001, // el plano divide entre 1000 · scale: aquí 1 división es 1 m del juego
    toWorld: (p) => p,
    shore: (x, z) => -0.4 - 1.1 * Math.max(0, area.clearance(x, z)),
    metres: () => 0,
    mud: () => 0,
    roadLine: [],
    columns: 3, rows: 3, cell: size / 2,
  };
  return {
    world: { relief, props: [], zones: [], landmarks: [], isOpen: () => true },
    map: { limits: [], expansions: [], labels: [] },
  };
}
