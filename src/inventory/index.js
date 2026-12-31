// Inventario: el personaje a la izquierda y la tienda a la derecha. Aquí se compran y se cambian las cañas y las skins
// del barco. Vale en todos los modos. Al personaje lo dibuja src/visual/stage.js en la ventana de aquí.
import { CAPTAINS } from '../captain/looks.js';
import { colones } from '../format.js';
import { icon, setIcon } from '../icons.js';
import { RARITY } from '../economy/rarity.js';
import { STATS } from '../rods/list.js';
import { BOATS, GEAR, RODS } from './gear.js';
import { drawPortrait, drawRod } from './portraits.js';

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
/** Atributos de una caña: barras de 1 a 10. */
function bars(stats) {
  const list = make('dl', 'stats');
  for (const [key, label] of Object.entries(STATS)) {
    const bar = make('dd');
    bar.style.setProperty('--value', stats[key] / 10);
    bar.append(make('span', '', stats[key]));
    list.append(make('dt', '', label), bar);
  }
  return list;
}

/**
 * canOpen(): si ahora se puede abrir · view(): la capa visual, cuando ya está cargada · onSkin(), onRod(): cambió la skin o la caña en uso
 * coins(): sonido de pagar · note(): aviso sobre la skin, o '' · wardrobe: src/skins/wardrobe.js
 */
export function createInventory({ panel, opener, profile, view, canOpen, wardrobe, onSkin, onRod, coins, note }) {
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
  const poles = make('ul', 'skins');
  const word = make('p', 'note');
  word.setAttribute('aria-live', 'polite');
  const rodPage = make('section');
  rodPage.append(poles);
  const boatPage = make('section');
  boatPage.append(word, skins, make('h3', '', 'Farol'), gear);
  const tabs = make('div', 'tabs');
  tabs.setAttribute('role', 'tablist');
  const pages = [['Cañas', rodPage], ['Barco', boatPage]].map(([label, page], i) => {
    const tab = make('button', '', label);
    tab.type = 'button';
    tab.id = `inventory-tab-${i}`;
    tab.setAttribute('role', 'tab');
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => turn(i));
    tabs.append(tab);
    return { tab, page };
  });
  let shown = 0;
  function turn(i) {
    shown = i;
    pages.forEach(({ tab, page }, k) => {
      tab.setAttribute('aria-selected', String(k === i));
      page.hidden = k !== i;
    });
    shelf.scrollTop = 0;
    draw();
  }
  shelf.append(rodPage, boatPage);
  const shop = make('div', 'shop');
  shop.append(tabs, shelf);
  panel.append(head, who, shop);

  // Lo que se compra. owned, worn, wear y pay: cómo lo guarda el perfil.
  const KINDS = {
    boat: { list: skins, owned: (id) => profile.owns(id), worn: () => profile.skin, wear: (id) => { profile.skin = id; }, pay: profile.buySkin, changed: onSkin },
    rod: { list: poles, owned: (id) => profile.ownsRod(id), worn: () => profile.rod, wear: (id) => { profile.rod = id; }, pay: profile.buyRod, changed: onRod },
  };
  let asking = null; // artículo que espera la confirmación de compra
  let timer = 0;
  const goods = [...RODS.map((boat) => ['rod', boat]), ...BOATS.map((boat) => ['boat', boat])].map(([type, boat]) => {
    const kind = KINDS[type];
    const { item, canvas, words } = card('', boat);
    if (boat.rarity) {
      item.dataset.rarity = boat.rarity;
      words.prepend(make('span', 'rarity', RARITY[boat.rarity].name));
    }
    if (boat.perk) words.append(make('p', 'perk', boat.perk));
    if (boat.stats) words.append(bars(boat.stats));
    const button = make('button', 'act');
    button.type = 'button';
    const lack = make('span', 'lack');
    words.append(button, lack);
    kind.list.append(item);
    button.addEventListener('click', () => (kind.owned(boat.id) ? use(kind, boat) : buy(kind, boat)));
    return { type, kind, boat, item, canvas, button, lack, drawn: false };
  });
  const things = GEAR.map((thing) => {
    const { item, canvas, words } = card(thing.kind, thing);
    words.append(make('span', 'using', 'En uso'));
    gear.append(item);
    return { slot: thing.slot, canvas };
  });

  function use(kind, boat) {
    if (kind.worn() === boat.id) return;
    kind.wear(boat.id);
    show();
    kind.changed();
  }
  /** Son muchos peces de ahorro: se confirma con una segunda pulsación. */
  function buy(kind, boat) {
    if (boat.price > profile.wallet.coins) return;
    clearTimeout(timer);
    if (asking !== boat) {
      asking = boat;
      timer = setTimeout(() => { asking = null; show(); }, SURE);
    } else {
      asking = null;
      if (kind.pay(boat.id, boat.price)) coins();
    }
    show();
  }
  function show() {
    const wallet = profile.wallet.coins;
    money.textContent = colones(wallet);
    money.setAttribute('aria-label', `Tienes ${colones(wallet)}`);
    word.textContent = note();
    for (const { kind, boat, item, button, lack } of goods) {
      const owned = kind.owned(boat.id);
      const worn = kind.worn() === boat.id;
      const short = boat.price - wallet;
      item.classList.toggle('locked', !owned);
      item.classList.toggle('worn', worn);
      const sure = asking === boat && !owned;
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

  let busy = false;
  let lampDrawn = false;
  /** Los retratos se hacen de uno en uno, solo los de la pestaña abierta: cada artículo se pinta, se fotografía y se suelta. */
  async function draw() {
    if (busy) return;
    busy = true;
    const spent = [];
    const skipped = new Set();
    const next = () => goods.find((g) => !g.drawn && !skipped.has(g) && g.type === (shown ? 'boat' : 'rod'));
    if (!lampDrawn) for (const { slot, canvas } of things) drawPortrait(view(), slot, canvas);
    lampDrawn = true;
    for (let one = next(); one && !panel.hidden; one = next()) {
      const { type, boat, canvas, item } = one;
      try {
        await new Promise((done) => setTimeout(done, 30)); // entre uno y otro, el juego dibuja
        if (type === 'rod') {
          if (boat.id) spent.push(drawRod(view(), boat.id, canvas));
          else drawPortrait(view(), 'rod', canvas);
        } else {
          const look = boat.id ? await wardrobe.sample(boat.id) : null;
          drawPortrait(view(), 'boat', canvas, look);
          look?.dispose();
        }
        one.drawn = true;
        item.classList.add('ready');
      } catch { skipped.add(one); } // sin conexión: se intenta otra vez al volver a abrir
    }
    for (const free of spent) free();
    busy = false;
  }
  function open() {
    if (!panel.hidden || !view() || !canOpen()) return;
    opener.blur();
    name.textContent = CAPTAINS[profile.captain].name;
    asking = null;
    show();
    panel.hidden = false;
    document.body.classList.add('packing');
    turn(shown);
    shut.focus({ preventScroll: true });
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
