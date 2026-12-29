// Dónde vive cada animal, según el relieve. Distancias en unidades del juego (1 = 22 m reales).
export const HABITAT = {
  mangrove: 8,     // el cocodrilo sale si hay manglar a menos de esto del barco: unos 180 m
  deep: 10,        // el tiburón, a más de esto de cualquier orilla: unos 220 m
  whaleBank: 24,   // la ballena, solo alrededor del Banco de la boca, a menos de unos 530 m de su centro...
  whaleShore: 8,   // ...a más de unos 180 m de la costa...
  whaleHouses: 25, // ...y a más de unos 550 m de las casas y los muelles
};

/** shore(x, z): distancia a la orilla, negativa en el agua · mud(x, z): 0..1, manglar · people: [[x, z], ...] · bank: { x, z } del Banco de la boca */
export function createHabitat({ shore, mud, people, bank }) {
  /** Manglar más cercano: { angle, distance } desde el punto, o null si no hay. */
  function mangrove(x, z, reach = HABITAT.mangrove) {
    for (let d = 1; d <= reach; d++) for (let i = 0; i < 20; i++) {
      const angle = (i * Math.PI) / 10;
      if (mud(x + Math.sin(angle) * d, z + Math.cos(angle) * d) > 0.5) return { angle, distance: d };
    }
    return null;
  }
  const deep = (x, z) => shore(x, z) < -HABITAT.deep;
  return {
    mangrove,
    deep,
    whale: (x, z) => (!bank || Math.hypot(bank.x - x, bank.z - z) < HABITAT.whaleBank) && shore(x, z) < -HABITAT.whaleShore && people.every(([px, pz]) => Math.hypot(px - x, pz - z) > HABITAT.whaleHouses),
    /** Depredador que puede rondar un barco en ese punto. */
    hunterAt: (x, z) => (mangrove(x, z) ? 'crocodile' : deep(x, z) ? 'shark' : null),
    /** ¿Puede ese animal estar ahí? El margen evita que se vaya por rozar el borde. */
    suits: (kind, x, z) => (kind === 'crocodile' ? Boolean(mangrove(x, z, HABITAT.mangrove + 3)) : shore(x, z) < -HABITAT.deep + 2),
  };
}
