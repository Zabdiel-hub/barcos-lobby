// Retos del pelícano. No dan monedas: el premio es que los siguientes peces pagan el doble,
// así que la gasolina sigue saliendo solo de la pesca.
import { choices } from './deal.js';
import { BURN } from './prices.js';

export const REST = 75; // s de juego hasta que se le ocurre otro reto

// kind: catch (n peces, de una especie o de cualquiera) · weight (kilos en total) · big (un pez de n kilos)
//       visit (llegar a un sitio) · measure (distancia entre dos sitios del mapa) · quiz (cuenta)
export const MISSIONS = [
  { kind: 'catch', n: 2, prize: 2, text: 'Empecemos fácil: saca 2 peces, los que sean.' },
  { kind: 'visit', place: 'playa_cacao', prize: 2, text: 'Date una vuelta hasta Playa Cacao. Está al oeste de Golfito: mira la brújula del mapa.' },
  { kind: 'catch', species: 'snapper', n: 1, prize: 3, text: 'Se me antoja un pargo rojo. Solo vive entre las raíces del manglar.' },
  { kind: 'measure', from: 'golfito', to: 'playa_cacao', prize: 3 },
  { kind: 'weight', n: 12, prize: 3, text: 'Junta 12 kilos de pescado entre todos los que saques. Ve sumando.' },
  { kind: 'quiz', prize: 2, km: 5 },
  { kind: 'catch', species: 'lookdown', n: 1, prize: 3, text: 'Tráeme un jorobado. Se esconde a la sombra de los muelles.' },
  { kind: 'visit', place: 'ensenada_norte', prize: 2, text: 'Métete hasta el manglar de la ensenada, al norte de Playa Cacao.' },
  { kind: 'catch', species: 'rooster', n: 1, prize: 3, text: 'A ver si puedes con un pez gallo. Caza pegado a las playas.' },
  { kind: 'measure', from: 'pueblo_civil_km1', to: 'san_martin_km3', prize: 3 },
  { kind: 'catch', species: 'dorado', n: 1, prize: 4, text: 'Quiero ver un dorado. Pasan por el banco de la boca, donde entra el golfo.' },
  { kind: 'big', n: 15, prize: 4, text: 'Saca un pez de 15 kilos o más. Uno solo, sin sumar.' },
  { kind: 'quiz', prize: 2, km: 12.5 },
];

const comma = (n) => String(n).replace('.', ',');
const metres = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * state: { index, step: 'offer' | 'active' | 'done' | 'rest', progress, rest }, guardado en el perfil.
 * places: { id: { name, pos: [x, z] en metros reales } } · names: { idEspecie: nombre }.
 */
export function createMissions({ state, save, places = {}, names = {}, random = Math.random }) {
  const usable = MISSIONS.filter((m) => [m.place, m.from, m.to].every((id) => !id || places[id]));
  const mission = () => usable[state.index % usable.length];
  if (!['offer', 'active', 'done', 'rest'].includes(state.step)) Object.assign(state, { index: 0, step: 'offer', progress: 0, rest: 0 });

  function advance(amount) {
    state.progress = Math.min(mission().n ?? 1, state.progress + amount);
    if (state.progress >= (mission().n ?? 1)) state.step = 'done';
    save();
    return state.step === 'done';
  }
  const active = (...kinds) => state.step === 'active' && kinds.includes(mission().kind);

  return {
    get step() { return state.step; },
    get mission() { return mission(); },
    /** ¿Tiene algo que decir? Enciende el botón. */
    get calling() { return state.step === 'offer' || state.step === 'done'; },
    get text() {
      const m = mission();
      if (m.kind === 'measure') return `Averigua en el mapa cuántos kilómetros hay en línea recta de ${places[m.from].name} a ${places[m.to].name}. Luego vuelve y me lo dices.`;
      if (m.kind === 'quiz') return `Tu motor gasta ${comma(BURN)} litros por kilómetro. ¿Cuántos litros gastas en ${comma(m.km)} km?`;
      return m.text;
    },
    /** Resumen corto para la pantalla de juego. */
    get goal() {
      if (state.step !== 'active') return '';
      const m = mission();
      const n = Math.floor(state.progress * 10) / 10;
      if (m.kind === 'catch') return `${m.species ? names[m.species] ?? m.species : 'Peces'}: ${n} de ${m.n}`;
      if (m.kind === 'weight') return `${String(n).replace('.', ',')} de ${m.n} kg`;
      if (m.kind === 'big') return `Un pez de ${m.n} kg`;
      if (m.kind === 'visit') return `Llega a ${places[m.place].name}`;
      if (m.kind === 'measure') return `${places[m.from].name} a ${places[m.to].name}: distancia`;
      return 'Responde al pelícano';
    },
    /** Pregunta de los retos que se resuelven hablando, o null. */
    question() {
      if (!active('measure', 'quiz')) return null;
      const m = mission();
      if (m.kind === 'quiz') {
        const answer = Number((m.km * BURN).toFixed(2));
        return { text: this.text, unit: 'litros', answer, options: choices(answer, [m.km, answer + 2], random) };
      }
      const real = metres(places[m.from].pos, places[m.to].pos);
      const round = (v) => Math.round(v / 100) / 10; // km con un decimal
      return { text: `¿Cuánto hay de ${places[m.from].name} a ${places[m.to].name}?`, unit: 'km', answer: round(real), options: choices(round(real), [round(real * 1.35), round(real * 0.65)], random) };
    },
    accept() {
      if (state.step !== 'offer') return;
      state.step = 'active';
      state.progress = 0;
      save();
    },
    /** Los tres devuelven true si con eso se cumple el reto. */
    caught: ({ species, weight }) => (active('catch') && (!mission().species || mission().species === species.id) && advance(1))
      || (active('weight') && advance(weight)) || (active('big') && weight >= mission().n && advance(mission().n)),
    reached: (id) => active('visit') && mission().place === id && advance(1),
    solved: () => active('measure', 'quiz') && advance(1),
    /** Entrega el premio: cuántos peces pagarán el doble. */
    collect() {
      if (state.step !== 'done') return 0;
      const { prize } = mission();
      Object.assign(state, { index: state.index + 1, step: 'rest', progress: 0, rest: REST });
      save();
      return prize;
    },
    /** Devuelve true cuando aparece un reto nuevo. */
    update(dt) {
      if (state.step !== 'rest' || (state.rest -= dt) > 0) return false;
      state.step = 'offer';
      save();
      return true;
    },
  };
}
