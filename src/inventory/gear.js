// Lo que se ve en el inventario: cañas y skins del barco, que se compran, y el farol, que va con la skin.
import { TANK } from '../economy/prices.js';
import { ROD_LIST } from '../rods/list.js';
import { SKIN_LIST } from '../skins/list.js';

/** Aspectos del barco. price 0: siempre se tiene. */
export const BOATS = [
  { id: null, name: 'Panga clásica', about: `Azul y crema, con toldo. Tanque de ${TANK} litros.`, price: 0 },
  ...SKIN_LIST,
];
export const RODS = [
  { id: null, name: 'Caña clásica', about: 'Grafito, mango de corcho y carrete giratorio.', price: 0, stats: { force: 5, cast: 5, reel: 5, bite: 5 } },
  ...ROD_LIST,
];
export const GEAR = [
  { slot: 'lamp', kind: 'Farol', name: 'Farol de queroseno', about: 'Su luz cambia con la skin del barco. Se enciende solo al caer la noche.' },
];
