// Inventario: el personaje a la izquierda y lo que lleva en uso a la derecha. Vale en todos los modos.
// Al personaje lo dibuja src/visual/stage.js en la ventana de aquí.
import { CAPTAINS } from '../captain/looks.js';
import { setIcon } from '../icons.js';
import { inUse } from './gear.js';
import { drawPortrait } from './portraits.js';

const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

/** canOpen(): si ahora se puede abrir · view(): la capa visual, cuando ya está cargada. */
export function createInventory({ panel, opener, profile, view, canOpen }) {
  setIcon(opener, 'bag', 'Inventario (I)');
  const title = make('h2', '', 'Inventario');
  title.id = 'inventory-title';
  const shut = make('button', 'close', 'Cerrar');
  shut.type = 'button';
  const head = make('div', 'head');
  head.append(title, shut);
  const figure = make('div', 'figure');
  const name = make('strong', '');
  const who = make('div', 'who');
  who.append(figure, name);
  const list = make('ul', 'gear');
  const canvases = new Map();
  for (const { slot, kind, name: label, about } of inUse()) {
    const item = make('li');
    const canvas = make('canvas');
    canvas.width = 480;
    canvas.height = 240;
    canvas.setAttribute('aria-hidden', 'true');
    const words = make('div');
    words.append(make('span', 'kind', kind), make('strong', '', label), make('p', '', about), make('span', 'using', 'En uso'));
    item.append(canvas, words);
    list.append(item);
    canvases.set(slot, canvas);
  }
  panel.append(head, who, list);

  let drawn = false;
  function open() {
    if (!panel.hidden || !view() || !canOpen()) return;
    opener.blur();
    name.textContent = CAPTAINS[profile.captain].name;
    panel.hidden = false;
    document.body.classList.add('packing');
    list.scrollTop = 0;
    shut.focus({ preventScroll: true });
    if (drawn) return;
    drawn = true;
    for (const [slot, canvas] of canvases) drawPortrait(view(), slot, canvas);
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove('packing');
    document.activeElement?.blur(); // que Espacio siga siendo el freno
  }
  opener.addEventListener('click', open);
  shut.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    const key = e.code === 'KeyI' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (panel.hidden) {
      if (key && !e.target.closest?.('input, textarea')) open();
      return;
    }
    if (e.code === 'Escape' || key) close();
    // Abierto, las teclas del juego no hacen nada.
    if (e.code !== 'Tab' && !(document.activeElement === shut && (e.code === 'Enter' || e.code === 'Space'))) e.stopImmediatePropagation();
  }, true);

  return {
    close,
    get isOpen() { return !panel.hidden; },
    windows: () => [{ id: profile.captain, element: figure, picked: true }],
  };
}
