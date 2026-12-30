// Pasos del viaje del biólogo y lo que se guarda. No dibuja nada.
export const PAY = 21000;   // colones por viaje
export const DIVE = 60;     // s bajo el agua
export const REST = 240;    // s de juego hasta que vuelve a buscar bote

const STEPS = ['offer', 'pickup', 'ride', 'home', 'rest'];
const GOALS = { pickup: 'Biólogo: muelle del Pueblo Civil', ride: 'Lleva al biólogo al Banco de la boca', home: 'Deja al biólogo en el Pueblo Civil' };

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
