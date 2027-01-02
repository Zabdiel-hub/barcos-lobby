// Emma, Santiago, el equipo de las boyas (src/buoys) y los camarógrafos (src/film), con ropa de trabajo. Comparten esqueleto y piezas con el biólogo.
import { dresser, tone, withFigure } from '../biologist/body.js';
import { addNeck, addShirt, addTrousers, addVest } from './clothes.js';
import { addPortraitHead } from './head.js';
import { addKit } from './kit.js';
import { addBoot, addForearm } from './limbs.js';

const FACES = {
  emma: {
    f: 1, grin: 0.6, skin: '#b67c57', SKIN: tone('#b67c57'), TAN: tone('#9a6142'), HAIR: tone('#4a2f20'), STUBBLE: tone('#2a1b14'), beard: 0, crow: 0,
    lip: '#9e4a40', ear: '#a56c4b', fold: '#7d4a34', iris: [[0.075, 0.035, 0.016], [0.03, 0.013, 0.007]], brows: ['#23160f', '#2c1c13', '#1c110c'], hat: '#c8ad7a', band: '#7c3529',
  },
  santiago: {
    f: 0, grin: 0.4, skin: '#d9a78c', SKIN: tone('#d9a78c'), TAN: tone('#c48468'), HAIR: tone('#5b4029'), STUBBLE: tone('#5a4030'), beard: 0.75, crow: 0.25,
    lip: '#b8776a', ear: '#cf957b', fold: '#a56b57', iris: [[0.1, 0.16, 0.11], [0.045, 0.06, 0.035]], brows: ['#49321f', '#573c28', '#3c2919'],
  },
  keeper: {
    f: 0, grin: 0.35, skin: '#b9825f', SKIN: tone('#b9825f'), TAN: tone('#9d6545'), HAIR: tone('#8b867d'), STUBBLE: tone('#8d877c'), beard: 1, crow: 0.9,
    lip: '#a4695a', ear: '#b27a59', fold: '#87543b', iris: [[0.075, 0.04, 0.02], [0.03, 0.015, 0.008]], brows: ['#7e786d', '#8f887b', '#6a655b'],
  },
  deckhand: {
    f: 0, grin: 0.1, skin: '#8f5f42', SKIN: tone('#8f5f42'), TAN: tone('#774a31'), HAIR: tone('#1d1512'), STUBBLE: tone('#2a1f1a'), beard: 0.35, crow: 0.1,
    lip: '#85503f', ear: '#87573c', fold: '#643d29', iris: [[0.06, 0.03, 0.015], [0.025, 0.012, 0.006]], brows: ['#1c1410', '#261b15', '#15100c'],
  },
  engineer: {
    f: 1, grin: 0.1, skin: '#c99a78', SKIN: tone('#c99a78'), TAN: tone('#b27857'), HAIR: tone('#4a2c1c'), STUBBLE: tone('#4a2c1c'), beard: 0, crow: 0.15,
    lip: '#ad6656', ear: '#c18f6e', fold: '#94614a', iris: [[0.09, 0.07, 0.03], [0.04, 0.028, 0.012]], brows: ['#3c2417', '#4a2e1e', '#2f1c12'], hat: '#d9d3c2', band: '#d06a28',
  },
  oscar: {
    f: 0, grin: 0.95, skin: '#a8714f', SKIN: tone('#a8714f'), TAN: tone('#8c573a'), HAIR: tone('#231a15'), STUBBLE: tone('#2b201a'), beard: 1, crow: 0.3,
    lip: '#965a4a', ear: '#9d6848', fold: '#77482f', iris: [[0.07, 0.035, 0.018], [0.028, 0.013, 0.007]], brows: ['#211812', '#2c2019', '#18110d'],
  },
  lucia: {
    f: 1, grin: 0.95, skin: '#cf9f7d', SKIN: tone('#cf9f7d'), TAN: tone('#b77d5b'), HAIR: tone('#2c1c15'), STUBBLE: tone('#2c1c15'), beard: 0, crow: 0.1,
    lip: '#b0604f', ear: '#c59372', fold: '#98644b', iris: [[0.07, 0.05, 0.025], [0.03, 0.02, 0.01]], brows: ['#2a1b14', '#35241b', '#20140e'], hat: '#8f8a63', band: '#4b4a35',
  },
};
const LOOK = {
  emma: { tuck: [1.06, 1.12], shirt: '#d8ccb2', striped: true, seam: '#b3a386', trousers: '#b98a2f', trouserSeam: '#8f6820', boot: '#d5d0c2', sole: '#8d877a' },
  santiago: { tuck: [1.0, 1.025], cap: ['#d9d1bd', '#38505c', '#2f434d'], shirt: '#5f8797', seam: '#45656f', trousers: '#6b6250', trouserSeam: '#4f4839', boot: '#23272a', sole: '#3a3a38' },
  keeper: { tuck: [1.0, 1.025], shirt: '#d8d2c0', seam: '#b3ac98', trousers: '#33414f', trouserSeam: '#25303b', boot: '#2a2723', sole: '#4a453d', vest: '#cf5f1f', pockets: ['#d97232', '#b04f18'], cap: ['#24415c', '#1c3349', '#172a3c'] },
  deckhand: { tuck: [1.0, 1.025], shirt: '#4f5d63', seam: '#3c474c', trousers: '#7a6d55', trouserSeam: '#5d523f', boot: '#23272a', sole: '#3a3a38', vest: '#cf5f1f', pockets: ['#d97232', '#b04f18'], cap: ['#c9c2ae', '#7b3b2a', '#6a3022'] },
  oscar: { tuck: [1.0, 1.025], shirt: '#8c9a86', seam: '#6d7a69', trousers: '#5a5444', trouserSeam: '#423d31', boot: '#4a3c2c', sole: '#2c2722', vest: '#b39a68', pockets: ['#bfa775', '#9a8353'], cap: ['#5b6a4a', '#47543a', '#3b4630'], capBack: true, kit: { pack: ['#46534f', '#232a29', '#2c3332'], headphones: true, watch: '#2a2c2e', pouch: '#3a3d38', laces: true } },
  lucia: { tuck: [1.0, 1.025], bib: false, shirt: '#7fa3a0', seam: '#5b7f7d', trousers: '#8a7a58', trouserSeam: '#67593d', boot: '#6b4a2e', sole: '#332a20', kit: { scarf: '#b4472f', satchel: ['#6c6a4c', '#70431f'], watch: '#7a4a28', laces: true } },
  engineer: { tuck: [1.06, 1.12], shirt: '#e0dccd', striped: true, seam: '#b9b4a2', trousers: '#c65f22', trouserSeam: '#96430f', boot: '#d5d0c2', sole: '#8d877a' },
};

/** coarse: tamaño de la malla. 1 para verla de cerca; más, para el barco, donde se ve pequeña. */
function build(id, open, coarse) {
  const { put, build: finish } = dresser();
  const face = FACES[id];
  const L = LOOK[id];
  const slim = face.f > 0 ? 1 : 0;
  addPortraitHead(put, face, L.cap, coarse, L.capBack);
  addNeck(put, face, slim, coarse);
  addShirt(put, L, slim, coarse);
  for (const s of [-1, 1]) {
    addForearm(put, s, face, slim, s < 0 && !open, coarse); // la derecha empuña el timón
    addBoot(put, s, L.boot, L.sole, coarse);
  }
  addTrousers(put, L, slim, L.bib ?? Boolean(slim), coarse);
  if (!slim) addVest(put, L, coarse);
  if (L.kit) addKit(put, L.kit, coarse);
  return finish();
}

const made = new Map();
/** La malla se crea la primera vez que alguien la lleva y se comparte entre barcos. */
export function captainBody(id, open = false, close = false) { // open: con la mano derecha abierta · close: para verlo de cerca
  const key = `${id} ${open} ${close}`;
  if (!made.has(key)) made.set(key, withFigure(FACES[id].f > 0 ? 1 : 0, () => build(id, open, close ? 1.12 : 1.45)));
  return made.get(key);
}
