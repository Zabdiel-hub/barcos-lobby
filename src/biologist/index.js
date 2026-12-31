// Martín, el biólogo marino: espera en su muelle, viaja adonde salen las ballenas, bucea un minuto, vuelve
// a bordo y paga. Cada destino se da como par ordenado (trip.js) y no se marca en el mapa. Don Pelícano da el aviso (src/pelican/index.js).
import * as THREE from '../three.js';
import { createPlane } from '../chart/plane.js';
import { colones, pair } from '../format.js';
import { sheerY } from '../visual/panga.js';
import { hullHalf } from '../visual/hull.js';
import { createActor } from './actor.js';
import { BIOLOGIST, createPuppet } from '../pelican/puppet.js';
import { DIVE, DIVE_AT, DOCK, PAY, createTrip } from './trip.js';

const PIER = 'bote_jimenez';  // muelle del Pueblo Civil en golfito_map.json
const NEAR = 2;               // unidades (44 m, 0.04 km): radio del círculo donde se bucea
const RING = 1.2;             // y del que se ve junto al muelle
const SEEN = [5, 8];          // los círculos se ven enteros a menos de 110 m y desaparecen a 180 m
const DECK = 1.35;            // m: altura del muelle de madera (golfito_props.js)
const REACH = 1.45;           // unidades entre el muelle y la borda (o la proa) que salva de un salto
const CLOSE = 3;              // más o menos arrimado: si para aquí sin llegar, le pide acercarse
const SLOW = 0.6;             // m/s: por debajo se considera parado
const WAITS = 0.9;            // punto del muelle donde espera, de la orilla (0) a la punta (1)
const FLOOR = 0.05;
const SEAT = { at: [0.1, FLOOR, 0.31], yaw: Math.PI - 0.35 };
const LEDGE = 0.3;           // z de la borda por donde entra y sale del agua
const WHALE = 9;              // s después de tirarse pasa una ballena
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** pelican: de createPelican · wildlife: para llamar a la ballena · canTalk(): sin menús ni pesca. */
export function createBiologist({ view, camera, map, world, profile, sound, pelican, wildlife, canTalk, announce, rig }) {
  const { relief } = world;
  const M = map.prop_scale;
  const pier = world.props.find((p) => p.id === PIER);
  const plane = createPlane(relief);
  const dock = plane.toWorld(DOCK);
  const bank = plane.toWorld(DIVE_AT);
  const [a, b] = pier.path.map(relief.toWorld);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const deck = DECK * M + 0.012;
  const half = (pier.width * M) / 2;
  const onPier = (t, side = 0) => [a[0] + along[0] * long * t - along[1] * side, deck, a[1] + along[1] * long * t + along[0] * side];
  const seaward = Math.atan2(along[0], along[1]);
  const post = { at: onPier(WAITS), yaw: seaward };

  const trip = createTrip({ state: profile.guest, save: profile.save });
  const actor = createActor(view);
  const puppet = createPuppet(BIOLOGIST);
  puppet.prepare().catch((error) => console.warn('Sin el dibujo del biólogo; se puede hablar igual.', error));
  const { dialog } = pelican;
  dialog.cast.biologist = { name: 'Martín, biólogo marino', puppet, voice: 'human' };

  const fade = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fade' }));
  const head = new THREE.Vector3();
  const point = new THREE.Vector3();
  const boat = { x: 0, z: 0, speed: 0 };
  let act = null;       // escena en marcha: 'board', 'suit', 'edge', 'under', 'float', 'climb' o 'leave'
  let asked = false;    // ya preguntó: no insiste hasta que el barco vuelva a moverse
  let called = false;
  let left = 0;         // s que le quedan bajo el agua
  let bubbles = 0;
  let hint = 0;
  let side = 1;
  const site = { x: 0, z: 0 };

  const say = (text, choices, mood) => dialog.say(text, choices, mood);
  const shout = (text, time) => pelican.shout(text, time, () => project(actor.top(head)));
  function project(p) {
    p.project(camera);
    return p.z < 1 ? [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight] : null;
  }
  function talk(text, choices) {
    asked = true;
    dialog.open('biologist');
    say(text, choices);
    sound.unlock();
  }
  const later = (label = 'Todavía no') => ({ label, act: dialog.close });
  /** Funde a negro, cambia algo sin que se vea y vuelve. */
  function curtain(change) {
    fade.classList.add('on');
    setTimeout(() => {
      change();
      setTimeout(() => fade.classList.remove('on'), 180);
    }, 420);
  }

  function settle() {
    act = null;
    actor.visible = true;
    actor.wear('tourist');
    if (trip.aboard) actor.place({ ...SEAT, aboard: true, pose: 'sit' });
    else actor.place(post);
  }
  settle();

  // ---------- Muelle ----------
  const pierAt = (x, z) => clamp(((x - a[0]) * along[0] + (z - a[1]) * along[1]) / long, 0.12, 0.96);
  function toPier(x, z) {
    const [px, , pz] = onPier(clamp(((x - a[0]) * along[0] + (z - a[1]) * along[1]) / long, 0, 1));
    return Math.hypot(x - px, z - pz);
  }
  /** Sitio del barco más cercano al muelle: una banda o la proa, y el borde del muelle que le toca. */
  function crossing() {
    const doors = [[-1, 0.12], [1, 0.12], [-1, LEDGE], [1, LEDGE]].map(([s, z]) => [s * 0.17, 0.12, z]);
    doors.push([0, 0.32, -0.7]);
    view.boat.updateMatrixWorld();
    let best = null;
    for (const door of doors) {
      const p = view.boat.localToWorld(point.set(...door));
      const t = pierAt(p.x, p.z);
      const [cx, , cz] = onPier(t);
      const off = (p.x - cx) * -along[1] + (p.z - cz) * along[0];
      const edge = onPier(t, clamp(off, -half * 0.72, half * 0.72));
      const gap = Math.hypot(p.x - edge[0], p.z - edge[2]);
      if (!best || gap < best.gap) best = { door, edge, gap };
    }
    return best;
  }
  const aisle = (z) => [0, FLOOR + 0.03, z];
  function comeAboard() {
    act = 'board';
    const { edge, door, gap } = crossing();
    actor.lookAt(null);
    actor.play([
      { to: edge, speed: 0.42, pose: 'walk' },
      { to: edge, time: 0.25, pose: 'idle', then() {
        if (crossing().gap < REACH + 0.5) return;
        act = null; // el barco se fue (tecla R): vuelve a su sitio
        actor.play([{ ...stepTo(post.at), then: () => actor.place(post) }]);
      } },
      { to: door, time: 0.6 + 0.3 * gap, pose: 'stride', arc: 0.1 + 0.12 * gap, aboard: true, then: () => sound.flop(0.5, 0.6) },
      { to: aisle(0.42), speed: 0.3, pose: 'stoop' },
      { to: SEAT.at, time: 0.7, pose: 'sit', yaw: SEAT.yaw },
      { to: SEAT.at, time: 0.3, pose: 'sit', yaw: SEAT.yaw, then() {
        act = null;
        trip.board();
        shout(`¡Listo! Vamos a ${pair(DIVE_AT)}, capi.`, 6);
      } },
    ]);
  }
  const stepTo = (to) => ({ to, speed: 0.42, pose: 'walk' });
  function goAshore() {
    act = 'leave';
    const { edge, door, gap } = crossing();
    actor.play([
      { to: aisle(clamp(door[2], -0.4, 0.5)), speed: 0.3, pose: 'stoop' },
      { to: door, time: 0.4, pose: 'stoop' },
      { to: edge, time: 0.6 + 0.3 * gap, pose: 'stride', arc: 0.14 + 0.1 * gap, aboard: false },
      { to: edge, time: 0.2, pose: 'idle' },
      { ...stepTo(post.at), start: () => shout('¡Gracias, capi! Nos vemos pronto.', 5) },
      { to: post.at, time: 0.4, pose: 'wave', yaw: seaward, then() {
        act = null;
        trip.finish();
      } },
    ]);
  }

  // ---------- Buceo ----------
  const ledge = (s) => [s * (hullHalf(0.5 - LEDGE / 1.8) - 0.005), sheerY(0.5 - LEDGE / 1.8) + 0.05 - 0.5 * M, LEDGE];
  function suitUp() {
    act = 'suit';
    curtain(() => {
      // Por la banda que se ve mejor desde la cámara.
      side = view.boat.worldToLocal(point.copy(camera.position)).x < 0 ? -1 : 1;
      actor.wear('diver');
      rig.show(side * 1.15, -0.12, 0.28);
      const inward = -side * Math.PI / 2;
      actor.place({ at: ledge(side), aboard: true, yaw: inward, pose: 'edge' });
      act = 'edge';
      actor.play([
        { time: 2.4, pose: 'edge', yaw: inward, start: () => shout('Vuelvo en un minuto. ¡Al agua!', 2.3) },
        { to: [side * 0.85, -0.42, LEDGE], time: 0.95, pose: 'tuck', yaw: inward, arc: 0.1, tilt: -2.3, then: enterWater },
        { to: () => [actor.root.position.x, -1.7, actor.root.position.z], time: 2.6, pose: 'swim', yaw: 'keep', tilt: -3.3, aboard: false, then() {
          actor.visible = false;
          rig.show();
        } },
      ]);
    });
  }
  function enterWater() {
    const p = actor.position;
    Object.assign(site, { x: p.x, z: p.z });
    view.splash(p.x, p.z, 1);
    sound.splash(0.75);
    act = 'under';
    left = DIVE;
    called = false;
    bubbles = 0.4;
  }
  function surface() {
    act = 'float';
    // Sale donde bajó, pero nunca debajo del casco.
    const dx = site.x - boat.x;
    const dz = site.z - boat.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d < 1.3) Object.assign(site, { x: boat.x + (dx / d) * 1.3, z: boat.z + (dz / d) * 1.3 });
    actor.place({ at: [site.x, -1.5, site.z], yaw: Math.atan2(boat.x - site.x, boat.z - site.z), pose: 'tread' });
    actor.visible = true;
    hint = 0;
    actor.play([
      { to: [site.x, -0.42, site.z], time: 1.5, pose: 'tread', yaw: 'keep', then() {
        view.splash(site.x, site.z, 0.5);
        sound.splash(0.35);
      } },
      { to: [site.x, -0.42, site.z], time: 1.6, pose: 'hail', yaw: 'keep', floating: true },
    ]);
  }
  function climb() {
    act = 'climb';
    view.boat.updateMatrixWorld();
    side = view.boat.worldToLocal(point.set(site.x, 0, site.z)).x < 0 ? -1 : 1;
    rig.show(side * 1.0, -0.05, 0.35);
    const beside = () => view.boat.localToWorld(point.set(side * 0.62, 0, LEDGE)).toArray();
    actor.play([
      { to: beside, speed: 0.55, pose: 'swim', floating: true },
      { to: [side * 0.46, -0.3, LEDGE], time: 0.5, pose: 'climb', aboard: true, yaw: -side * Math.PI / 2 },
      { to: [side * 0.3, 0.12, LEDGE], time: 1.3, pose: 'climb', yaw: -side * Math.PI / 2, then: () => view.splash(site.x, site.z, 0.3) },
      { to: ledge(side), time: 0.6, pose: 'edge', yaw: -side * Math.PI / 2, then: () => curtain(() => {
        actor.wear('tourist');
        actor.place({ ...SEAT, aboard: true, pose: 'sit' });
        rig.show();
        act = 'pay';
      }) },
    ]);
  }
  function pay() {
    act = null;
    // Se cobra antes de hablar: si se cierra el juego aquí, el dinero ya es del jugador.
    trip.paid();
    profile.wallet.tip(PAY);
    sound.coins();
    talk(`¡Qué buceo! La ballena pasó por debajo de mí. Toma, tus ${colones(PAY)}: te los ganaste.`, [
      { label: '¡Gracias!', act: () => say(`Cuando puedas, déjame en el punto ${pair(DOCK)}. No hay prisa: puedes ir pescando.`, [{ label: 'Vamos', act: dialog.close }]) },
    ]);
  }

  // ---------- Lo que dice ----------
  function greet() {
    talk(`¡Hola! Soy Martín, biólogo marino. Necesito que alguien me lleve al punto ${pair(DIVE_AT)}. ¿Me das campo en tu bote?`, [
      { label: 'Claro, súbete', act() { dialog.close(); comeAboard(); } },
      { label: '¿Cuánto pagas?', act: () => say(`${colones(PAY)} cuando salga del agua. Es el único lugar de la bahía donde salen las ballenas, y quiero ver una de cerca.`, [
        { label: 'Trato hecho, súbete', act() { dialog.close(); comeAboard(); } }, later(),
      ]) },
      later(),
    ]);
  }
  function arrive() {
    talk('¡Aquí es! Me pongo el neopreno y la máscara, y bajo un minuto. Espérame por aquí, que luego subo.', [
      { label: 'Listo, te espero', act() { dialog.close(); suitUp(); } }, later('Un momento'),
    ]);
  }

  /** Lo que cuenta Don Pelícano. */
  pelican.addGuest({
    get calling() { return trip.step === 'offer'; },
    get goal() {
      if (act === 'under') return `Buceando: ${Math.ceil(left)} s`;
      if (act === 'float') return `Recoge al biólogo en ${pair(plane.fromWorld(site.x, site.z), 2)}`;
      return act === null ? trip.goal : '';
    },
    greeting: '¡Capi, tienes una misión! Hay un biólogo marino buscando bote.',
    label: () => (trip.step === 'offer' ? 'Cuéntame la misión' : trip.step === 'rest' ? '' : 'Sobre el biólogo…'),
    tell(back, bye) {
      if (trip.step === 'offer') {
        return say(`Te espera en el punto ${pair(DOCK)}. Quiere ver una ballena y paga bien. ¿Vas por él?`, [
          { label: 'Voy por él', act() {
            trip.accept();
            say(`¡Así se habla! Es el punto ${pair(DOCK)}: búscalo con los ejes del mapa. Primero X, a lo ancho; luego Y, hacia arriba. Al llegar, para el bote junto al muelle.`, [back, bye]);
          } }, back,
        ]);
      }
      return say({
        pickup: `Te espera en el punto ${pair(DOCK)}. Búscalo con los ejes del mapa y para el bote junto al muelle.`,
        ride: `Llévalo al punto ${pair(DIVE_AT)}. Búscalo con los ejes del mapa y para el bote dentro del círculo verde.`,
        home: `Ya te pagó. Déjalo en el punto ${pair(DOCK)} cuando te quede de paso.`,
      }[trip.step], [back, bye]);
    },
  });

  let gone = false;
  return {
    /** El barco debe quedarse quieto: alguien está subiendo o bajando. */
    get anchored() { return act !== null ? !['under', 'float'].includes(act) : dialog.isOpen && dialog.speaking === 'biologist'; },
    /** pose: barco · playing: sin menús. */
    update(dt, pose, { playing, firstPerson, absent = false }) {
      if (absent !== gone) { // en el bote compartido no viaja nadie de las misiones
        gone = absent;
        actor.visible = !absent;
      }
      if (absent) return;
      Object.assign(boat, { x: pose.x, z: pose.z, speed: Math.abs(pose.speed) });
      showRing();
      if (playing) {
        if (trip.update(dt)) pelican.shout('¡Capi! El biólogo quiere salir otra vez.', 7);
        const docked = toPier(boat.x, boat.z);
        if (boat.speed > 1.6) asked = false;
        if (act === null && !trip.aboard) actor.visible = docked < 45;
        const reachable = docked < CLOSE && boat.speed < 1.2 && crossing().gap < REACH;
        const ready = act === null && !dialog.isOpen && canTalk();
        const inBank = Math.hypot(boat.x - bank[0], boat.z - bank[1]) < NEAR;
        if (trip.step === 'pickup') {
          if (act === null) actor.setPose(docked < 14 ? 'wave' : 'idle');
          if (ready && !asked && reachable) greet();
          else if (ready && !asked && docked < CLOSE && boat.speed < 0.15 && (hint -= dt) <= 0) {
            hint = 8;
            shout('¡Hola! Arrímate un poquito más.', 5);
          }
        } else if (trip.step === 'ride') {
          if (!inBank) called = false;
          if (ready && inBank && !asked) {
            if (boat.speed < SLOW) arrive();
            else if (!called) {
              called = true;
              shout('¡Aquí es! Para el bote.', 5);
            }
          }
        } else if (trip.step === 'home' && ready && reachable) goAshore();

        if (act === 'pay' && canTalk() && !dialog.isOpen) pay();
        if (act === 'under') under(dt, firstPerson);
        else if (act === 'float' && !actor.busy) waitInWater(dt, firstPerson);
      }
      const talking = dialog.isOpen && dialog.isTalking && dialog.speaking === 'biologist';
      actor.lookAt(trip.step === 'pickup' && act === null ? view.boat.position : dialog.isOpen ? camera.position : null);
      actor.update(playing || !trip.aboard ? dt : 0, talking);
    },
  };

  /** Círculo en el agua, no en el mapa: solo se ve al llegar. Lo comparte con la misión de la boya, que va antes. */
  function showRing() {
    const { value: spot } = view.shared.uSpot;
    const goal = act !== null ? null : trip.step === 'ride' ? bank : trip.step === 'pickup' || trip.step === 'home' ? dock : null;
    if (!goal || spot.w > 0) return;
    const d = Math.hypot(boat.x - goal[0], boat.z - goal[1]);
    spot.set(goal[0], goal[1], goal === bank ? NEAR : RING, clamp((SEEN[1] - d) / (SEEN[1] - SEEN[0]), 0, 1));
  }
  function under(dt, firstPerson) {
    const before = left;
    left -= dt;
    // Burbujas: suben en racimos desde donde está.
    if ((bubbles -= dt) <= 0 && left > 1) {
      bubbles = 1.6 + Math.random() * 1.6;
      const r = Math.random() * 0.25;
      const w = Math.random() * 6.28;
      view.churn(site.x + Math.cos(w) * r, site.z + Math.sin(w) * r, 0.6);
      view.splash(site.x + Math.cos(w) * r, site.z + Math.sin(w) * r, 0.07);
    }
    if (DIVE - before < WHALE && DIVE - left >= WHALE) wildlife.call('whale');
    if (left <= 0) {
      surface();
      if (firstPerson) announce('El biólogo ya salió del agua\nVuelve al timón', 4);
    }
  }
  function waitInWater(dt, firstPerson) {
    actor.setPose('hail');
    const d = Math.hypot(boat.x - site.x, boat.z - site.z);
    if (d < 2.6 && boat.speed < SLOW && !firstPerson && !dialog.isOpen) return climb();
    if ((hint -= dt) > 0) return undefined;
    hint = 9;
    if (!firstPerson) shout(d < 2.6 ? 'Para el bote, que subo.' : '¡Aquí estoy! Acércate despacio.', 5);
    return undefined;
  }
}
