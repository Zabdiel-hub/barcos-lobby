// Une el modo pesca: entrada, cámara, simulación, dibujo, sonido e interfaz.
import { kilos as formatKilos } from '../format.js';
import { waveHeight } from '../visual/waves.js';
import { effectsOf } from '../rods/effects.js';
import { FishingSystem } from './FishingSystem.js';
import { LANDING } from './settings.js';
import { createHud } from './hud.js';
import { createFishingView } from './view/index.js';

const STEP = 1 / 120;
const RAISE_FROM = 0.72; // punto de la transición en el que asoman las manos
const ANCHORED = Object.freeze({ throttle: 0, steer: 0, brake: true });

const DRAG = 2.6; // cuánto gira la vista al arrastrar el dedo de lado a lado
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** canvas y elementos del HUD · rig: CameraController · view: capa visual del barco · sound: src/audio.
 * waters: zona navegable, { fishable(x, z, margen), speciesAt?, patience?, predator?, night?, mangrove? }.
 * hands: las manos ya descargadas (loadHands).
 * onCatch(captura): se llama una vez por pez sacado y devuelve una línea para su ficha. */
export function createFishingMode({ canvas, hud: elements, rig, view, sound, waters, hands, onCatch = () => '' }) {
  const hud = createHud(elements);
  const water = (x, z) => waveHeight(x, z, view.shared.uTime.value);
  let accumulator = 0;
  let churnTime = 0;
  let pose = null;
  let touching = false;

  const events = {
    phase({ phase }) {
      hud.setPhase(phase);
      if (phase === 'hooked') hud.clear();
    },
    cast: () => sound.cast(),
    splash({ x, z, strength }) {
      view.splash(x, z, strength);
      sound.splash(strength);
    },
    bite() {
      rig.shake(0.55);
      hud.say(`¡Ha picado! ${touching ? 'Mantén el dedo' : 'Mantén clic'} ya`, system.reaction);
    },
    limit() { // solo con una caña que avisa
      rig.shake(0.3);
      hud.say(`¡${touching ? 'Levanta el dedo' : 'Suelta el clic'}! La caña está al límite`, 0.9);
    },
    snap({ x, z, why }) {
      rig.shake(0.6);
      sound.snap();
      view.splash(x, z, 0.6);
      hud.say({
        late: '¡Tarde! El pez rompió la cuerda y se fue',
        empty: 'Dejaste de recoger: el pez rompió la cuerda y se fue',
        tension: 'Demasiada tensión: se rompió la cuerda',
      }[why], 2.6);
    },
    stolen({ fish, by }) {
      rig.shake(0.7);
      sound.snap();
      const name = by === 'shark' ? 'tiburón' : 'cocodrilo';
      hud.say(fish ? `¡El ${name} se llevó tu pez!` : `El ${name} se comió la carnada`, 3);
    },
    landed() {},
    landing({ stage }) {
      hud.setPhase(stage === 'hold' ? 'hold' : 'landed');
      const { species, length, weight } = system.catch;
      if (stage === 'lift') sound.rise();
      if (stage === 'away') hud.clear();
      if (stage !== (system.alongside ? 'hold' : 'lift')) return;
      const extra = onCatch(system.catch);
      const kilos = formatKilos(weight);
      const time = LANDING.hold + (stage === 'lift' ? system.landing.liftTime : 0);
      hud.say(`${species.name}\n${kilos} kg · ${Math.round(length * 100)} cm${extra ? `\n${extra}` : ''}`, time, true);
    },
    flop: ({ strength, size }) => sound.flop(strength, size),
    drip({ x, z }) {
      view.drip(x, system.lure.y - system.landing.length, z);
      sound.drip();
    },
  };
  const system = new FishingSystem({ water, inside: waters.fishable, speciesAt: waters.speciesAt, patience: waters.patience, predator: waters.predator, night: waters.night, mangrove: waters.mangrove, emit: (name, data) => events[name](data) });
  const scene = createFishingView(view, system.line.count, hands);

  function toggle() {
    if (rig.inMenu) return;
    sound.unlock();
    if (api.gate) api.gate(); else set(!rig.firstPerson);
  }
  function set(on) {
    rig.setFirstPerson(on);
    if (rig.firstPerson) canvas.classList.add('fishing');
    else leave();
  }
  function leave() {
    canvas.classList.remove('fishing');
    if (system.phase !== 'off') system.end();
  }
  const release = () => {
    if (system.held && pose) system.release(rig.aim(pose));
  };

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyF' || e.code === 'KeyE') toggle();
  });
  // Con ratón la vista sigue al cursor; con el dedo se arrastra desde donde se toca.
  let finger = null;
  let last = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || system.phase === 'off' || finger !== null) return;
    finger = e.pointerId;
    last = { x: e.clientX, y: e.clientY };
    sound.unlock();
    system.press();
  });
  function lift(e) {
    if (e.pointerId !== undefined && e.pointerId !== finger) return; // otro dedo
    finger = null;
    release();
    sound.unlock(); // iOS solo activa el audio al levantar el dedo
  }
  addEventListener('pointerup', (e) => { if (e.button === 0) lift(e); });
  addEventListener('pointercancel', lift);
  addEventListener('blur', lift);
  addEventListener('pointermove', (e) => {
    if (!rig.firstPerson) return;
    if (e.pointerType === 'touch') {
      if (e.pointerId !== finger) return;
      rig.pointer.x = clamp(rig.pointer.x + ((e.clientX - last.x) / innerWidth) * DRAG, -1, 1);
      rig.pointer.y = clamp(rig.pointer.y + ((e.clientY - last.y) / innerHeight) * DRAG, -1, 1);
      last = { x: e.clientX, y: e.clientY };
      return;
    }
    rig.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    rig.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  });

  const api = {
    toggle, set,
    /** En el bote compartido la tecla de pescar pasa por aquí: antes hay que ir a la borda. */
    gate: null,
    /** Deja más tiempo el pez a la vista, para poder agarrarlo. */
    set patient(on) { system.landing.extra = on ? 5 : 0; },
    guide: hud.guide,
    get caught() { return system.catch; },
    get canGrab() { return system.phase === 'landed' && system.landing.stage === 'hold' && rig.firstPerson; },
    /** El pez pasa del sedal a las manos. */
    take() {
      hud.clear();
      system.end();
      scene.take(system);
    },
    /** El personaje ya se ve por fuera con el pez: se acaba la vista de las manos. */
    taken: scene.taken,
    /** El bote se mueve: el señuelo, el pez y el sedal van con él. a, b: { x, z, heading }. */
    carry(a, b) { if (system.phase !== 'off') system.carry(a, b); },
    /** Lo que ven los demás de esta caña. */
    report(out) {
      const { fish, lure, landing, phase } = system;
      const landed = phase === 'landed';
      const from = landed && !landing.hooked ? landing.mouth : lure;
      out.phase = phase;
      out.lx = from.x;
      out.ly = from.y;
      out.lz = from.z;
      out.fishYaw = fish.heading;
      out.hang = landed ? landing.hang : 0;
      out.roll = landed ? landing.roll : 0;
      out.wild = landed ? landing.struggle : system.airborne ? 1 : fish.pull * 0.6;
      out.bend = landed ? 0.5 * landing.struggle * Math.sin(landing.beat) : 0;
      out.pitch = system.airborne ? Math.atan2(fish.rise, 1.4) : 0;
      return scene.report(out);
    },
    get phase() { return system.phase; },
    /** Cambia de caña: su aspecto y lo que hace. id: src/rods/list.js, o null. */
    equip(id) {
      system.rod = effectsOf(id);
      scene.equip(id);
    },
    /** Piel y manga de las manos en primera persona. */
    dress: scene.dress,
    useTouchHelp() {
      touching = true;
      hud.useTouch();
    },
    /** Aviso breve, salvo en plena pelea o con la ficha de un pez a la vista. */
    announce(text, time) {
      if (['off', 'ready', 'charge', 'wait'].includes(system.phase)) hud.say(text, time);
    },

    /** Mandos que recibe el barco: los del jugador, o el ancla mientras se pesca. */
    control: (input) => (rig.firstPerson ? ANCHORED : input),

    /** Vuelve de golpe a manejar (al reiniciar la posición). */
    cancel: leave,

    update(hull, boatPose, dt) {
      pose = boatPose;
      const fighting = system.phase === 'bite' || system.phase === 'hooked';
      const bearing = Math.atan2(-(system.fish.x - rig.camera.position.x), -(system.fish.z - rig.camera.position.z));
      rig.focus = fighting ? wrap(bearing - pose.heading - rig.facing) : 0;
      rig.update(hull, pose, dt);

      const raise = Math.max(0, (rig.blend - RAISE_FROM) / (1 - RAISE_FROM));
      scene.animate(system, rig.camera, raise, fighting ? wrap(bearing - pose.heading - rig.facing - rig.yaw) : 0, dt);
      if (raise > 0 && rig.firstPerson && system.phase === 'off' && !scene.taking) system.begin(scene.tip);

      if (system.phase !== 'off') {
        accumulator = Math.min(accumulator + dt, 0.1);
        for (; accumulator >= STEP; accumulator -= STEP) system.update(STEP, scene.tip);
      }
      scene.draw(system, rig.camera, canvas.height, raise, dt);

      // El pez remueve la superficie: estela continua y chapoteos en los sprints.
      const { fish } = system;
      const speed = Math.hypot(fish.vx, fish.vz);
      const hooked = system.phase === 'hooked';
      if (hooked && speed > 0.5 && !system.airborne) {
        const strength = Math.min(1, speed / 3.2);
        view.churn(fish.x, fish.z, strength);
        churnTime -= dt * strength;
        if (fish.mode === 'sprint' && churnTime <= 0) {
          churnTime = 0.22 + Math.random() * 0.35;
          view.splash(fish.x, fish.z, 0.45 + 0.35 * strength);
        }
      }
      const pace = hooked ? 1 - 0.6 * fish.pull : system.phase === 'landed' ? 0.5 : 1;
      sound.update(dt, system.reeling ? pace : 0, hooked && !system.reeling ? Math.max(0, fish.pull - 0.4) / 0.6 : 0);
      hud.update(dt, fighting, system.tension);
    },
  };
  return api;
}
