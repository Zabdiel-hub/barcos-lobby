// Perfil del jugador: qué especies ha pescado y sus récords. Se guarda en este navegador.
import { captainId } from '../captain/looks.js';
import { COLONES, TANK } from '../economy/prices.js';
import { SPECIES } from '../fishing/species.js';
import { rodId } from '../rods/list.js';
import { skinId } from '../skins/list.js';

const KEY = 'pesca.perfil';
const UNIT = 'colones'; // sin esta marca, el dinero guardado está en las monedas de antes
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** storage: como localStorage. Si no se puede usar, el perfil dura lo que la partida. */
export function createProfile(storage) {
  const data = { species: {}, wild: {}, wallet: { coins: 0, earned: 0, fuel: TANK, bonus: 0, unit: UNIT }, mission: {}, guest: {}, job: {}, film: {}, wins: 0, captain: captainId(), skins: [], skin: null, rods: [], rod: null };
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    // Se copia dato a dato: un guardado estropeado o antiguo no debe impedir jugar.
    for (const { id } of SPECIES) {
      const s = saved?.species?.[id];
      if (s && count(s.count)) data.species[id] = { count: Math.floor(s.count), weight: count(s.weight), length: count(s.length), first: count(s.first) };
    }
    for (const [k, v] of Object.entries(saved?.wild ?? {})) if (Number.isFinite(v)) data.wild[k] = v;
    const { wallet, mission, guest } = saved ?? {};
    if (wallet) {
      for (const key of ['coins', 'earned', 'bonus']) data.wallet[key] = Math.floor(count(wallet[key]));
      if (wallet.unit !== UNIT) for (const key of ['coins', 'earned']) data.wallet[key] *= COLONES;
      if (Number.isFinite(wallet.fuel)) data.wallet.fuel = Math.min(TANK, Math.max(0, wallet.fuel));
    }
    if (mission) data.mission = { index: Math.floor(count(mission.index)), step: String(mission.step), progress: count(mission.progress), rest: count(mission.rest) };
    data.captain = captainId(saved?.captain);
    if (Array.isArray(saved?.skins)) data.skins = [...new Set(saved.skins.map(skinId).filter(Boolean))];
    if (data.skins.includes(saved?.skin)) data.skin = saved.skin;
    if (Array.isArray(saved?.rods)) data.rods = [...new Set(saved.rods.map(rodId).filter(Boolean))];
    if (data.rods.includes(saved?.rod)) data.rod = saved.rod;
    data.wins = Math.floor(count(saved?.wins));
    if (saved?.job) data.job = { step: String(saved.job.step) };
    if (saved?.film) data.film = { step: String(saved.film.step) };
    if (guest) data.guest = { step: String(guest.step) };
  } catch { /* sin guardado previo */ }

  const save = () => {
    try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* sin almacenamiento */ }
  };

  return {
    total: SPECIES.length,
    get caught() { return Object.keys(data.species).length; },
    get fish() { return Object.values(data.species).reduce((sum, s) => sum + s.count, 0); },
    /** Ficha que ven los demás en una sala. */
    card() {
      const [best, top] = Object.entries(data.species).sort((a, b) => b[1].weight - a[1].weight)[0] ?? [];
      return { species: this.caught, fish: this.fish, best: best ?? null, weight: top?.weight ?? 0, wins: data.wins, captain: data.captain, skin: data.skin, rod: data.rod };
    },
    /** Personaje elegido: src/captain/looks.js. */
    get captain() { return data.captain; },
    set captain(id) {
      data.captain = captainId(id);
      save();
    },
    /** Skin que lleva el barco, o null: la panga clásica. Solo se puede usar una comprada. */
    get skin() { return data.skin; },
    set skin(id) {
      if (id !== null && !data.skins.includes(id)) return;
      data.skin = id;
      save();
    },
    owns: (id) => id === null || data.skins.includes(id),
    /** Compra una skin. Devuelve false si no alcanza el dinero o ya la tenía. */
    buySkin(id, price) {
      if (!skinId(id) || data.skins.includes(id) || price > data.wallet.coins) return false;
      data.wallet.coins -= price;
      data.skins.push(id);
      save();
      return true;
    },
    /** Caña en uso, o null: la clásica. */
    get rod() { return data.rod; },
    set rod(id) {
      if (id !== null && !data.rods.includes(id)) return;
      data.rod = id;
      save();
    },
    ownsRod: (id) => id === null || data.rods.includes(id),
    /** Compra una caña, como buySkin. */
    buyRod(id, price) {
      if (!rodId(id) || data.rods.includes(id) || price > data.wallet.coins) return false;
      data.wallet.coins -= price;
      data.rods.push(id);
      save();
      return true;
    },
    /** Carrera ganada contra otros. */
    win() {
      data.wins++;
      save();
    },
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
    /** Colones, litros y peces que aún pagan doble. */
    wallet: {
      get coins() { return data.wallet.coins; },
      get fuel() { return data.wallet.fuel; },
      get bonus() { return data.wallet.bonus; },
      /** Cobra un pez. Devuelve lo que se ha pagado por él. */
      earn(coins) {
        const paid = data.wallet.bonus > 0 ? coins * 2 : coins;
        data.wallet.bonus = Math.max(0, data.wallet.bonus - 1);
        data.wallet.coins += paid;
        data.wallet.earned += paid;
        save();
        return paid;
      },
      /** Pago por un encargo: no gasta el pago doble de los peces. */
      tip(coins) {
        data.wallet.coins += coins;
        data.wallet.earned += coins;
        save();
      },
      /** Compra gasolina. Devuelve false si no alcanza. */
      buyFuel(litres, coins) {
        if (coins > data.wallet.coins) return false;
        data.wallet.coins -= coins;
        data.wallet.fuel = Math.min(TANK, data.wallet.fuel + litres);
        save();
        return true;
      },
      addBonus(fish) {
        data.wallet.bonus += fish;
        save();
      },
      /** Sin guardar: se llama en cada fotograma. */
      burn(litres) { data.wallet.fuel = Math.max(0, data.wallet.fuel - litres); },
    },
    mission: data.mission,
    /** Viaje del biólogo: src/biologist/trip.js. */
    guest: data.guest,
    /** Misión de la boya: src/buoys/job.js. */
    job: data.job,
    /** Misión de los camarógrafos: src/film/trip.js. */
    film: data.film,
    save,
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
