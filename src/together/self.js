// El personaje propio a bordo: camina, va al timón, pesca en la borda y carga peces. Solo reglas:
// quién maneja lo decide helm.js y cómo se ve, person.js.
import { SEAT, HELM, WALK, benchAt, clamp, firstSpot, freeSpot, keepIn, makeRoom, railSide, walkHalf, wrap } from './deck.js';
import { holdState, isBig } from './carry.js';
import { ROLE, STAGE } from './wire.js';

const PACE = 0.42;      // unidades/s andando: 1.4 m/s
const HURRY = 0.5;      // al ir solo a un sitio
const SLOW = 0.6;       // con un pez en brazos
const SIT = 0.75;       // s en sentarse

export function createSelf() {
  const me = {
    x: 0, z: 0, yaw: Math.PI, role: ROLE.walk, stage: 0, clock: 0, side: 1, fish: null, vx: 0, vz: 0,
    /** Sentado y con la mano en el timón: ya puede mandar. */
    get steering() { return me.role === ROLE.drive && sit >= 1; },
    /** En la borda, listo para la caña. */
    get ready() { return me.role === ROLE.fish && Math.hypot(me.x - goal.x, me.z - goal.z) < 0.03; },
    /** Ocupado en una animación que no se puede cortar. */
    get busy() { return sit > 0 && me.role !== ROLE.drive ? true : me.role === ROLE.hold && (me.stage === STAGE.take || me.stage === STAGE.release); },
    /** Lado de la borda en el que podría soltar el pez ahora, o 0. */
    get dropSide() { return me.role === ROLE.hold && me.stage === STAGE.carry ? railSide(me) : 0; },
    place(i) { reset(firstSpot(i)); },
    arrive(others) { reset(freeSpot(others)); },

    drive() {
      if (me.role === ROLE.hold || me.busy) return false;
      set(ROLE.drive);
      return true;
    },
    /** side: banda, o 0 para la más a mano. */
    fishing(side = 0) {
      if (me.role === ROLE.hold || me.busy) return false;
      const facing = Math.sin(me.yaw);
      me.side = side || (Math.abs(facing) > 0.5 ? Math.sign(facing) : Math.sign(me.x) || 1);
      set(ROLE.fish);
      goal.z = clamp(me.z, WALK.front + 0.06, WALK.back - 0.08);
      goal.x = me.side * walkHalf(goal.z);
      return true;
    },
    walk() {
      if (me.role === ROLE.hold) return;
      set(ROLE.walk);
    },
    /** fish: { species, length, serial }. Solo se puede con la caña en la mano y un pez a la vez. */
    grab(fish) {
      if (me.role !== ROLE.fish || me.fish) return false;
      me.fish = { ...fish };
      set(ROLE.hold);
      me.stage = STAGE.take;
      goal.x = me.x;
      goal.z = me.z;
      return true;
    },
    /** Termina antes la pose de la foto. */
    endShow() { if (me.role === ROLE.hold && me.stage === STAGE.show) next(STAGE.carry); },
    drop() {
      const side = me.dropSide;
      if (!side) return false;
      me.side = side;
      goal.z = me.z;
      goal.x = side * walkHalf(me.z);
      next(STAGE.release);
      return true;
    },

    /** want: { x, z } en ejes del bote, -1..1 · others: [{ x, z }] · aim: rumbo de la caña, en ejes del bote. */
    update(dt, want, others, aim) {
      me.clock += dt;
      if (me.role !== ROLE.drive && sit > 0) { // se levanta antes de nada
        sit = Math.max(0, sit - dt / SIT);
        sitDown();
        return;
      }
      if (me.role === ROLE.drive) {
        if (sit > 0 || goTo(HELM, dt)) {
          turn(sit > 0 ? SEAT.yaw : Math.PI, dt, 7);
          if (sit === 0 && Math.abs(wrap(me.yaw - Math.PI)) > 0.35) return;
          sit = Math.min(1, sit + dt / SIT);
          sitDown();
        }
        return;
      }
      if (me.role === ROLE.fish) {
        if (goTo(goal, dt)) turn(aim ?? me.side * Math.PI / 2, dt, 9);
        makeRoom(me, others, dt);
        return;
      }
      if (me.role === ROLE.hold && me.stage !== STAGE.carry) {
        const s = holdState(me.stage, me.clock, me.fish.length);
        if (me.stage !== STAGE.show) {
          // Arrodillado en la banca queda más cerca del agua.
          const knee = me.side * (benchAt(goal.z) + 0.03);
          const k = 1 - Math.exp(-dt * 9);
          me.x += (goal.x + (knee - goal.x) * s.kneel - me.x) * k;
          turn(me.side * Math.PI / 2, dt, 6);
        }
        if (!s.done) return;
        if (me.stage === STAGE.take) next(STAGE.show);
        else if (me.stage === STAGE.show) next(STAGE.carry);
        else {
          me.fish = null;
          set(ROLE.walk);
        }
        return;
      }
      const top = me.fish ? PACE * (isBig(me.fish.length) ? SLOW * 0.8 : SLOW) : PACE;
      const long = Math.max(1, Math.hypot(want.x, want.z));
      const k = 1 - Math.exp(-dt * 9);
      me.vx += ((want.x / long) * top - me.vx) * k;
      me.vz += ((want.z / long) * top - me.vz) * k;
      me.x += me.vx * dt;
      me.z += me.vz * dt;
      makeRoom(me, others, dt);
      if (Math.hypot(want.x, want.z) > 0.12) turn(Math.atan2(want.x, want.z), dt, me.fish ? 4.5 : 8);
    },
  };
  const goal = { x: 0, z: 0 };
  let sit = 0;

  function reset(spot) {
    Object.assign(me, spot, { yaw: Math.PI, role: ROLE.walk, stage: 0, clock: 0, fish: null, vx: 0, vz: 0 });
    sit = 0;
  }
  function set(role) {
    me.role = role;
    me.clock = me.stage = me.vx = me.vz = 0;
  }
  function next(stage) {
    me.stage = stage;
    me.clock = me.vx = me.vz = 0;
  }
  function turn(to, dt, rate) { me.yaw = wrap(me.yaw + wrap(to - me.yaw) * (1 - Math.exp(-rate * dt))); }
  function sitDown() {
    const e = sit * sit * (3 - 2 * sit);
    me.x = HELM.x + (SEAT.x - HELM.x) * e;
    me.z = HELM.z + (SEAT.z - HELM.z) * e;
  }
  /** Anda hacia un sitio, primero al pasillo. Devuelve si ya llegó. */
  function goTo(p, dt) {
    const dx = p.x - me.x;
    const dz = p.z - me.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.012) return true;
    const step = Math.min(d, HURRY * dt * Math.min(1, 0.25 + d / 0.08));
    me.x += (dx / d) * step;
    me.z += (dz / d) * step;
    keepIn(me);
    if (d > 0.06) turn(Math.atan2(dx, dz), dt, 9);
    return d < 0.03;
  }
  return me;
}
