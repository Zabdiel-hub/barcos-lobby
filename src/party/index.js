// Modo multijugador: sala con código, barcos de los demás, carrera de especies y voz por cercanía.
// No hay servidor de juego: cada navegador lleva su barco y sus peces y se lo cuenta al resto.
import { captainId } from '../captain/looks.js';
import { rodId } from '../rods/list.js';
import { skinId } from '../skins/list.js';
import { SPECIES } from '../fishing/species.js';
import { COLORS, createFleet } from './fleet.js';
import { createLinks, randomId } from './link.js';
import { createPanel } from './panel.js';
import { MODES, TOTAL, createRace } from './race.js';
import { nudge } from './track.js';
import { createVoice } from './voice.js';

/** Modos de sala. least: con menos no empieza. */
export const KINDS = [
  { id: 'todos', name: 'Todos contra todos', max: 8, least: 1 },
  { id: 'bote', name: 'Jugar en el mismo bote', max: 4, least: 2 },
];
const kindOf = (id) => KINDS.find((k) => k.id === id) ?? KINDS[0];
const COUNTDOWN = 3.6;      // s
const SEND = 1 / 14;        // s entre posiciones
const room = (code) => `pescamat-sala-${code.toLowerCase()}`;
const clean = (text) => String(text ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Capi';
/** Lo que llega de otro jugador se limita a números y especies conocidas. */
const tidy = (c) => {
  const number = (v, top) => (Number.isFinite(v) ? Math.min(top, Math.max(0, v)) : 0);
  return {
    species: Math.floor(number(c?.species, TOTAL)), fish: Math.floor(number(c?.fish, 1e6)), wins: Math.floor(number(c?.wins, 1e5)),
    best: Object.hasOwn(names, c?.best) ? c.best : null, weight: number(c?.weight, 1000), captain: captainId(c?.captain), skin: skinId(c?.skin), rod: rodId(c?.rod),
  };
};
const names = Object.fromEntries(SPECIES.map((s) => [s.id, s.name]));
const seconds = () => performance.now() / 1000;

/**
 * chooser: pantalla de elegir personaje, que se pasa antes de entrar a una sala.
 * makeTogether(room): el bote compartido (src/together), que usa la sala para hablar con los demás.
 * game: { place(índice), begin(), openAll(), relock(), time, setTime } — lo que la sala puede pedirle al juego.
 */
export function createParty({ chooser, elements, view, camera, birdMesh, sound, storage, profile, announce, game, makeTogether, wardrobe }) {
  const race = createRace();
  const voice = createVoice(sound);
  const fleet = createFleet(view, birdMesh, elements.labels, wardrobe);
  const players = new Map(); // id -> { name, seq, mic }
  let links = null;
  let code = '';
  let me = '';
  let host = '';
  let mode = MODES[0].id;
  let kind = KINDS[0];
  const caught = new Map(); // peces de cada uno en el bote compartido
  let began = 0;     // s de aquí a los que empezó la carrera
  let sent = 0;
  let shownState = '';
  let busy = false;
  let boardKey = '';
  const values = new Float32Array(8);
  const birth = seconds();

  const panel = createPanel({
    ...elements, storage, clean, kinds: KINDS,
    onCreate(name, wanted) { // la sala no existe hasta confirmar el personaje
      if (busy || links) return;
      chooser.open({
        action: 'Entrar a la sala', about: `Sala nueva · ${kindOf(wanted).name}`,
        onConfirm() {
          kind = kindOf(wanted);
          enter(name, null);
        },
      });
    },
    onJoin: (name, wanted) => approach(name, wanted),
    onMode(id) { mode = id; links.send({ t: 'modo', mode }); show(); },
    onStart: launch,
    onLeave: () => leave(),
    onMic: toggleMic,
    myCard: () => profile.card(),
    onRename(name) {
      const p = players.get(me);
      if (!p || p.name === clean(name)) return;
      p.name = clean(name);
      tell();
      show();
    },
    onMute(id) { // dejar de oír a alguien: solo cambia aquí
      const p = players.get(id);
      if (!p) return;
      p.muted = !p.muted;
      show();
    },
    unlock: () => sound.unlock(),
  });
  const speaking = new Set();
  const together = makeTogether({
    me: () => me, host: () => host,
    send: (m, id) => links?.send(m, id), state: (v) => links?.sendState(v),
    name: (id) => players.get(id)?.name ?? 'otro jugador', color: (id) => color(id),
    captain: (id) => (id === me ? profile.captain : players.get(id)?.card.captain), skin: (id) => (id === me ? profile.skin : players.get(id)?.card.skin ?? null), rod: (id) => (id === me ? profile.rod : players.get(id)?.card.rod ?? null), talking: (id) => speaking.has(id),
  });
  const shared = () => kind.id === 'bote';
  const color = (id) => COLORS[(players.get(id)?.seq ?? 0) % COLORS.length];
  const tell = () => links?.send({ t: 'perfil', name: players.get(me).name, card: profile.card() });
  const isHost = () => host === me;
  const elapsed = () => seconds() - began;
  const list = () => [...players].sort((a, b) => a[1].seq - b[1].seq)
    .map(([id, p]) => ({ id, name: p.name, color: color(id), mic: p.mic, muted: p.muted, card: id === me ? profile.card() : p.card, host: id === host, me: id === me }));
  const standings = () => race.ranking().filter((r) => players.has(r.id)).map((r) => ({ ...r, name: players.get(r.id).name, color: color(r.id), me: r.id === me }));

  function show() {
    if (!links) return;
    panel.room({ code, players: list(), host: isHost(), mode, kind, state: together.running ? 'running' : race.state, standings: standings(), total: TOTAL, max: kind.max });
  }

  function add(id, name, seq, card) {
    players.set(id, { name: clean(name), seq, mic: false, muted: false, card: tidy(card) });
    race.join(id);
    if (shared()) together.add(id);
    else if (id !== me) fleet.add(id, players.get(id).name, color(id), players.get(id).card);
    tellDoor();
    show();
  }

  async function connect() {
    if (!window.RTCPeerConnection || !window.WebSocket) throw new Error('sin red');
    links = createLinks(events);
    me = links.me;
    await links.connect();
  }
  function failed(error) {
    busy = false;
    quit();
    panel.fail({
      'no existe': 'No hay ninguna sala con ese código. Revísalo con quien la creó.',
      llena: `La sala está llena: caben ${full} jugadores.`,
      cerrada: 'La sala se cerró mientras elegías personaje. Pide otro código o crea una sala.',
      'sin red': 'Este navegador no permite jugar en línea.',
    }[error.message] ?? 'No se pudo conectar. Revisa tu internet y vuelve a intentarlo.');
  }

  // ---------- Ante la puerta: se elige personaje sin aparecer todavía en la sala ----------
  /** Llama a la sala y espera a que diga si queda sitio. */
  async function knock(at) {
    host = await links.call(room(code));
    await new Promise((resolve, reject) => {
      at.answered = resolve;
      links.send({ t: 'asoma' }, host);
      setTimeout(() => reject(new Error('sin respuesta')), 8000);
    });
  }
  async function approach(name, wanted) {
    if (busy || links) return;
    busy = true;
    panel.wait('Buscando la sala…');
    const at = (visit = { full: false, answered: null, lost: false });
    try {
      await connect();
      code = wanted;
      await knock(at);
      if (at.full) throw new Error('llena');
    } catch (error) {
      if (visit === at) failed(error);
      return;
    }
    if (visit !== at) return;
    chooser.open({
      action: 'Entrar a la sala',
      onConfirm() {
        visit = null;
        enter(name, wanted);
      },
      onBack() { // el código sigue escrito
        busy = false;
        quit();
        panel.lobby();
      },
    });
    showDoor();
  }
  function showDoor() {
    if (!visit || !chooser.isOpen) return;
    chooser.describe(`Sala ${code} · ${visit.kind} · ${visit.players} de ${full}`);
    chooser.block(visit.lost ? 'Quien dirigía la sala salió. Comprobando si sigue abierta…'
      : visit.full ? `La sala se llenó mientras elegías: caben ${full} jugadores. Podrás entrar si alguien sale.` : '');
  }
  /** Se fue quien abría la puerta: puede que otro la vuelva a abrir con el mismo código. */
  async function lostDoor() {
    const at = visit;
    if (at.lost || !chooser.isOpen) return; // aún llamando: ya falla por su lado
    at.lost = true;
    const closed = () => {
      if (visit !== at || !at.lost) return;
      chooser.close();
      failed(new Error('cerrada'));
    };
    if (at.players < 2) { closed(); return; } // no queda nadie que la abra
    showDoor();
    setTimeout(closed, 16000);
    while (visit === at && at.lost) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      if (visit !== at) return;
      try {
        await knock(at);
        if (visit !== at) return;
        at.lost = false;
        showDoor();
        return;
      } catch { /* todavía no */ }
    }
  }
  /** Cuenta a quienes están eligiendo personaje cómo va la sala. */
  function tellDoor(id) {
    for (const to of id ? [id] : peeking) links?.send({ t: 'puerta', kind: kind.id, players: players.size, max: kind.max }, to);
  }

  /** Entra de verdad, con el personaje ya elegido. wanted: código, o null para crear la sala. */
  async function enter(name, wanted) {
    if (wanted ? !links : busy || links) return;
    busy = true;
    panel.wait(wanted ? 'Entrando a la sala…' : 'Creando la sala…');
    const mine = clean(name);
    try {
      if (wanted) {
        const joining = (pending = { name: mine, players: null });
        links.send({ t: 'hola', name: mine, card: profile.card() }, host);
        await new Promise((resolve, reject) => {
          pending.done = resolve;
          pending.fail = reject;
          setTimeout(() => reject(new Error('sin respuesta')), 9000);
        });
        // Con el resto de la sala: si alguna conexión no sale, se juega igual con los demás.
        await Promise.all(joining.players.map((p) => links.call(p.id)
          .then(() => links.send({ t: 'soy', name: mine, card: profile.card(), seq: players.get(me).seq }, p.id))
          .catch(() => panel.warn(`No se pudo conectar con ${p.name}: no verás su barco.`))));
      } else {
        await connect();
        for (let i = 0; ; i++) {
          code = randomId(5).toUpperCase();
          try { await links.openDoor(room(code)); break; } catch (error) { if (i > 2 || error.message !== 'ocupado') throw error; }
        }
        host = me;
        add(me, mine, 0);
      }
      busy = false;
      if (!shared()) fleet.paint(color(me));
      show();
      if (race.state === 'running') setOut(false);
      else if (boarding) board(-1, boarding);
      boarding = null;
    } catch (error) { failed(error); }
  }
  let visit = null;          // la sala en cuya puerta estoy
  const peeking = new Set(); // quienes están en la mía
  let pending = null;
  let boarding = null; // partida del bote compartido ya empezada
  let full = KINDS[0].max;

  const events = {
    open() {},
    message(id, m) {
      const p = players.get(id);
      if (visit) {
        if (id !== host) return;
        if (m.t === 'puerta') {
          full = Number.isInteger(m.max) ? m.max : KINDS[0].max;
          visit.players = Number(m.players) || 0;
          visit.full = visit.players >= full;
          visit.kind = kindOf(m.kind).name;
          visit.answered();
          showDoor();
        } else if (m.t === 'adios') links.drop(id);
        return;
      }
      if (m.t === 'asoma') {
        if (!isHost() || p) return;
        peeking.add(id);
        tellDoor(id);
      } else if (m.t === 'hola' && isHost() && !p) {
        if (players.size >= kind.max) { links.send({ t: 'llena', max: kind.max }, id); return; }
        peeking.delete(id);
        const used = new Set([...players.values()].map((q) => q.seq));
        let seq = 0;
        while (used.has(seq)) seq++;
        links.send({
          t: 'bienvenida', seq, mode, kind: kind.id, time: game.time,
          boat: together.running ? { ...game.boat, driver: together.driver, skin: together.skin, elapsed: elapsed(), fish: [...caught] } : null,
          players: [...players].map(([pid, q]) => ({ id: pid, name: q.name, seq: q.seq, mic: q.mic, card: pid === me ? profile.card() : q.card })),
          race: race.state === 'running' ? { elapsed: elapsed(), list: race.snapshot() } : null,
        }, id);
        add(id, m.name, seq, m.card);
        announce(together.running ? `${clean(m.name)} subió al bote` : `${clean(m.name)} entró a la sala`, 3);
      } else if (m.t === 'bienvenida' && pending && id === host) {
        mode = MODES.some((o) => o.id === m.mode) ? m.mode : MODES[0].id;
        kind = kindOf(m.kind);
        if (shared() && m.boat && [m.boat.x, m.boat.z, m.boat.heading].every(Number.isFinite)) {
          boarding = m.boat;
          game.setTime(m.time);
        }
        const others = (Array.isArray(m.players) ? m.players : []).slice(0, kind.max).filter((q) => typeof q.id === 'string' && Number.isInteger(q.seq) && q.id !== me);
        add(me, pending.name, Number.isInteger(m.seq) ? m.seq : others.length);
        for (const q of others) {
          add(q.id, q.name, q.seq, q.card);
          players.get(q.id).mic = Boolean(q.mic);
        }
        if (m.race) {
          race.start(mode, [...players.keys()]);
          race.restore(m.race.list);
          began = seconds() - (Number(m.race.elapsed) || 0);
          game.setTime(m.time);
        }
        pending.players = others.filter((q) => q.id !== host);
        pending.done();
        pending = null;
      } else if (m.t === 'llena' && pending && id === host) {
        full = Number.isInteger(m.max) ? m.max : KINDS[0].max;
        pending.fail(new Error('llena'));
      }
      else if (m.t === 'soy' && !p && Number.isInteger(m.seq) && players.size < kind.max) {
        add(id, m.name, m.seq, m.card);
        if (together.running) announce(`${players.get(id).name} subió al bote`, 3);
        if (voice.on) links.send({ t: 'mic', on: true }, id);
        // Lo que llevo: pudo pescarse algo mientras se conectaba.
        const own = race.state === 'idle' ? null : race.snapshot().find(([pid]) => pid === me);
        if (own) links.send({ t: 'llevo', species: own[1], last: own[2] }, id);
      } else if (!p) return;
      else if (m.t === 'modo' && id === host && MODES.some((o) => o.id === m.mode)) {
        mode = m.mode;
        show();
      } else if (m.t === 'salida' && id === host) {
        mode = MODES.some((o) => o.id === m.mode) ? m.mode : mode;
        game.setTime(m.time);
        if (shared()) board(list().findIndex((q) => q.me), { x: 0, z: 0, heading: 0, driver: null, skin: players.get(host)?.card.skin, elapsed: 0 });
        else setOut(true);
      } else if (shared() && m.t === 'pez') {
        if (!Object.hasOwn(names, m.species)) return;
        caught.set(id, (caught.get(id) ?? 0) + 1);
        announce(`${p.name} pescó ${names[m.species]}`, 3);
      } else if (shared() && (m.t === 'pido' || m.t === 'timon')) {
        if (m.t === 'pido' || m.id === null || players.has(m.id)) together.message(id, m.t === 'timon' ? { ...m, skin: skinId(m.skin) } : m);
      } else if (m.t === 'pez') {
        const time = Number(m.time);
        if (race.record(id, m.species, time)) {
          announce(`${p.name} pescó ${names[m.species]}\n${race.count(id)} de ${TOTAL} especies`, 3);
          finish();
        }
      } else if (m.t === 'llevo') {
        if (race.state !== 'running') return;
        race.restore([[id, m.species, m.last]]);
        finish();
      } else if (m.t === 'perfil') {
        p.name = clean(m.name);
        p.card = tidy(m.card);
        if (shared()) together.refresh(id); else fleet.rename(id, p.name, p.card);
        show();
      } else if (m.t === 'mic') {
        p.mic = Boolean(m.on);
        show();
      } else if (m.t === 'adios') links.drop(id);
    },
    state(id, v) {
      if (shared()) { together.state(id, v); return; }
      if (v.length === 8) fleet.ships.get(id)?.track.push(v, seconds());
    },
    voice(id, stream) { voices.set(id, stream); },
    close(id) {
      voice.remove(id);
      voices.delete(id);
      peeking.delete(id);
      if (visit && id === host) { lostDoor(); return; }
      if (pending && id === host) { pending.fail?.(new Error('cerrada')); return; }
      const p = players.get(id);
      if (!p) return;
      together.remove(id);
      players.delete(id);
      caught.delete(id);
      speaking.delete(id);
      race.remove(id);
      fleet.remove(id);
      announce(`${p.name} salió de la sala`, 3);
      if (id === host) inherit();
      together.hosted();
      tellDoor();
      show();
      if (together.running && players.size === 1) panel.open(); // se queda solo: puede esperar o salir
    },
  };
  const voices = new Map(); // la voz puede llegar antes que el nombre

  /** El anfitrión se fue: manda el más antiguo, que vuelve a abrir la puerta con el mismo código. */
  function inherit() {
    host = list()[0]?.id ?? me;
    if (!isHost()) return;
    announce('Ahora diriges tú la sala', 4);
    const session = links;
    const retry = (n) => {
      if (links !== session || n > 15) return;
      session.openDoor(room(code)).catch(() => setTimeout(() => retry(n + 1), 5000));
    };
    retry(0);
  }

  function launch() {
    if (!isHost() || race.state === 'running' || together.running || players.size < kind.least) return;
    if (shared()) {
      links.send({ t: 'salida', time: game.time });
      board(0, { x: 0, z: 0, heading: 0, driver: null, skin: profile.skin, elapsed: 0 }); // sale con la skin de quien creó la sala
      return;
    }
    links.send({ t: 'salida', mode, time: game.time });
    setOut(true);
  }
  /** Todos al bote compartido. index: turno, o -1 si ya navegaba · b: { x, z, heading, driver, elapsed, fish }. */
  function board(index, b) {
    began = seconds() - (Number(b.elapsed) || 0);
    caught.clear();
    for (const [id, n] of Array.isArray(b.fish) ? b.fish : []) if (players.has(id) && Number.isInteger(n)) caught.set(id, n);
    boardKey = '';
    game.openAll();
    game.put(b);
    document.body.classList.add('racing');
    panel.close();
    game.begin();
    together.start({ index, driver: players.has(b.driver) ? b.driver : null, skin: skinId(b.skin), ids: [...players.keys()] });
    show();
  }
  /** Todos a la salida. fresh: carrera nueva; si no, se entra a una ya empezada. */
  function setOut(fresh) {
    if (fresh) {
      race.start(mode, [...players.keys()]);
      began = seconds() + COUNTDOWN;
    }
    shownState = 'running';
    boardKey = '';
    game.openAll();
    game.place(list().findIndex((p) => p.me));
    document.body.classList.add('racing');
    panel.close();
    game.begin();
    show();
  }
  function finish() {
    if (race.state !== 'done' || shownState === 'done') return;
    shownState = 'done';
    document.body.classList.remove('racing');
    const [first] = standings();
    if (first?.me) sound.award();
    if (first?.me && players.size > 1) profile.win();
    tell();
    announce(first?.me ? '¡Ganaste la carrera!' : `Ganó ${first?.name ?? 'otro jugador'}`, 4);
    setTimeout(() => { // un momento por si llega otro pez casi a la vez
      if (!links || race.state !== 'done') return;
      show();
      panel.open();
    }, 2200);
  }

  async function toggleMic() {
    if (!links) return;
    if (voice.on) {
      links.setVoice(null);
      voice.mute();
    } else {
      try {
        const session = links;
        const track = await voice.open();
        if (links !== session) { voice.mute(); return; }
        links.setVoice(track);
      } catch {
        panel.warn('No hay permiso para usar el micrófono. Actívalo en los ajustes del navegador para esta página.');
        announce('Sin permiso para el micrófono', 4);
        return;
      }
    }
    players.get(me).mic = voice.on;
    links.send({ t: 'mic', on: voice.on });
    panel.mic(voice.on);
    show();
  }

  function quit() {
    links?.send({ t: 'adios' });
    const old = links;
    links = null;
    pending = null;
    visit = null;
    peeking.clear();
    setTimeout(() => old?.close(), 120); // que salga la despedida
    voice.close();
    voices.clear();
    together.stop();
    players.clear();
    caught.clear();
    speaking.clear();
    boarding = null;
    fleet.clear();
    race.stop();
    document.body.classList.remove('racing');
    host = me = code = shownState = '';
    panel.mic(false);
    panel.board(null);
  }
  function leave() {
    const raced = shownState !== '' || together.running;
    quit();
    panel.lobby();
    if (raced) game.relock();
  }
  addEventListener('pagehide', () => links?.send({ t: 'adios' }));

  /** Voz y marcador del bote compartido: a bordo se oyen todos por igual. */
  function shareUpdate() {
    for (const [id, stream] of voices) if (players.has(id)) {
      voice.add(id, stream);
      voices.delete(id);
    }
    for (const [id, p] of players) if (id !== me) {
      if (voice.place(id, p.muted ? Infinity : 0, 0)) speaking.add(id); else speaking.delete(id);
    }
    if (!together.running) return;
    const rows = list().map((p) => ({ ...p, count: caught.get(p.id) ?? 0, talking: speaking.has(p.id) }));
    const key = `${Math.floor(elapsed())}|${rows.map((r) => r.id + r.name + r.count + r.talking).join()}`;
    if (key === boardKey) return;
    boardKey = key;
    panel.board({ rows, clock: Math.max(0, elapsed()), total: 0 });
  }

  return {
    /** Cambió el personaje o la skin propios. */
    refresh() {
      if (!links || busy) return;
      together.refresh(me);
      tell();
      show();
    },
    get me() { return me; },
    get active() { return Boolean(links) && !busy; },
    /** Partida en marcha, de cualquiera de los dos modos. */
    get racing() { return race.state === 'running' || together.running; },
    together,
    get isOpen() { return panel.isOpen; },
    open: panel.open,
    /** ¿Barco sujeto en la salida? */
    get held() { return race.state === 'running' && elapsed() < 0; },
    /** Barcos de los demás, para el mapa. */
    get others() { return [...fleet.ships.values()].filter((s) => s.pose).map((s) => ({ x: s.pose.x, z: s.pose.z, name: s.name, color: s.color })); },
    favour: (species) => race.favour(me, species ?? SPECIES),
    /** Un pez propio. Devuelve la línea para su ficha. */
    caught({ species }) {
      if (together.running) {
        caught.set(me, (caught.get(me) ?? 0) + 1);
        links?.send({ t: 'pez', species: species.id });
        return '';
      }
      if (race.state !== 'running' || elapsed() < 0) return '';
      const time = elapsed();
      if (!race.record(me, species.id, time)) return `Carrera: ya tenías esta especie (${race.count(me)} de ${TOTAL})`;
      links.send({ t: 'pez', species: species.id, time });
      finish();
      return `Carrera: ${race.count(me)} de ${TOTAL} especies`;
    },
    push(boat) {
      if (links && race.state === 'running' && elapsed() > 0) for (const { pose } of fleet.ships.values()) if (pose && Math.abs(pose.x - boat.x) < 2.2 && Math.abs(pose.z - boat.z) < 2.2) nudge(boat, pose);
    },
    /** pose: barco propio interpolado · boat: su estado · playing: sin menús encima. */
    update(dt, pose, boat, { playing, fishing, still = false }) {
      if (!links || visit) return;
      const now = seconds();
      if (shared()) { shareUpdate(); return; }
      if ((sent += dt) >= SEND) {
        sent %= SEND;
        values.set([now - birth, pose.x, pose.z, pose.heading, still ? 0 : pose.speed, still ? 0 : boat.omega, boat.rudder, fishing ? 1 : 0]);
        links.sendState(values);
      }
      fleet.update(dt, now, pose, camera, playing && race.state !== 'idle');
      for (const [id, stream] of voices) if (players.has(id)) {
        voice.add(id, stream);
        voices.delete(id);
      }
      // La voz viene del lado en el que se ve el barco. Antes de la salida se oye a todos igual.
      const e = camera.matrixWorld.elements;
      for (const [id, s] of fleet.ships) {
        const together = race.state !== 'running';
        const d = together || !s.pose ? 0 : s.distance;
        const side = d ? ((s.pose.x - pose.x) * e[0] + (s.pose.z - pose.z) * e[2]) / d : 0;
        s.talking = voice.place(id, players.get(id)?.muted ? Infinity : d, side);
      }
      if (race.state === 'running') {
        const t = elapsed();
        if (race.check(t)) finish();
        panel.count(t < 0 ? Math.ceil(-t) : t < 0.9 ? '¡A pescar!' : '');
      }
      if (shownState) {
        const left = race.left(Math.max(0, elapsed()));
        const rows = standings();
        const key = `${race.state === 'done' ? 'fin' : Math.floor(left ?? elapsed())}|${rows.map((r) => r.id + r.count).join()}|${[...fleet.ships.values()].map((s) => +s.talking).join('')}`;
        if (key !== boardKey) {
          boardKey = key;
          panel.board({ rows: rows.map((r) => ({ ...r, talking: fleet.ships.get(r.id)?.talking })), clock: race.state === 'done' ? null : left ?? Math.max(0, elapsed()), total: TOTAL });
        }
      }
    },
  };
}
