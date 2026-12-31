// Inventario: el personaje a la izquierda y sus cosas a la derecha. Aquí se compran y se cambian las skins
// del barco. Vale en todos los modos. Al personaje lo dibuja src/visual/stage.js en la ventana de aquí.
import { CAPTAINS } from '../captain/looks.js';
import { colones } from '../format.js';
import { icon, setIcon } from '../icons.js';
import { BOATS, GEAR } from './gear.js';
import { drawPortrait } from './portraits.js';

const SURE = 5000; // ms para confirmar una compra

const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};
function card(kind, { name, about }) {
  const item = make('li');
  const canvas = make('canvas');
  canvas.width = 480;
  canvas.height = 270;
  canvas.setAttribute('aria-hidden', 'true');
  const words = make('div', 'words');
  if (kind) words.append(make('span', 'kind', kind));
  words.append(make('strong', '', name), make('p', '', about));
  item.append(canvas, words);
  return { item, canvas, words };
}

/**
 * canOpen(): si ahora se puede abrir · view(): la capa visual, cuando ya está cargada · onSkin(): cambió la skin en uso
 * coins(): sonido de pagar · note(): aviso sobre la skin, o '' · wardrobe: src/skins/wardrobe.js
 */
export function createInventory({ panel, opener, profile, view, canOpen, wardrobe, onSkin, coins, note }) {
  setIcon(opener, 'bag', 'Inventario (I)');
  const title = make('h2', '', 'Inventario');
  title.id = 'inventory-title';
  const money = make('span', 'money');
  const shut = make('button', 'close', 'Cerrar');
  shut.type = 'button';
  const head = make('div', 'head');
  head.append(title, money, shut);
  const figure = make('div', 'figure');
  const name = make('strong', '');
  const who = make('div', 'who');
  who.append(figure, name);

  const shelf = make('div', 'shelf');
  const skins = make('ul', 'skins');
  const gear = make('ul', 'gear');
  const heading = make('h3', '', 'Skins del barco');
  const word = make('p', 'note');
  word.setAttribute('aria-live', 'polite');
  shelf.append(heading, word, skins, make('h3', '', 'Equipo'), gear);
  panel.append(head, who, shelf);

  let asking = null; // skin que espera la confirmación de compra
  let timer = 0;
  const boats = BOATS.map((boat) => {
    const { item, canvas, words } = card('', boat);
    const button = make('button', 'act');
    button.type = 'button';
    const lack = make('span', 'lack');
    words.append(button, lack);
    skins.append(item);
    button.addEventListener('click', () => (profile.owns(boat.id) ? use(boat) : buy(boat)));
    return { boat, item, canvas, button, lack };
  });
  const things = GEAR.map((thing) => {
    const { item, canvas, words } = card(thing.kind, thing);
    words.append(make('span', 'using', 'En uso'));
    gear.append(item);
    return { slot: thing.slot, canvas };
  });

  function use(boat) {
    if (profile.skin === boat.id) return;
    profile.skin = boat.id;
    show();
    onSkin();
  }
  /** Son muchos peces de ahorro: se confirma con una segunda pulsación. */
  function buy(boat) {
    if (boat.price > profile.wallet.coins) return;
    clearTimeout(timer);
    if (asking !== boat.id) {
      asking = boat.id;
      timer = setTimeout(() => { asking = null; show(); }, SURE);
    } else {
      asking = null;
      if (profile.buySkin(boat.id, boat.price)) coins();
    }
    show();
  }
  function show() {
    const wallet = profile.wallet.coins;
    money.textContent = colones(wallet);
    money.setAttribute('aria-label', `Tienes ${colones(wallet)}`);
    word.textContent = note();
    for (const { boat, item, button, lack } of boats) {
      const owned = profile.owns(boat.id);
      const worn = profile.skin === boat.id;
      const short = boat.price - wallet;
      item.classList.toggle('locked', !owned);
      item.classList.toggle('worn', worn);
      const sure = asking === boat.id && !owned;
      button.className = `act ${worn ? 'on' : owned ? 'use' : sure ? 'sure' : 'buy'}`;
      if (owned) button.textContent = worn ? 'En uso' : 'Usar';
      else {
        button.innerHTML = icon('cart');
        button.append(make('span', '', sure ? '¿Seguro? Comprar' : colones(boat.price)));
      }
      button.setAttribute('aria-label', worn ? `${boat.name}, en uso` : owned ? `Usar ${boat.name}` : `${sure ? 'Confirmar la compra de' : 'Comprar'} ${boat.name} por ${colones(boat.price)}`);
      button.setAttribute('aria-disabled', String(worn || (!owned && short > 0)));
      lack.textContent = !owned && short > 0 ? `Te faltan ${colones(short)}` : '';
    }
  }

  let drawn = false;
  /** Los retratos se hacen de uno en uno: cada skin se pinta en pequeño, se fotografía y se suelta. */
  async function draw() {
    if (drawn) return;
    drawn = true;
    for (const { slot, canvas } of things) drawPortrait(view(), slot, canvas);
    for (const { boat, canvas, item } of boats) {
      try {
        const look = boat.id ? await wardrobe.sample(boat.id) : null;
        drawPortrait(view(), 'boat', canvas, look);
        look?.dispose();
        item.classList.add('ready');
      } catch { drawn = false; } // sin conexión: se intenta otra vez al volver a abrir
    }
  }
  function open() {
    if (!panel.hidden || !view() || !canOpen()) return;
    opener.blur();
    name.textContent = CAPTAINS[profile.captain].name;
    asking = null;
    show();
    panel.hidden = false;
    document.body.classList.add('packing');
    shelf.scrollTop = 0;
    shut.focus({ preventScroll: true });
    draw();
  }
  function close() {
    if (panel.hidden) return;
    clearTimeout(timer);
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
    // Abierto, las teclas del juego no hacen nada; las de los botones de aquí las atiende el navegador.
    if (e.code !== 'Tab') e.stopImmediatePropagation();
  }, true);

  return {
    close,
    get isOpen() { return !panel.hidden; },
    windows: () => [{ id: profile.captain, element: figure, picked: true }],
  };
}
