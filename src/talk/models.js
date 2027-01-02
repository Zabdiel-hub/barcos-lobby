// Los cuerpos de los que hablan y los de los camarógrafos. Esculpirlos tarda unos segundos, así que se hace en un hilo aparte (worker.js).
import { captainBody } from '../captain/body.js';
import { LEVELS } from '../visual/lean.js';
import { buildMartin } from './martin.js';
import { pack } from './pack.js';
import { buildPelican } from './pelican.js';
import { buildWildPelican } from '../world/pelican_wild.js';
import { sculptTree } from '../world/foliage.js';
import { sculptGarden } from '../world/garden.js';

const BUILD = { martin: buildMartin, pelican: buildPelican };
const crew = (id) => pack(captainBody(id, true, true), LEVELS); // con las manos abiertas y a la resolución de cerca
// 'wild rest adult': pelícano de la isla, con su porte y su plumaje.
const wild = ([, stance, plumage]) => pack(buildWildPelican(stance, plumage), LEVELS);
// Y las plantas de la isla: 'leaf broad', 'garden {…}'.
const PLANTS = { leaf: sculptTree, garden: (plan) => sculptGarden(JSON.parse(plan)) };
const plant = (id) => PLANTS[id.slice(0, id.indexOf(' '))]?.(id.slice(id.indexOf(' ') + 1));
export const sculpt = (id) => plant(id) ?? (BUILD[id] ? pack(BUILD[id]()) : id.startsWith('wild ') ? wild(id.split(' ')) : crew(id));
