// Los cuerpos de los que hablan. Esculpirlos tarda unos segundos, así que se hace en un hilo aparte (worker.js).
import { buildMartin } from './martin.js';
import { pack } from './pack.js';
import { buildPelican } from './pelican.js';

const BUILD = { martin: buildMartin, pelican: buildPelican };
export const sculpt = (id) => pack(BUILD[id]());
