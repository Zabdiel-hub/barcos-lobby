// Conversación con el pelícano o el biólogo: el que habla en grande, su nube de texto y las respuestas del jugador.
// Teclas: 1 a 4 eligen, Escape cierra. Un toque en la nube la completa de golpe.
import { SIZE } from './puppet.js';

const PACE = 42; // letras por segundo
const TICK = 0.095; // s entre sílabas

/** cast: quién puede hablar, { id: { name, puppet, voice, mirrored } }. Sin puppet, el que habla se ve en la escena y no hay dibujo. Se pueden añadir más después. */
export function createDialog({ panel, cast, sound }) {
  const make = (tag, className, parent) => {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  };
  const canvas = make('canvas', 'actor', panel);
  [canvas.width, canvas.height] = SIZE;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  const side = make('div', 'side', panel);
  const cloud = make('div', 'cloud', side);
  const name = make('strong', '', cloud);
  name.id = 'talk-name';
  // El texto entero ocupa su sitio desde el principio: la nube no crece mientras habla.
  const line = make('p', '', cloud);
  const shown = make('span', '', line);
  const rest = make('span', 'rest', line);
  const spoken = make('p', 'spoken', cloud); // para el lector de pantalla, de una vez
  spoken.setAttribute('aria-live', 'polite');
  line.setAttribute('aria-hidden', 'true');
  const answers = make('div', 'answers', side);
  let written = ''; // lo que se lleva escrito, aunque se cierre para mirar el mapa

  /** Casilla para escribir la respuesta. ask: { label, unit, facts, act(texto) } */
  function field({ label, unit, facts, act }) {
    const form = document.createElement('form');
    form.noValidate = true;
    const list = document.createElement('ul');
    list.append(...facts.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
    const row = make('div', 'row', form);
    const tag = make('label', '', row);
    tag.textContent = `${label} ${unit}`;
    const input = make('input', '', row);
    Object.assign(input, { id: 'talk-answer', type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 16, value: written });
    tag.htmlFor = input.id;
    input.addEventListener('input', () => { written = input.value; });
    const send = make('button', '', row);
    send.textContent = 'Responder';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (input.value.trim()) act(input.value);
    });
    form.prepend(list);
    return form;
  }

  let text = '';
  let at = 0;
  let tick = 0;
  let options = [];
  let speaking = Object.keys(cast)[0];

  function finish() {
    at = text.length;
    shown.textContent = text;
    rest.textContent = '';
  }
  /** options: [{ label, act }]. mood: 'talk' o 'wow' · ask: respuesta escrita, ver field(). */
  function say(message, choices, mood = 'talk', ask = null) {
    text = message;
    at = 0;
    shown.textContent = '';
    rest.textContent = message;
    spoken.textContent = message;
    options = choices;
    cast[speaking].puppet?.setPose(mood);
    answers.replaceChildren(...choices.map(({ label, act }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', act);
      return button;
    }));
    answers.classList.toggle('asking', Boolean(ask));
    if (ask) {
      answers.prepend(field(ask));
      if (matchMedia('(hover: hover)').matches) answers.querySelector('input').focus({ preventScroll: true }); // en móvil el teclado taparía la pregunta
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
  }
  cloud.addEventListener('click', finish);

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    cast[speaking].puppet?.setTalking(false);
    cast[speaking].puppet?.setPose('talk');
    document.activeElement?.blur(); // que Espacio siga siendo el freno
  }
  addEventListener('keydown', (e) => {
    if (panel.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement?.closest('#talkbox input') && e.code !== 'Escape') { // escribiendo: las cifras no eligen
      e.stopImmediatePropagation();
      return;
    }
    const pick = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.code === 'Escape' || e.code === 'KeyT') close();
    else if (pick && !e.repeat) options[pick[1] - 1]?.act();
    // Mientras se habla, las teclas del juego no hacen nada.
    const press = panel.contains(document.activeElement) && (e.code === 'Enter' || e.code === 'Space');
    if (e.code !== 'Tab' && !press) e.stopImmediatePropagation();
  }, true);

  return {
    say, close, cast,
    /** Quién habla (o habló el último). */
    get speaking() { return speaking; },
    get isOpen() { return !panel.hidden; },
    get isTalking() { return !panel.hidden && at < text.length; },
    open(who) {
      speaking = who;
      name.textContent = cast[who].name;
      panel.classList.toggle('scene', !cast[who].puppet);
      canvas.classList.toggle('mirrored', Boolean(cast[who].mirrored));
      panel.hidden = false;
    },
    update(dt) {
      if (panel.hidden) return;
      const { puppet, voice } = cast[speaking];
      const talking = at < text.length;
      puppet?.setTalking(talking);
      if (talking) {
        at = Math.min(text.length, at + PACE * dt);
        shown.textContent = text.slice(0, at);
        rest.textContent = text.slice(Math.floor(at));
        if ((tick -= dt) <= 0) {
          tick = TICK * (0.8 + 0.5 * Math.random());
          if (/\p{L}/u.test(text[Math.floor(at)] ?? '')) sound.voice(voice);
        }
      }
      if (!puppet) return;
      puppet.update(dt);
      puppet.draw();
      c.clearRect(0, 0, ...SIZE);
      c.drawImage(puppet.canvas, 0, 0);
    },
  };
}
