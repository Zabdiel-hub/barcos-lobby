// Pasos del viaje del biólogo y lo que se guarda. No dibuja nada.
import { pair } from '../format.js';

// Puntos del plano cartesiano del mapa, en km: [X, Y]. El jugador solo recibe el par ordenado: no se marcan en el mapa.
export const DOCK = [4.3, 5.3]; // agua junto a su muelle: donde se recoge y donde se deja
export const DIVE_AT = [2, 5];  // donde salen las ballenas

export const PAY = 21000;   // colones por viaje
export const DIVE = 60;     // s bajo el agua
export const REST = 240;    // s de juego hasta que vuelve a buscar bote

const STEPS = ['offer', 'pickup', 'ride', 'home', 'rest'];
const GOALS = { pickup: `Recoge al biólogo en ${pair(DOCK)}`, ride: `Lleva al biólogo a ${pair(DIVE_AT)}`, home: `Deja al biólogo en ${pair(DOCK)}` };

/** state: { step, rest }, guardado en el perfil. Si el juego se cierra buceando, vuelve a empezar el buceo. */
export function createTrip({ state, save }) {
  if (!STEPS.includes(state.step)) Object.assign(state, { step: 'offer', rest: 0 });
  /** Pasa de un paso al siguiente; fuera de orden no hace nada. */
  const go = (from, to) => () => {
    if (state.step !== from) return false;
    state.step = to;
    save();
    return true;
  };
  return {
    get step() { return state.step; },
    get goal() { return GOALS[state.step] ?? ''; },
    get aboard() { return state.step === 'ride' || state.step === 'home'; },
    accept: go('offer', 'pickup'),
    board: go('pickup', 'ride'),
    paid: go('ride', 'home'),
    finish() {
      if (state.step !== 'home') return false;
      Object.assign(state, { step: 'rest', rest: REST });
      save();
      return true;
    },
    /** Devuelve true cuando vuelve a haber misión. */
    update(dt) {
      if (state.step !== 'rest' || (state.rest -= dt) > 0) return false;
      state.step = 'offer';
      save();
      return true;
    },
  };
}
