// Armario: carga las skins cuando alguien las lleva y libera su memoria cuando ya nadie las usa.
// Cada barco se registra con { wear(look) }; dos barcos con la misma skin comparten dibujo y malla.
import { skinId } from './list.js';

const nextFrame = () => new Promise((done) => setTimeout(done, 16)); // no requestAnimationFrame: en segundo plano no corre

/** own: tamaño del dibujo del barco propio, 0..1 · others: el de los demás. */
export function createWardrobe({ own = 1, others = 0.5 } = {}) {
  const looks = new Map();   // clave -> promesa del dibujo
  const holders = new Map(); // barco -> { key, worn }: lo que pide y lo que lleva
  const paint = async (id, scale) => {
    const { SKINS, createLook } = await import('./index.js');
    return createLook(SKINS.find((s) => s.id === id), { scale, rest: nextFrame });
  };
  function load(key, id, scale) {
    if (!looks.has(key)) {
      const look = paint(id, scale);
      looks.set(key, look);
      look.catch(() => looks.delete(key)); // sin conexión: se podrá intentar otra vez
    }
    return looks.get(key);
  }
  function tidy() {
    const used = new Set([...holders.values()].flatMap((h) => [h.key, h.worn]));
    for (const [key, look] of looks) {
      if (used.has(key)) continue;
      looks.delete(key);
      look.then((l) => l.dispose(), () => {});
    }
  }
  return {
    /** Viste un barco. id: el de src/skins/list.js, o null para la panga clásica. Devuelve si lo ha conseguido. */
    async put(boat, id, mine = false) {
      const safe = skinId(id);
      const scale = mine ? own : others;
      const key = safe && `${safe}@${scale}`;
      const holder = holders.get(boat) ?? { key: null, worn: null };
      if (holders.has(boat) && holder.key === key) return true;
      holders.set(boat, holder);
      holder.key = key;
      let look = null;
      try { if (key) look = await load(key, safe, scale); } catch {
        if (holder.key === key) holder.key = holder.worn;
        return false;
      }
      if (holders.get(boat) !== holder || holder.key !== key) { tidy(); return true; } // mientras tanto pidió otra
      boat.wear(look);
      holder.worn = key;
      tidy();
      return true;
    },
    /** El barco ya no existe. */
    drop(boat) {
      holders.delete(boat);
      tidy();
    },
    /** Dibujo pequeño y suelto para un retrato. Quien lo pide lo libera con dispose(). */
    sample: (id) => paint(id, 0.35),
  };
}
