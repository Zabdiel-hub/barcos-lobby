// Dibujos de las skins del barco. Se descargan solo cuando hace falta pintar una: src/skins/wardrobe.js.
import ballenas from './ballenas.js';
import fuego from './fuego.js';
import girasoles from './girasoles.js';
import medusas from './medusas.js';

export { createLook } from './atlas.js';
export const SKINS = [ballenas, girasoles, fuego, medusas];
