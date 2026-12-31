// Pantalla para elegir personaje, la misma en todos los modos. Solo pregunta: quien la abre decide qué
// pasa al confirmar o al volver. Los personajes los dibuja src/visual/stage.js en las ventanas de aquí.
import { CAPTAINS, captainId } from './looks.js';

const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
};

/** last(): último personaje usado · onPick(id): el confirmado. */
export function createChooser({ panel, last, onPick }) {
  let request = null;
  let picked = captainId();
  let from = null;
  const title = make('h2', '', 'Elige tu personaje');
  title.id = 'choose-title';
  const about = make('p', 'about');
  const row = make('div', 'row');
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-labelledby', title.id);
  const note = make('p', 'note');
  note.setAttribute('role', 'status');
  const back = make('button', '', 'Volver');
  const go = make('button', 'main');
  const actions = make('div', 'actions');
  actions.append(back, go);
  const cards = Object.entries(CAPTAINS).map(([id, { name }]) => {
    const button = make('button', 'person');
    button.setAttribute('role', 'radio');
    const view = make('span', 'figure');
    button.append(view, make('strong', '', name));
    button.addEventListener('click', () => pick(id));
    row.append(button);
    return { id, button, view };
  });
  const head = make('div', 'head');
  head.append(title, about);
  panel.append(head, row, note, actions);

  function pick(id, focus = false) {
    picked = id;
    for (const c of cards) {
      const on = c.id === id;
      c.button.setAttribute('aria-checked', String(on));
      c.button.tabIndex = on ? 0 : -1;
      if (on && focus) c.button.focus({ preventScroll: true });
    }
  }
  function close() {
    if (!request) return;
    request = null;
    panel.hidden = true;
    document.body.classList.remove('choosing');
    if (from?.isConnected && !from.disabled) from.focus({ preventScroll: true }); else document.activeElement?.blur();
  }
  function goBack() {
    const { onBack } = request;
    close();
    onBack?.();
  }
  back.addEventListener('click', goBack);
  go.addEventListener('click', () => {
    const { onConfirm } = request;
    onPick(picked);
    close();
    onConfirm();
  });
  // Las teclas de aquí no manejan el barco.
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') goBack();
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step || !e.target.closest('.person')) return;
    e.preventDefault();
    pick(cards[(cards.findIndex((c) => c.id === picked) + step + cards.length) % cards.length].id, true);
  });
  panel.addEventListener('keyup', (e) => e.stopPropagation());

  return {
    get isOpen() { return Boolean(request); },
    /** action: texto del botón · about: línea bajo el título · onConfirm() · onBack() */
    open({ action, about: text = '', onConfirm, onBack }) {
      if (!request) from = document.activeElement;
      request = { onConfirm, onBack };
      go.textContent = action;
      about.textContent = text;
      this.block('');
      pick(last());
      panel.hidden = false;
      document.body.classList.add('choosing');
      pick(picked, true);
    },
    close,
    describe(text) { about.textContent = text; },
    /** Impide confirmar y dice por qué; con '' se puede otra vez. */
    block(text) {
      go.disabled = Boolean(text);
      if (note.textContent !== text) note.textContent = text;
    },
    /** Ventanas donde se dibuja cada personaje. */
    windows: () => cards.map((c) => ({ id: c.id, element: c.view, picked: c.id === picked })),
  };
}
