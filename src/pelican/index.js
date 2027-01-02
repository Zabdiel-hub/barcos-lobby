// Don Pelícano: va sentado en su nido, sobre el toldo de la panga (bird.js). Al hablar con él sale de cerca (src/talk).
// vende gasolina, propone retos y da pistas.
import { colones, number } from '../format.js';
import { amounts, haggle } from '../economy/deal.js';
import { createMissions } from '../economy/missions.js';
import { LOW, PRICE, ROWING, TANK, burned, typicalPrice } from '../economy/prices.js';
import { SPECIES } from '../fishing/species.js';
import { createBird } from './bird.js';
import { createDialog } from './dialog.js';
import { createTalkers } from '../talk/index.js';

const SAVE_EVERY = 5; // s: la gasolina se guarda a ratos
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const litres = (n) => `${number(n, 1)} ${n === 1 ? 'litro' : 'litros'}`;

/**
 * elements: { panel, button, bubble, purse } · view y camera: para el dibujo en el barco.
 * world: la bahía, o null en el lobby · places: lugares con su posición real · canOpen(): ¿se puede hablar ahora?
 */
export function createPelican({ elements, view, camera, profile, world, places, sound, canOpen, announce }) {
  const { button, bubble, purse } = elements;
  const { wallet } = profile;
  const talkers = createTalkers(view.stage, {
    onReady(id) {
      if (id !== 'pelican') return;
      const portrait = Object.assign(document.createElement('canvas'), { width: 112, height: 112 });
      portrait.setAttribute('aria-hidden', 'true');
      talkers.portrait(id, portrait, { from: [0.09, 1.76, 4.5], at: [0.09, 1.76, 0], fov: 5.4 });
      button.append(portrait);
    },
  });
  const bird = createBird(view);
  const dialog = createDialog({ panel: elements.panel, cast: { pelican: { name: 'Don Pelícano', actor: 'pelican' } }, sound, talkers });
  const missions = createMissions({
    state: profile.mission, save: profile.save, places,
    names: Object.fromEntries(SPECIES.map((s) => [s.id, s.name])),
  });

  // ---------- Bolsillo: dinero, gasolina y reto ----------
  const money = purse.querySelector('.coins');
  const gauge = purse.querySelector('.fuel i');
  const fuelText = purse.querySelector('.fuel span');
  const goal = purse.querySelector('.goal');
  let free = false; // en una sala o en el tutorial: sin gasolina ni misiones
  const guests = []; // la boya, el biólogo: sus misiones van antes que los retos
  const clash = (guest) => guest.calling && guests.some((g) => g !== guest && g.goal && (g.solo || guest.solo)); // solo: llena el bote, no se junta con otra misión
  const caller = () => (free ? undefined : guests.find((g) => g.calling && !clash(g))); // las misiones son del modo individual
  const errand = () => (free ? '' : guests.find((g) => g.goal)?.goal ?? '');
  let last = '';
  function showPurse() {
    const fuel = Math.ceil(wallet.fuel);
    const task = errand() || missions.goal;
    const key = [wallet.coins, fuel, wallet.bonus, task].join('|');
    if (key === last) return;
    last = key;
    money.textContent = `${colones(wallet.coins)}${wallet.bonus ? ` · x2 en ${wallet.bonus}` : ''}`;
    money.parentElement.setAttribute('aria-label', `Tienes ${colones(wallet.coins)}`);
    gauge.style.transform = `scaleX(${(wallet.fuel / TANK).toFixed(3)})`;
    fuelText.textContent = `${fuel} L`;
    purse.classList.toggle('low', wallet.fuel <= LOW);
    goal.textContent = task;
  }
  function showCall() {
    const on = missions.calling || Boolean(caller());
    if (button.classList.contains('calling') === on) return;
    button.classList.toggle('calling', on);
    const label = on ? 'Hablar con Don Pelícano: tiene algo para ti (T)' : 'Hablar con Don Pelícano (T)';
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  button.title = 'Hablar con Don Pelícano (T)';
  button.setAttribute('aria-label', button.title);

  // ---------- Nubes sobre el barco ----------
  let bubbleTime = 0;
  let bubbleSpot = null;
  /** spot(): dónde sale la nube en pantalla, o null; sin él, sobre el pelícano. */
  function shout(text, time = 5, spot = null) {
    bubbleSpot = spot;
    bubble.textContent = text;
    bubbleTime = time;
  }

  // ---------- Conversación ----------
  const bye = { label: 'Hasta luego', act: dialog.close };
  const back = { label: 'Otra cosa', act: () => hello('¿Qué más ocupas?') };

  function hello(greeting) {
    const choices = [];
    for (const guest of free ? [] : guests) if (guest.label() && !clash(guest)) choices.push({ label: guest.label(), act: () => guest.tell(back, bye) });
    if (missions.step === 'done') choices.push({ label: 'Cumplí tu reto', act: reward });
    else if (missions.step === 'offer') choices.push({ label: '¿Tienes un reto?', act: offer });
    else if (missions.step === 'active') choices.push({ label: 'Sobre el reto…', act: follow });
    choices.push({ label: 'Quiero gasolina', act: pump }, { label: '¿Dónde pican?', act: hint }, bye);
    dialog.say(greeting, choices, missions.step === 'done' ? 'wow' : 'talk');
  }
  function welcome() {
    if (missions.step === 'done') return '¡No lo puedo creer! ¿De verdad lo lograste?';
    if (wallet.fuel <= 0) return 'Nos quedamos sin gasolina, capi. Yo te vendo, pero primero enséñame los colones.';
    if (wallet.fuel <= LOW) return `Te quedan ${litres(Math.ceil(wallet.fuel))}. Yo que tú llenaba el tanque.`;
    if (caller()) return caller().greeting;
    if (missions.step === 'offer') return '¡Capi! Tengo un reto para ti.';
    return pick(['¡Pura vida, capi! ¿Qué se te ofrece?', 'Aquí arriba se ve toda la bahía. ¿Qué ocupas?', 'Huele a pescado fresco. ¿Hacemos negocio?']);
  }

  function pump() {
    const room = TANK - wallet.fuel;
    if (room < 1) {
      dialog.say(`El tanque está lleno: caben ${TANK} litros. Vuelve cuando gastes un poco.`, [back, bye]);
      return;
    }
    const list = amounts(room, wallet.coins);
    if (!list.length) {
      dialog.say(`El litro vale ${colones(PRICE)} y tú tienes ${colones(wallet.coins)}. Aquí no se fía: pesca algo, que te lo pago al momento.`, [back, bye], 'wow');
      return;
    }
    dialog.say(`El litro vale ${colones(PRICE)}. Tienes ${colones(wallet.coins)} y te caben ${litres(Math.floor(room))}. ¿Cuántos te echo?`, [
      ...list.map((n) => ({ label: `${litres(n)} · ${colones(n * PRICE)}`, act: () => price(n) })), back,
    ]);
  }
  function price(n) {
    dialog.say(`${litres(n)} son ${colones(n * PRICE)}. ¿Trato hecho?`, [
      { label: `Pago ${colones(n * PRICE)}`, act: () => pay(n, n * PRICE, '¡Trato hecho! Ya está en el tanque.') },
      { label: 'Regatear', act: () => bargain(n) },
      back,
    ]);
  }
  function bargain(n) {
    const deal = haggle(n);
    dialog.say(deal.text, deal.options.map((value) => ({
      label: colones(value),
      act: () => (value === deal.answer
        ? pay(n, value, `¡Exacto, ${colones(value)}! Contigo no se puede. Te ahorraste ${colones(deal.full - value)}.`, 'wow')
        : dialog.say(`No me sale esa cuenta: ${colones(deal.full)} menos ${colones(deal.full - deal.answer)} son ${colones(deal.answer)}. Sin rebaja serían ${colones(deal.full)}.`, [
          { label: `Pago ${colones(deal.full)}`, act: () => pay(n, deal.full, 'Hecho. La próxima vez saca bien la cuenta y pagas menos.') }, back,
        ])),
    })));
  }
  function pay(n, cost, words, mood) {
    if (!wallet.buyFuel(n, cost)) return pump();
    sound.coins();
    warned = 0;
    dialog.say(`${words} Tienes ${litres(Math.floor(wallet.fuel))} y ${colones(wallet.coins)}.`, [back, bye], mood);
  }

  function offer() {
    dialog.say(missions.text, [
      { label: 'Acepto', act() {
        missions.accept();
        if (missions.question() && missions.mission.kind === 'quiz') ask();
        else dialog.say(`Así me gusta. Si lo logras, tus próximos ${missions.mission.prize} peces te los pago al doble.`, [back, bye]);
      } },
      { label: 'Ahora no', act: () => hello('Tú te lo pierdes. ¿Algo más?') },
    ]);
  }
  function follow() {
    if (missions.question()) {
      if (missions.mission.kind === 'quiz') return ask();
      return dialog.say(missions.text, [{ label: 'Ya lo medí', act: ask }, back, bye]);
    }
    return dialog.say(`${missions.text} Vas así: ${missions.goal}.`, [back, bye]);
  }
  function ask() {
    const q = missions.question();
    const say = (v) => `${number(v, 3)} ${q.unit}`;
    dialog.say(q.text, q.options.map((value) => ({
      label: say(value),
      act() {
        if (value === q.answer) {
          missions.solved();
          reward();
        } else dialog.say('Mmm, no. Hazlo otra vez con calma y me dices.', [{ label: 'Lo intento otra vez', act: ask }, back, bye]);
      },
    })));
  }
  function reward() {
    const prize = missions.collect();
    wallet.addBonus(prize);
    sound.award();
    dialog.say(`¡Eso es! Palabra de pelícano: tus próximos ${prize} peces valen el doble.`, [back, bye], 'wow');
  }

  /** Pista de una especie: mejor si aún no se ha pescado y su zona ya está abierta. */
  function hint() {
    if (!world) {
      dialog.say('En este estanque hay de todo. Lanza donde quieras.', [back, bye]);
      return;
    }
    const known = SPECIES.map((s) => ({ s, ...world.whereIs(s.id) })).map((o) => ({ ...o, banks: o.banks.filter((b) => world.isOpen(b.expansion)) }));
    const reachable = known.filter((o) => o.banks.length || o.waters.length);
    const fresh = reachable.filter((o) => !profile.get(o.s.id));
    const { s, banks, waters } = pick(fresh.length ? fresh : reachable);
    const where = banks.length && (!waters.length || Math.random() < 0.6) ? `en el ${pick(banks).name}`.replace(/^en el (Banco|Canal)/, (_, w) => `en el ${w.toLowerCase()}`) : `cerca de ${waters.find((w) => w !== 'mar abierto') ?? waters[0]}`;
    dialog.say(`${s.name}: búscalo ${where}. Uno mediano te lo pago a ${colones(typicalPrice(s))}.`, [{ label: 'Dime otro', act: hint }, back, bye]);
  }

  function open() {
    if (dialog.isOpen) return;
    if (!canOpen()) {
      announce('Vuelve al timón para hablar con el pelícano', 2.4);
      return;
    }
    bubbleTime = 0;
    dialog.open('pelican');
    hello(welcome());
    sound.unlock();
  }
  button.addEventListener('click', () => {
    button.blur();
    open();
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.body.classList.contains('menu')) open();
  });
  addEventListener('pagehide', profile.save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) profile.save(); });

  let warned = 0; // 0 nada, 1 queda poco, 2 vacío
  let save = SAVE_EVERY;
  let greeted = false;
  const adjusted = { throttle: 0, steer: 0, brake: false };

  return {
    get isOpen() { return dialog.isOpen; },
    shout, dialog,
    /** guest: { calling, goal, greeting, label(), tell(back, bye) }, de src/buoys y src/biologist, por orden de importancia. */
    addGuest(value) { guests.push(value); },
    /** Un pez cobrado: avanza el reto. */
    caught(fish) {
      if (missions.caught(fish)) shout('¡Reto cumplido! Ven a hablar conmigo.', 8);
    },
    reached(id) {
      if (missions.reached(id)) shout('¡Llegaste! Reto cumplido. Ven a hablar conmigo.', 8);
    },
    /** En una carrera la gasolina va por cuenta de la casa. */
    get free() { return free; },
    set free(on) { free = on; },
    birdMesh: bird.mesh,
    /** Gasta la gasolina de los kilómetros recorridos. */
    travel(km) { if (!free) wallet.burn(burned(km)); },
    /** Devuelve los mandos: sin gasolina solo queda remar. La física no cambia. */
    drive(control) {
      if (!control.throttle || free || wallet.fuel > 0) return control;
      return Object.assign(adjusted, control, { throttle: control.throttle * ROWING });
    },
    /** playing: manejando o pescando, sin menús · firstPerson: pescando, el pelícano queda detrás. */
    update(dt, pose, { playing, firstPerson }) {
      dialog.update(dt);
      if (playing) {
        if (missions.update(dt)) shout('¡Capi! Se me ocurrió otro reto.', 7);
        if (!greeted && caller()) shout('¡Capi, tienes una misión! Toca mi botón.', 9);
        else if (!greeted && !errand() && missions.step === 'offer') shout('¡Pura vida! Toca mi botón, que tengo un reto.', 9);
        greeted = true;
        const level = wallet.fuel <= 0 ? 2 : wallet.fuel <= LOW ? 1 : 0;
        if (level > warned) shout(level === 2 ? 'Se acabó la gasolina: toca remar. Pesca y te vendo más.' : `Ojo, quedan ${LOW} litros.`, 8);
        warned = level;
        if ((save -= dt) <= 0) {
          save = SAVE_EVERY;
          profile.save();
        }
      }
      showPurse();
      showCall();

      // La nube sigue al pelícano; si no se le ve (pescando), espera.
      const spot = playing && !firstPerson && !dialog.isOpen && bubbleTime > 0 ? (bubbleSpot ?? (() => bird.top(camera)))() : null;
      if (spot) {
        bubbleTime -= dt;
        const half = bubble.offsetWidth / 2 + 8;
        const x = Math.min(innerWidth - half, Math.max(half, spot[0]));
        const y = Math.min(innerHeight - 40, Math.max(bubble.offsetHeight + 74, spot[1] - 12));
        bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      bird.update(dt, pose, camera, (dialog.isTalking && dialog.speaking === 'pelican') || (Boolean(spot) && !bubbleSpot && bubbleTime > 0.4 && Math.sin(bubbleTime * 2.1) > -0.6));
      bubble.classList.toggle('on', Boolean(spot));
    },
  };
}
