// Propuestas de skins del barco. El juego todavía no las usa ni descarga: para ponerle una al barco,
// view.wearSkin(createLook(SKINS[0])); para volver al de siempre, view.wearSkin(null).
import fuego from './fuego.js';
import girasoles from './girasoles.js';
import jaguar from './jaguar.js';
import medusas from './medusas.js';

export { createLook } from './atlas.js';
export const SKINS = [girasoles, fuego, jaguar, medusas];
