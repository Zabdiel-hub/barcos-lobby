// Lo que lleva puesto el jugador. De momento hay un artículo de cada clase y todos van en uso;
// cuando haya más, bastará con añadirlos aquí y guardar en el perfil cuál se usa.
import { TANK } from '../economy/prices.js';

export const GEAR = [
  { slot: 'rod', kind: 'Caña', items: [{ id: 'clasica', name: 'Caña clásica', about: 'Grafito, mango de corcho y carrete giratorio.' }] },
  { slot: 'boat', kind: 'Skin del barco', items: [{ id: 'clasica', name: 'Panga clásica', about: `Azul y crema, con toldo. Tanque de ${TANK} litros.` }] },
  { slot: 'lamp', kind: 'Farol', items: [{ id: 'queroseno', name: 'Farol de queroseno', about: 'Luz cálida. Se enciende solo al caer la noche.' }] },
];

/** Artículo en uso de cada clase. chosen: { slot: id }, lo que falte es el primero. */
export const inUse = (chosen = {}) => GEAR.map(({ slot, kind, items }) => ({ slot, kind, ...(items.find((i) => i.id === chosen[slot]) ?? items[0]) }));
