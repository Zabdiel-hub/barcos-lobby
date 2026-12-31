// Pantallas del multijugador: entrar, sala, clasificación y marcador durante la partida.
import { kilos as formatKilos, number } from '../format.js';
import { setIcon } from '../icons.js';
import { CAPTAINS } from '../captain/looks.js';
import { ROD_LIST } from '../rods/list.js';
import { drawFish, H, W } from '../profile/logbook.js';
import { SPECIES } from '../fishing/species.js';
import { LOOKS } from '../fishing/view/fishLooks.js';
import { MODES, TOTAL } from './race.js';

const NAME = 'pesca.nombre';
const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
};

export function createPanel({ panel, opener, mic, people, board, count, storage, clean, onCreate, onJoin, onMode, onStart, onLeave, onMic, onRename, onMute, myCard, unlock, kinds }) {
  let from = null;
  let shown = 'lobby';
  let viewed = null; // jugador con la ficha abierta
  let last = null;
  const NEARBY = 'Hablando: te oyen los barcos cercanos. Toca para callar (V)';
  let talkLabel = NEARBY;
  const card = make('div', 'card');
  const title = make('h2');
  title.id = 'party-title';
  const shut = make('button', 'close', 'Cerrar');
  const head = make('div', 'head');
  head.append(title, shut);
  const body = make('div', 'body');
  const note = make('p', 'note');
  note.setAttribute('role', 'status');
  card.append(head, body, note);
  panel.append(card);

  const load = () => { try { return storage?.getItem(NAME) ?? ''; } catch { return ''; } };
  const save = (name) => { try { storage?.setItem(NAME, name); } catch { /* sin almacenamiento */ } };
  const invited = (new URLSearchParams(location.search).get('sala') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

  /** Inicial del jugador sobre su color. */
  function badge(name, color) {
    const node = make('b', 'badge', [...name][0]?.toUpperCase() ?? '?');
    node.style.background = color;
    node.setAttribute('aria-hidden', 'true');
    return node;
  }
  /** Ficha: lo que ha conseguido el jugador en todo su juego. */
  function about(c) {
    const box = make('div', 'about');
    const facts = make('div', 'facts');
    const kilos = formatKilos(c.weight);
    facts.append(
      make('p', '', `Pescador: ${CAPTAINS[c.captain].name}`),
      make('p', '', `Caña: ${ROD_LIST.find((r) => r.id === c.rod)?.name ?? 'clásica'}`),
      make('p', '', `Especies: ${c.species} de ${TOTAL}`),
      make('p', '', `Peces: ${number(c.fish)}`),
      make('p', '', `Carreras ganadas: ${c.wins}`),
      make('p', '', c.best ? `Mayor captura: ${SPECIES.find((s) => s.id === c.best).name}, ${kilos} kg` : 'Aún sin capturas'),
    );
    if (c.best) {
      const canvas = make('canvas');
      canvas.width = W;
      canvas.height = H;
      canvas.setAttribute('aria-hidden', 'true');
      drawFish(canvas, LOOKS[c.best], true);
      box.append(canvas);
    }
    box.append(facts);
    return box;
  }

  // ---------- Entrar ----------
  const name = Object.assign(make('input'), { maxLength: 14, autocomplete: 'nickname', value: load(), placeholder: 'Capi', id: 'party-name' });
  const codeBox = Object.assign(make('input', 'code'), { maxLength: 5, autocomplete: 'off', spellcheck: false, value: invited, placeholder: 'CÓDIGO', id: 'party-code' });
  codeBox.setAttribute('autocapitalize', 'characters');
  const label = (text, input) => {
    const l = make('label', '', text);
    l.htmlFor = input.id;
    return l;
  };
  const create = make('button', 'main', 'Crear sala');
  const join = make('button', 'main', 'Unirme');
  const form = make('div', 'enter');
  const joinRow = make('div', 'join');
  joinRow.append(codeBox, join);
  const mineBox = make('div');
  let kind = kinds[0].id;
  const kindBox = make('div', 'modes kinds');
  kindBox.setAttribute('role', 'group');
  kindBox.setAttribute('aria-label', 'Modo de juego');
  for (const k of kinds) {
    const b = make('button', '', k.name);
    b.append(make('small', '', k.id === 'bote' ? 'De 2 a 4 en una sola panga' : 'Hasta 8, cada uno en su barco'));
    b.addEventListener('click', () => {
      kind = k.id;
      for (const other of kindBox.children) other.setAttribute('aria-pressed', String(other === b));
    });
    b.setAttribute('aria-pressed', String(k.id === kind));
    kindBox.append(b);
  }
  form.append(label('Tu nombre', name), name, mineBox, kindBox, create, label('¿Te pasaron un código?', codeBox), joinRow);

  const typed = () => codeBox.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  codeBox.addEventListener('input', () => { codeBox.value = typed(); });
  function go(action) {
    unlock(); // el sonido tiene que activarse con una pulsación
    const mine = clean(name.value);
    save(mine);
    action(mine);
  }
  const tryJoin = () => {
    if (typed().length === 5) go((mine) => onJoin(mine, typed()));
    else say('El código tiene 5 letras o números.');
  };
  create.addEventListener('click', () => go((mine) => onCreate(mine, kind)));
  join.addEventListener('click', tryJoin);
  codeBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryJoin(); });

  const rename = Object.assign(make('input'), { maxLength: 14, autocomplete: 'nickname', id: 'party-rename' });
  rename.addEventListener('change', () => {
    save(clean(rename.value));
    name.value = clean(rename.value);
    onRename(rename.value);
  });
  rename.addEventListener('keydown', (e) => { if (e.key === 'Enter') rename.blur(); });

  const say = (text) => { note.textContent = text; };
  function lobby() {
    shown = 'lobby';
    title.textContent = 'Multijugador';
    shut.textContent = 'Cerrar';
    viewed = null;
    mineBox.replaceChildren(about(myCard()));
    body.replaceChildren(form);
    create.disabled = join.disabled = false;
    mic.hidden = people.hidden = true;
    say('');
  }

  // ---------- Sala ----------
  function room(data) {
    last = data;
    const { code, players, host, mode, state, standings, total, max, kind: { id: kindId, name: kindName, least } } = data;
    const shared = kindId === 'bote';
    const alone = players.length < least;
    shown = 'room';
    mic.hidden = people.hidden = false;
    title.textContent = state === 'done' ? 'Clasificación' : 'Sala';
    shut.textContent = state === 'idle' ? 'Menú' : 'Seguir';
    const parts = [make('p', 'kind', kindName)];
    talkLabel = shared ? 'Hablando: te oyen todos en el bote. Toca para callar (V)' : NEARBY;
    showMic(mic.getAttribute('aria-pressed') === 'true');
    if (state === 'done') {
      const table = make('ol', 'final');
      standings.forEach((r) => {
        const row = make('li', r.me ? 'me' : '');
        const dot = make('i');
        dot.style.background = r.color;
        row.append(dot, make('strong', '', r.name), make('span', '', `${r.count} de ${total}${r.count ? ` · ${minutes(r.last)}` : ''}`));
        table.append(row);
      });
      parts.push(table);
    }
    const invite = make('div', 'invite');
    const big = make('output', 'big', code);
    big.setAttribute('aria-label', `Código ${code.split('').join(' ')}`);
    const share = make('button', '', navigator.share ? 'Compartir' : 'Copiar enlace');
    share.addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}?sala=${code}`;
      try {
        if (navigator.share) await navigator.share({ title: 'Pesca Matemática', text: `Únete a mi sala: ${code}`, url });
        else {
          await navigator.clipboard.writeText(url);
          say('Enlace copiado: mándaselo a tus amigos.');
        }
      } catch (error) { if (error.name !== 'AbortError') say(`Pásales este enlace: ${url}`); }
    });
    invite.append(make('span', '', 'Código de la sala'), big, share);
    parts.push(invite);

    {
      const list = make('ul', 'players');
      for (const p of players) {
        const row = make('li');
        const who = make('button', 'who');
        who.setAttribute('aria-expanded', String(viewed === p.id));
        who.append(badge(p.name, p.color), make('strong', '', p.name), make('span', '', [p.me && 'tú', p.host && 'anfitrión', p.muted ? 'silenciado' : p.mic ? 'puede hablar' : 'sin voz'].filter(Boolean).join(' · ')));
        who.addEventListener('click', () => {
          viewed = viewed === p.id ? null : p.id;
          room(last);
        });
        row.append(who);
        if (viewed === p.id) {
          row.append(about(p.card));
          if (p.me) {
            if (document.activeElement !== rename) rename.value = p.name;
            row.append(label('Cambiar mi nombre', rename), rename);
          } else {
            const hush = make('button', '', p.muted ? 'Volver a oírle' : 'No oírle');
            hush.addEventListener('click', () => onMute(p.id));
            row.append(hush);
          }
        }
        list.append(row);
      }
      parts.push(list);
      if (shared) {
        say(state === 'running' && alone ? `Te quedaste solo en el bote. Esperando a otro jugador: ${players.length} de ${max}. Puedes seguir aquí o salir.`
          : alone ? `Esperando a otro jugador: ${players.length} de ${max}.`
            : state === 'running' ? `A bordo: ${players.length} de ${max}.` : `Ya son ${players.length} de ${max}. Se puede empezar sin esperar a llenarse.`);
      } else if (state !== 'done') say(players.length === 1 ? `Caben ${max} jugadores. Puedes empezar solo o esperar a los demás.` : '');
    }
    if (state !== 'running') {
      const rules = make('div', 'rules');
      if (shared) rules.append(make('p', '', 'Todos van en la misma panga: uno lleva el timón y los demás caminan, pescan y conversan.'));
      else rules.append(make('p', '', `¿Quién pesca más especies? Gana quien consiga antes las ${total}, o quien tenga más al acabar el tiempo.`));
      const modes = make('div', 'modes');
      modes.setAttribute('role', 'group');
      modes.setAttribute('aria-label', 'Duración');
      for (const m of shared ? [] : MODES) {
        const b = make('button', '', m.name);
        b.disabled = !host;
        b.setAttribute('aria-pressed', String(m.id === mode));
        b.addEventListener('click', () => onMode(m.id));
        modes.append(b);
      }
      rules.append(modes);
      parts.push(rules);
    }
    const actions = make('div', 'actions');
    if (state !== 'running') {
      const start = make('button', 'main', alone ? 'Esperando a otro jugador' : host ? (state === 'done' ? 'Otra carrera' : 'Empezar') : 'Esperando al anfitrión');
      start.disabled = !host || alone;
      start.addEventListener('click', () => { unlock(); onStart(); });
      actions.append(start);
    }
    const talk = make('button', '', mic.getAttribute('aria-pressed') === 'true' ? 'Dejar de hablar' : 'Hablar por voz');
    talk.addEventListener('click', () => { unlock(); onMic(); });
    const exit = make('button', '', 'Salir de la sala');
    exit.addEventListener('click', onLeave);
    actions.append(talk, exit);
    parts.push(actions);
    // Al rehacer la lista se conserva el botón que tenía el foco.
    const typing = document.activeElement === rename;
    const focused = body.contains(document.activeElement) ? document.activeElement.textContent : null;
    body.replaceChildren(...parts);
    if (typing && rename.isConnected) rename.focus({ preventScroll: true });
    else if (focused) [...body.querySelectorAll('button')].find((b) => b.textContent === focused && !b.disabled)?.focus({ preventScroll: true });
  }

  // ---------- Abrir y cerrar ----------
  function open() {
    if (!panel.hidden) return;
    if (shown === 'lobby') mineBox.replaceChildren(about(myCard()));
    from = document.activeElement;
    panel.hidden = false;
    if (shown === 'lobby') (name.value ? (invited ? join : create) : name).focus({ preventScroll: true });
    else shut.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    if (from?.closest?.('#menu')) from.focus({ preventScroll: true });
    else document.activeElement?.blur(); // que Espacio siga siendo el freno
  }
  opener.addEventListener('click', open);
  people.addEventListener('click', open);
  shut.addEventListener('click', close);
  panel.addEventListener('click', (e) => { if (e.target === panel) close(); });
  // Lo que se escribe aquí no maneja el barco.
  for (const type of ['keydown', 'keyup']) {
    panel.addEventListener(type, (e) => {
      if (type === 'keydown' && e.key === 'Escape') close();
      e.stopPropagation();
    });
  }
  mic.addEventListener('click', () => { mic.blur(); onMic(); });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyV' && !mic.hidden && panel.hidden && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onMic();
  });
  function showMic(on) {
    setIcon(mic, on ? 'mic' : 'micOff', on ? talkLabel : 'Nadie te oye. Toca para hablar (V)');
    mic.setAttribute('aria-pressed', String(on));
  }
  setIcon(people, 'people', 'Sala');
  showMic(false);
  lobby();
  if (invited) document.body.classList.add('invited');

  return {
    get isOpen() { return !panel.hidden; },
    open, close, lobby, room, warn: say,
    mic: showMic,
    wait(text) {
      create.disabled = join.disabled = true;
      say(text);
    },
    fail(text) {
      lobby();
      say(text);
    },
    /** Cuenta atrás en grande. */
    count(value) {
      const text = String(value);
      if (count.textContent !== text) count.textContent = text;
    },
    /** Marcador: { rows, clock, total } o null. */
    board(data) {
      board.hidden = !data;
      if (!data) { count.textContent = ''; return; }
      const time = make('p', '', data.clock === null ? 'Fin' : minutes(data.clock));
      board.replaceChildren(time, ...data.rows.slice(0, 8).map((r) => {
        const row = make('p', `${r.me ? 'me' : ''}${r.talking ? ' talking' : ''}`);
        const dot = make('i');
        dot.style.background = r.color;
        row.append(dot, make('span', '', r.name), make('b', '', String(r.count)));
        return row;
      }));
    },
  };
}
