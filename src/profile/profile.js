// Perfil del jugador: qué especies ha pescado y sus récords. Se guarda en este navegador.
import { SPECIES } from '../fishing/species.js';

const KEY = 'pesca.perfil';
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** storage: como localStorage. Si no se puede usar, el perfil dura lo que la partida. */
export function createProfile(storage) {
  let data = { species: {}, wild: {} };
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    // Se copia dato a dato: un guardado estropeado o antiguo no debe impedir jugar.
    for (const { id } of SPECIES) {
      const s = saved?.species?.[id];
      if (s && count(s.count)) data.species[id] = { count: Math.floor(s.count), weight: count(s.weight), length: count(s.length), first: count(s.first) };
    }
    for (const [k, v] of Object.entries(saved?.wild ?? {})) if (Number.isFinite(v)) data.wild[k] = v;
  } catch { /* sin guardado previo */ }

  const save = () => {
    try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* sin almacenamiento */ }
  };

  return {
    total: SPECIES.length,
    get caught() { return Object.keys(data.species).length; },
    get fish() { return Object.values(data.species).reduce((sum, s) => sum + s.count, 0); },
    /** Lo pescado de una especie, o undefined. */
    get: (id) => data.species[id],
    /** Apunta una captura. first: especie nueva (logro) · record: la más pesada de su especie. */
    record({ species, weight, length }, now = Date.now()) {
      const old = data.species[species.id];
      const first = !old;
      const record = !first && weight > old.weight;
      data.species[species.id] = {
        count: (old?.count ?? 0) + 1,
        weight: Math.max(weight, old?.weight ?? 0),
        length: Math.max(length, old?.length ?? 0),
        first: old?.first ?? now,
      };
      save();
      return { first, record, caught: this.caught, total: this.total };
    },
    /** Memoria de los animales salvajes: noches que faltan para la próxima visita. */
    wild: {
      get: (key, fallback) => data.wild[key] ?? fallback,
      set(key, value) {
        data.wild[key] = value;
        save();
      },
    },
  };
}
