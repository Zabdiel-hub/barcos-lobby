// Lo que cada caña cambia al pescar. Lógica pura: FishingSystem lo consulta; 1 = igual que la clásica.
import { TOO_BIG } from '../fishing/settings.js';
import { ROD_LIST } from './list.js';

const NEUTRAL = { force: 5, cast: 5, reel: 5, bite: 5 };
const BILLFISH = ['sailfish', 'blueMarlin', 'blackMarlin', 'stripedMarlin'];
const same = () => 1;

// Cualidad especial de cada una. tension(captura, tirón) · tire(captura) · react(¿noche?) · wait(¿manglar?): multiplican.
const PERKS = {
  bambu: { tension: (_, pull) => 1 - 0.25 * pull },
  carbono: { reel: 1.12 },
  marlin: { tire: ({ species }) => (BILLFISH.includes(species.id) ? 1.6 : 1) },
  dorado: { tension: ({ species }) => (species.jump > 0 ? 0.78 : 1) },
  vidrio: { grace: 0.9 },   // s que aguanta al límite, avisando, antes de romperse
  noche: { react: (night) => (night ? 1.4 : 1) },
  cocobolo: { wait: (mangrove) => (mangrove ? 0.6 : 1) },
  altura: { tension: ({ length }) => (length > TOO_BIG ? 0.7 : 1) },
  rompiente: { cast: 1.15 },
  manglar: { hook: 0.25 },  // clava el anzuelo en la cuarta parte de tiempo
};

/** id: el de list.js, o null para la clásica. */
export function effectsOf(id) {
  const stats = ROD_LIST.find((r) => r.id === id)?.stats ?? NEUTRAL;
  const perk = PERKS[id] ?? {};
  const k = (name) => (stats[name] - 5) / 5; // -0.8 .. 1
  const force = 1 - 0.35 * k('force');
  return {
    tension: (fish, pull) => force * (perk.tension?.(fish, pull) ?? 1),
    cast: (1 + 0.45 * k('cast')) * (perk.cast ?? 1),
    reel: (1 + 0.4 * k('reel')) * (perk.reel ?? 1),
    react: (night) => (1 + 0.45 * k('bite')) * (perk.react?.(night) ?? 1),
    tire: perk.tire ?? same,
    wait: perk.wait ?? same,
    hook: perk.hook ?? 1,
    grace: perk.grace ?? 0,
  };
}
