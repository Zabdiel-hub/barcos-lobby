// «Jugar en el mismo bote»: una sola panga para dos a cuatro personas. Un conductor la lleva y manda su
// posición; los demás la siguen, caminan, pescan y enseñan sus peces. Cada cual decide sobre su propio
// personaje, en ejes del bote; quién lleva el timón lo decide solo quien dirige la sala.
import { stepBoat } from '../boat.js';
import { SPECIES } from '../fishing/species.js';
import * as THREE from '../three.js';
import { createCoat } from './coat.js';
import { createHelm } from './helm.js';
import { createPerson } from './person.js';
import { createSelf } from './self.js';
import { ROLE, PHASES, STAGE, SIZE, createHull, createStream, pack, toBoat, valid } from './wire.js';

const SEND = 1 / 18;     // s entre mensajes
const LOST = 0.4;        // s sin noticias de quien lleva el bote: cada uno lo frena por su cuenta
const ASK = 1.6;         // s esperando respuesta al pedir el timón
const COAST = Object.freeze({ throttle: 0, steer: 0, brake: false });
const HEAD = 1.66 * 0.3;
const seconds = () => performance.now() / 1000;

/**
 * room: { me(), host(), send(mensaje, id?), state(valores), name(id), color(id), captain(id), skin(id), talking(id) }
 * setDeck(on): pone o quita las bancas a los lados · paint(): la skin del bote (api.skin) ha cambiado · actions: caja de los botones · touch: ¿hay pantalla táctil?
 */
export function createTogether({ view, rig, fishing, boat, previous, labels, actions, touch, announce, room, setDeck, paint }) {
  const self = createSelf();
  const helm = createHelm();
  const coat = createCoat();
  const hull = createHull();
  const crew = new Map(); // id -> { person, stream, label, s }
  const wire = {};
  const values = new Float32Array(SIZE);
  const birth = seconds();
  const point = new THREE.Vector3();
  const move = { x: 0, z: 0 };
  const before = { x: 0, z: 0, heading: 0 };
  let mine = null;
  let running = false;
  let placed = false;   // con sitio en cubierta
  let waited = 0;
  let sent = 0;
  let asked = 0;
  let serial = 0;
  let lookBack = 0;
  let playing = false;

  const isHost = () => room.host() === room.me();
  const pilot = () => helm.driver ?? room.host();
  const others = () => [...crew.values()].filter((c) => c.s).map((c) => c.s);

  // ---------- Botones ----------
  const button = (key, action) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', hidden: true });
    b.addEventListener('click', () => { b.blur(); action(); });
    actions.append(b);
    return (text, enabled = true) => {
      if (b.hidden === Boolean(text)) b.hidden = !text;
      const label = text && enabled && !touch() ? `${text} (${key})` : text;
      if (text && b.textContent !== label) b.textContent = label;
      if (b.disabled === enabled) b.disabled = !enabled;
      b.classList.toggle('main', key === 'X');
    };
  };
  const catchButton = button('X', handle);
  const helmButton = button('Q', steer);
  const rodButton = button('F', cast);
  addEventListener('keydown', (e) => {
    if (!running || !playing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyQ') steer();
    else if (e.code === 'KeyX') handle();
  });

  /** Coger o dejar el timón. */
  function steer() {
    if (!running || self.busy) return;
    if (helm.driver === room.me()) { ask(false); return; }
    if (helm.driver !== null || self.role === ROLE.hold || asked > 0) return;
    ask(true);
  }
  function ask(want) {
    if (isHost()) {
      if (helm.ask(room.me(), want)) decided();
      return;
    }
    asked = want ? ASK : 0;
    room.send({ t: 'pido', want }, room.host());
  }
  /** Quien dirige avisa a todos de quién lleva el timón. */
  function decided() {
    if (helm.driver !== null) coat.take(room.skin(helm.driver));
    tellHelm();
    helmChanged();
  }
  const tellHelm = (id) => room.send({ t: 'timon', id: helm.driver, skin: coat.skin }, id);
  function helmChanged() {
    asked = 0;
    paint();
    const me = helm.driver === room.me();
    if (me && self.role !== ROLE.drive) {
      if (!self.drive()) { ask(false); return; }
      stopFishing();
      rig.look.aim(0, 0);
    } else if (!me && self.role === ROLE.drive) self.walk();
  }
  function stopFishing() {
    if (rig.firstPerson) fishing.set(false);
    fishing.cancel();
  }
  /** Coger o dejar la caña. */
  function cast() {
    if (!running || self.busy) return;
    if (self.role === ROLE.fish) {
      stopFishing();
      self.walk();
      return;
    }
    if (self.role === ROLE.hold) { announce('Suelta primero el pescado', 2); return; }
    const was = self.role;
    if (!self.fishing()) return;
    if (was === ROLE.drive) ask(false);
    fishing.set(true);
  }
  /** Agarrar, terminar la pose o soltar: el mismo botón. */
  function handle() {
    if (!running) return;
    if (self.role === ROLE.fish && fishing.canGrab) {
      const { species, length } = fishing.caught;
      if (!self.grab({ species: SPECIES.findIndex((s) => s.id === species.id), length, serial: serial + 1 })) return;
      serial++;
      fishing.take(self);
    } else if (self.role === ROLE.hold && self.stage === STAGE.show) self.endShow();
    else if (self.drop()) rig.show(self.side * (Math.PI / 2 + 0.75), 0.12);
  }
  function showButtons() {
    const { role, stage, busy } = self;
    const driver = helm.driver;
    const mineHelm = driver === room.me();
    const seen = running && playing;
    catchButton(!seen ? '' : role === ROLE.fish && fishing.canGrab ? 'Agarrar pescado' : role === ROLE.hold && stage === STAGE.show ? 'Terminar la pose' : self.dropSide ? 'Soltar pescado' : '');
    const free = seen && role !== ROLE.hold && !busy;
    const fighting = role === ROLE.fish && !['off', 'ready', 'wait'].includes(fishing.phase);
    helmButton(!free || fighting ? '' : mineHelm ? 'Dejar el timón' : driver !== null ? `Timón ocupado: ${room.name(driver)}` : 'Manejar', driver === null || mineHelm);
    rodButton(!free || fighting ? '' : role === ROLE.fish ? 'Dejar la caña' : 'Pescar');
  }

  // ---------- Los demás ----------
  function add(id) {
    if (!running || id === room.me() || crew.has(id)) return;
    const label = document.createElement('div');
    const dot = document.createElement('i');
    dot.style.background = room.color(id);
    const text = Object.assign(document.createElement('span'), { textContent: room.name(id) });
    label.append(dot, text);
    label.hidden = true;
    labels.append(label);
    crew.set(id, { person: createPerson(view, view.boat, view.rudder, room.captain(id), room.rod(id)), stream: createStream(), label, text, s: null, y: 0 });
  }
  function drop(id) {
    const c = crew.get(id);
    if (!c) return;
    c.person.dispose();
    c.label.remove();
    crew.delete(id);
  }

  /** Mi estado, en ejes del bote. */
  function describe() {
    const { fish } = self;
    Object.assign(wire, {
      t: seconds() - birth, x: self.x, z: self.z, yaw: self.yaw, role: self.role, stage: self.stage, clock: self.clock, side: self.side,
      bx: boat.x, bz: boat.z, heading: boat.heading, speed: -Math.sin(boat.heading) * boat.vx - Math.cos(boat.heading) * boat.vz, omega: boat.omega, rudder: boat.rudder,
    });
    fishing.report(wire);
    wire.phase = PHASES.indexOf(wire.phase);
    [wire.lx, wire.lz] = toBoat(boat, wire.lx, wire.lz);
    wire.fishYaw -= boat.heading;
    const next = fish ?? fishing.caught;
    wire.species = fish ? fish.species : next ? SPECIES.findIndex((s) => s.id === next.species.id) : -1;
    wire.length = next?.length ?? 0;
    // Cada captura lleva su número, para que un pez nuevo no se confunda con el anterior.
    if (!fish && next && next !== wire.last) {
      wire.last = next;
      serial++;
    }
    wire.serial = fish ? fish.serial : serial;
    return wire;
  }

  const api = {
    get running() { return running; },
    get driver() { return helm.driver; },
    /** Skin que lleva el bote de todos. */
    get skin() { return coat.skin; },
    get role() { return self.role; },
    self,
    crew,
    /** ¿Mueve este dispositivo el bote? Si nadie da noticias de él, cada uno lo frena igual. */
    get sailing() { return pilot() === room.me() || !(crew.get(pilot())?.stream.silence(seconds()) < LOST); },

    /** index: turno de salida, o -1 si se entra a mitad · driver: quién lleva el timón · skin: la del bote. */
    start({ index, driver = null, skin = null, ids }) {
      running = true;
      placed = false;
      waited = sent = 0;
      helm.obey(driver);
      hull.own();
      setDeck(true);
      coat.begin(skin);
      paint();
      mine = createPerson(view, view.boat, view.rudder, room.captain(room.me()), room.rod(room.me()));
      ids.forEach(add);
      if (index >= 0) {
        self.place(index);
        mine.settle(self);
        placed = true;
      }
      fishing.gate = cast;
      fishing.patient = true;
      document.body.classList.add('together');
      rig.look.reset();
      fishing.guide(true);
    },
    stop() {
      if (!running) return;
      stopFishing();
      running = false;
      for (const id of [...crew.keys()]) drop(id);
      mine.dispose();
      mine = null;
      helm.clear();
      setDeck(false);
      paint();
      fishing.gate = null;
      fishing.patient = false;
      fishing.guide(false);
      rig.deck = null;
      rig.seat();
      document.body.classList.remove('together', 'steering');
      showButtons();
    },
    add,
    remove(id) {
      drop(id);
      if (helm.left(id)) announce(`${room.name(id)} dejó el timón libre`, 3);
    },
    /** Cambió quién dirige la sala: el nuevo confirma a todos cómo está el timón. */
    hosted() { if (running && isHost()) decided(); },
    refresh(id) {
      if (!running) return;
      if (isHost() && id === helm.driver && coat.change(room.skin(id))) { // quien conduce cambió de skin
        tellHelm();
        paint();
      }
      if (id === room.me()) {
        mine.wear(room.captain(id));
        mine.equip(room.rod(id));
      }
      const c = crew.get(id);
      if (!c) return;
      c.text.textContent = room.name(id);
      c.person.wear(room.captain(id));
      c.person.equip(room.rod(id));
    },
    message(id, m) {
      if (m.t === 'pido' && isHost()) {
        if (helm.ask(id, Boolean(m.want))) decided();
        else tellHelm(id);
      } else if (m.t === 'timon' && id === room.host()) {
        const late = asked > 0 && m.id !== null && m.id !== room.me();
        helm.obey(m.id);
        coat.begin(m.skin);
        helmChanged();
        if (late) announce(`${room.name(m.id)} llegó antes al timón`, 2.5);
      }
    },
    state(id, v) { if (valid(v)) crew.get(id)?.stream.push(v, seconds()); },

    /** Antes de la física. keys: mandos del jugador, o null si tiene algo abierto encima. */
    before(dt, keys, active) {
      playing = active;
      const now = seconds();
      asked = Math.max(0, asked - dt);
      for (const c of crew.values()) c.s = c.stream.at(now);
      if (!placed) { // recién llegado: mira dónde están los demás y se pone donde haya sitio
        waited += dt;
        const all = others();
        if (all.length < crew.size && waited < 1.2) return;
        self.arrive(all);
        mine.settle(self);
        placed = true;
      }
      // Andar es relativo a adonde mira la cámara.
      const a = rig.look.yaw;
      const ahead = keys?.throttle ?? 0;
      const right = -(keys?.steer ?? 0);
      const fore = self.role === ROLE.drive || rig.firstPerson ? 0 : 1;
      move.x = fore * (-Math.sin(a) * ahead + Math.cos(a) * right);
      move.z = fore * (-Math.cos(a) * ahead - Math.sin(a) * right);
      if (self.role === ROLE.hold && self.stage === STAGE.show && self.clock > 1 && Math.hypot(move.x, move.z) > 0.3) self.endShow();
      const [role, stage] = [self.role, self.stage];
      self.update(dt, move, others(), rig.firstPerson ? rig.facing + rig.yaw + Math.PI : null);
      if (self.role === ROLE.hold && self.stage !== stage) {
        if (self.stage === STAGE.show) { // la cámara se pone delante, como en una foto
          fishing.set(false);
          lookBack = rig.look.yaw;
          rig.show(self.yaw + 0.4, -0.06);
        } else if (stage === STAGE.show) rig.show(lookBack, 0);
      }
      if (role === ROLE.hold && self.role === ROLE.walk) rig.show(0, 0);

      if (!api.sailing) {
        hull.follow(pilot(), crew.get(pilot()).s, boat, dt);
        Object.assign(previous, boat);
      } else hull.own();
      document.body.classList.toggle('steering', self.role === ROLE.drive);
      if ((sent += dt) >= SEND) {
        sent %= SEND;
        room.state(pack(describe(), values));
      }
    },
    /** Un paso de la física del bote. Sin nadie al timón se detiene suavemente. */
    step(control, lobby, dt) {
      const steering = self.steering && helm.driver === room.me();
      stepBoat(boat, steering ? control : COAST, lobby, dt);
      if (steering) return;
      const keep = Math.exp(-0.55 * dt);
      boat.vx *= keep;
      boat.vz *= keep;
      boat.omega *= keep;
    },
    /** Con el bote colocado y antes de la cámara. */
    aim(pose) {
      if (Math.hypot(pose.x - before.x, pose.z - before.z) < 3) fishing.carry(before, pose); // lo que hay en el agua va con el bote
      Object.assign(before, { x: pose.x, z: pose.z, heading: pose.heading });
      const k = mine.crouch;
      const h = room.captain(room.me()) === 'emma' ? 0.95 : 1;
      rig.seat([self.x + self.side * (0.035 + 0.1 * k), 0.05 + HEAD * h - 0.2 * k, self.z], -self.side * Math.PI / 2, -0.22 * k);
      rig.deck = self.role === ROLE.drive && self.steering ? null : mine.heart(point);
    },
    /** Dibuja a todos. Va después de la cámara. */
    draw(dt, pose, camera, pixel) {
      if (rig.blend < 0.72) fishing.taken();
      describe();
      mine.update(dt, wire, pose, rig.blend < 0.72 && placed, pixel);
      const taken = []; // sitios de los nombres: si dos coinciden, uno sube
      for (const [id, c] of crew) {
        const { person, label, s } = c;
        if (!s) continue;
        person.update(dt, s, { x: pose.x, z: pose.z, heading: pose.heading, rudder: boat.rudder }, true, pixel);
        person.top(point).project(camera);
        const shown = playing && point.z < 1 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.1;
        if (label.hidden === shown) label.hidden = !shown;
        if (!shown) continue;
        const x = ((point.x + 1) / 2) * innerWidth;
        const top = ((1 - point.y) / 2) * innerHeight;
        let up = 0;
        for (const p of taken) if (Math.abs(p.x - x) < 130 && Math.abs(p.y - top + up) < 32) up = top - p.y + 34;
        c.y += (up - c.y) * (1 - Math.exp(-8 * dt));
        taken.push({ x, y: top - up });
        label.style.transform = `translate(${x.toFixed(1)}px, ${(top - c.y).toFixed(1)}px) translate(-50%, -100%)`;
        label.classList.toggle('talking', room.talking(id));
      }
      showButtons();
    },
  };
  // Al apagar la pantalla o cambiar de aplicación nadie llevaría el bote: el timón queda libre.
  document.addEventListener('visibilitychange', () => { if (document.hidden && running && helm.driver === room.me()) ask(false); });
  return api;
}
