// Pasos del viaje del biólogo y lo que se guarda. No dibuja nada.
import { pair } from '../format.js';

// Puntos del plano cartesiano del mapa, en km: [X, Y]. El jugador solo recibe el par ordenado: no se marcan en el mapa.
export const DOCK = [4.3, 5.3]; // agua junto a su muelle: donde se recoge y donde se deja
export const DIVE_AT = [2, 5];  // donde salen las ballenas

export const PAY = 21000;   // colones por viaje
export const DIVE = 60;     // s bajo el agua

const STEPS = ['offer', 'pickup', 'ride', 'home', 'done'];
const GOALS = { pickup: `Recoge al biólogo en ${pair(DOCK)}`, ride: `Lleva al biólogo a ${pair(DIVE_AT)}`, home: `Deja al biólogo en ${pair(DOCK)}` };

/** state: { step }, guardado en el perfil: el viaje se hace una sola vez. Si el juego se cierra buceando, vuelve a empezar el buceo. */
export function createTrip({ state, save }) {
  if (state.step === 'rest') state.step = 'done'; // guardado de cuando el viaje se repetía
  if (!STEPS.includes(state.step)) state.step = 'offer';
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
    finish: go('home', 'done'),
  };
}
