// Primera misión: cambiar la batería de una boya. Datos, cuenta y pasos; no dibuja nada.
import { BURN, PRICE } from '../economy/prices.js'; // 0.8 litros por km y ₡700 por litro: los mismos de todo el juego

// Puntos del plano cartesiano del mapa, en km: [X, Y].
export const MEETING = [3, 6.5];   // donde está el equipo y adonde se vuelve
export const BUOY = [1.5, 4.5];    // la boya averiada
export const HAUL = 1000;          // colones por km recorrido
export const SWAP = 15000;         // colones por cambiar la batería
export const RATES = { burn: BURN, fuel: PRICE, haul: HAUL, swap: SWAP };

/** Lo que cuesta ir y volver en línea recta, en colones. Sale de los datos, no de dónde esté el barco. */
export function quote({ from = MEETING, to = BUOY, burn, fuel, haul, swap } = { ...RATES }) {
  const km = 2 * Math.sqrt((to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2);
  return Math.round(km * burn * fuel + km * haul + swap);
}

/** Lee lo que escribe el estudiante: con o sin ₡ y espacios. null si no es un número entero. */
export function readAmount(text) {
  const digits = text.replace(/[\s₡¢]/g, '');
  return /^\d{1,9}$/.test(digits) ? Number(digits) : null;
}

const STEPS = ['offer', 'meet', 'quote', 'carry', 'back', 'done'];

/** state: { step }, guardado en el perfil. Cada paso solo se puede dar en su orden. */
export function createJob({ state, save }) {
  if (!STEPS.includes(state.step)) state.step = 'offer';
  const go = (from, to) => () => {
    if (state.step !== from) return false;
    state.step = to;
    save();
    return true;
  };
  return {
    get step() { return state.step; },
    /** Entre que se acepta y se cobra. */
    get active() { return state.step !== 'offer' && state.step !== 'done'; },
    accept: go('offer', 'meet'),
    explained: go('meet', 'quote'),
    /** ¿Es ese el total? Si lo es, se entrega la batería. */
    answer: (amount) => state.step === 'quote' && amount === quote() && go('quote', 'carry')(),
    swapped: go('carry', 'back'),
    finish: go('back', 'done'),
  };
}
