// Lo que lleva puesto el jugador. Las skins del barco se compran (src/skins/list.js); de caña hay una sola
// y el farol va con la skin. Cuando haya más, bastará con añadirlos aquí y guardar en el perfil cuál se usa.
import { SKIN_PRICE, TANK } from '../economy/prices.js';
import { SKIN_LIST } from '../skins/list.js';

/** Aspectos del barco. price 0: siempre se tiene. */
export const BOATS = [
  { id: null, name: 'Panga clásica', about: `Azul y crema, con toldo. Tanque de ${TANK} litros.`, price: 0 },
  ...SKIN_LIST.map((s) => ({ ...s, price: SKIN_PRICE })),
];
export const GEAR = [
  { slot: 'rod', kind: 'Caña', name: 'Caña clásica', about: 'Grafito, mango de corcho y carrete giratorio.' },
  { slot: 'lamp', kind: 'Farol', name: 'Farol de queroseno', about: 'Su luz cambia con la skin del barco. Se enciende solo al caer la noche.' },
];
