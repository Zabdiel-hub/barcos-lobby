// Cuándo aparece cada animal. Solo decide; no dibuja. Las horas son las del ciclo de día (0..1).
export const VISITS = {
  whale: [
    { from: 0.12, to: 0.2, chance: 0.85 },  // por la mañana, casi todos los días
    { from: 0.36, to: 0.46, chance: 0.45 }, // y algunas tardes, si no llueve
  ],
  night: { from: 0.7, to: 0.8 },
  firstNight: 2,       // la primera visita nocturna llega pronto...
  everyNights: [3, 5], // ...y después, cada 4 noches más o menos
};

/** memory: { get(clave, porDefecto), set(clave, valor) } para recordar las noches entre partidas. */
export function createSchedule(memory, random = Math.random) {
  const between = (a, b) => a + random() * (b - a);
  let last = null;
  let whales = [];
  let night = null;

  function newDay() {
    whales = VISITS.whale.filter((v) => random() < v.chance).map((v) => between(v.from, v.to));
    night = between(VISITS.night.from, VISITS.night.to);
  }

  /** Devuelve 'whale', 'crocodile', 'shark' o null. */
  return function next(time, raining) {
    if (last === null || time < last) newDay();
    const from = last === null || time < last ? time : last;
    last = time;
    const passed = (at) => from < at && time >= at;
    if (whales.some(passed) && !raining) return 'whale';
    if (!passed(night)) return null;
    const left = memory.get('nights', VISITS.firstNight) - 1;
    if (left > 0) {
      memory.set('nights', left);
      return null;
    }
    const [least, most] = VISITS.everyNights;
    memory.set('nights', least + Math.floor(random() * (most - least + 1)));
    const shark = memory.get('last', random() < 0.5 ? 0 : 1) === 0; // se turnan
    memory.set('last', shark ? 1 : 0);
    return shark ? 'shark' : 'crocodile';
  };
}
