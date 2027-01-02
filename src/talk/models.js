// Los cuerpos de los que hablan y los de los camarógrafos. Esculpirlos tarda unos segundos, así que se hace en un hilo aparte (worker.js).
import { captainBody } from '../captain/body.js';
import { LEVELS } from '../visual/lean.js';
import { buildMartin } from './martin.js';
import { pack } from './pack.js';
import { buildPelican } from './pelican.js';

const BUILD = { martin: buildMartin, pelican: buildPelican };
const crew = (id) => pack(captainBody(id, true, true), LEVELS); // con las manos abiertas y a la resolución de cerca
export const sculpt = (id) => (BUILD[id] ? pack(BUILD[id]()) : crew(id));
