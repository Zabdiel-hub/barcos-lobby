// Carrera de especies: gana quien antes pesque todas. Solo reglas, sin red ni pantalla.
import { SPECIES } from '../fishing/species.js';

export const TOTAL = SPECIES.length;
export const MODES = [ // minutes: 0 = hasta que alguien las tenga todas
  { id: 'todas', name: 'Hasta tener todas', minutes: 0 },
  { id: 'diez', name: '10 minutos', minutes: 10 },
  { id: 'veinte', name: '20 minutos', minutes: 20 },
];
const KNOWN = new Set(SPECIES.map((s) => s.id));

export function createRace() {
  let players = new Map(); // id -> { species: Set, last: s de su última especie nueva }
  let mode = MODES[0];
  let state = 'idle'; // idle · running · done
  const entry = (id) => {
    if (!players.has(id)) players.set(id, { species: new Set(), last: 0 });
    return players.get(id);
  };
  return {
    get state() { return state; },
    get mode() { return mode; },
    start(modeId, ids) {
      mode = MODES.find((m) => m.id === modeId) ?? MODES[0];
      players = new Map();
      ids.forEach(entry);
      state = 'running';
    },
    stop() { state = 'idle'; },
    /** Alguien que llega con la carrera empezada. */
    join(id) { if (state === 'running') entry(id); },
    remove(id) { players.delete(id); },
    has: (id, species) => Boolean(players.get(id)?.species.has(species)),
    count: (id) => players.get(id)?.species.size ?? 0,
    /** Apunta un pez. time: s desde la salida. Devuelve true si es una especie nueva para ese jugador. */
    record(id, species, time) {
      if (state !== 'running' || !KNOWN.has(species) || !Number.isFinite(time)) return false;
      const p = entry(id);
      if (p.species.has(species)) return false;
      p.species.add(species);
      p.last = Math.max(p.last, time);
      if (p.species.size === TOTAL) state = 'done';
      return true;
    },
    /** Al entrar tarde: lo que lleva cada uno. */
    snapshot: () => [...players].map(([id, p]) => [id, [...p.species], p.last]),
    restore(list) {
      for (const [id, species, last] of Array.isArray(list) ? list : []) {
        if (typeof id !== 'string' || !Array.isArray(species)) continue;
        const p = entry(id);
        for (const s of species) if (KNOWN.has(s)) p.species.add(s);
        p.last = Math.max(p.last, Number(last) || 0);
        if (state === 'running' && p.species.size === TOTAL) state = 'done';
      }
    },
    /** s que quedan, o null si no hay límite. */
    left: (time) => (mode.minutes ? Math.max(0, mode.minutes * 60 - time) : null),
    check(time) {
      if (state === 'running' && mode.minutes && time >= mode.minutes * 60) state = 'done';
      return state === 'done';
    },
    /** Clasificación: más especies primero; a igualdad, quien llegó antes a esa cuenta. */
    ranking: () => [...players].map(([id, p]) => ({ id, count: p.species.size, last: p.last }))
      .sort((a, b) => b.count - a.count || a.last - b.last || (a.id < b.id ? -1 : 1)),
    /** Lista de peces de una zona: los que aún faltan pican más, para que nadie se atasque con los raros. */
    favour(id, list) {
      if (state !== 'running') return list;
      const mine = players.get(id)?.species;
      return list.map((s) => ({ ...s, weight: mine?.has(s.id) ? s.weight * 0.35 : Math.max(s.weight, 0.9) }));
    },
  };
}
