// ?prueba: todo desbloqueado, para ver las cañas y las skins. Ni lee ni cambia la partida guardada.
import { TANK } from '../economy/prices.js';
import { ROD_LIST } from '../rods/list.js';
import { SKIN_LIST } from '../skins/list.js';

/** Un almacén como localStorage que dura lo que la página. */
export function createTrialStorage() {
  const kept = new Map([['pesca.perfil', JSON.stringify({
    wallet: { coins: 1e6, fuel: TANK, unit: 'colones' },
    rods: ROD_LIST.map((r) => r.id),
    skins: SKIN_LIST.map((s) => s.id),
  })]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, String(value)) };
}
