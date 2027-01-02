// Misión de los camarógrafos: datos, cuenta y pasos; no dibuja nada.
import { BURN, PRICE } from '../economy/prices.js'; // 0.8 litros por km y ₡700 por litro: los mismos de todo el juego

// Puntos del plano cartesiano del mapa, en km: [X, Y].
export const PICKUP = [2.68, 6.42]; // donde se recogen y adonde se vuelve
export const ISLAND = [5.6, 2.35];  // junto a la isla Pelícano
export const FARE = 1000;           // colones por km recorrido
export const SHOOT = 60;            // s tomando fotos
const LEEWAY = 35;                  // ₡ de margen: quien no redondea la distancia también acierta

/** Kilómetros de ida, en línea recta y con un decimal: así se pide la cuenta. */
export const oneWay = (from = PICKUP, to = ISLAND) => Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) * 10) / 10;

/** Lo que se cobra por ir y volver: gasolina más traslado, en colones. */
export function fare({ km = oneWay(), burn = BURN, fuel = PRICE, rate = FARE } = {}) {
  return Math.round(2 * km * burn * fuel + 2 * km * rate);
}
export const isFare = (amount) => Math.abs(amount - fare()) <= LEEWAY;

const STEPS = ['offer', 'meet', 'quote', 'ride', 'home', 'done'];

/** state: { step }, guardado en el perfil. Cada paso solo se puede dar en su orden. */
export function createTrip({ state, save }) {
  if (!STEPS.includes(state.step)) state.step = 'offer';
  const go = (from, to) => () => {
    if (state.step !== from) return false;
    state.step = to;
    save();
    return true;
  };
  return {
    get step() { return state.step; },
    get active() { return state.step !== 'offer' && state.step !== 'done'; },
    get aboard() { return state.step === 'ride' || state.step === 'home'; },
    accept: go('offer', 'meet'),
    explained: go('meet', 'quote'),
    /** ¿Es ese el precio? Si lo es, suben al bote. */
    answer: (amount) => state.step === 'quote' && isFare(amount) && go('quote', 'ride')(),
    shot: go('ride', 'home'),
    finish: go('home', 'done'),
  };
}
