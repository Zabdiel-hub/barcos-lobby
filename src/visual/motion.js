// Cabeceo, balanceo y flotación. Lee el estado de la simulación, nunca lo escribe.
import { LENGTH } from './hull.js';
import { waveHeight } from './waves.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ramp = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0, 1);

/** Muelle amortiguado en subpasos: estable aunque caigan los FPS. */
function spring(state, target, stiffness, damping, dt) {
  const steps = Math.ceil(dt / 0.01);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    state.velocity += ((target - state.value) * stiffness - state.velocity * damping) * h;
    state.value += state.velocity * h;
  }
  return state.value;
}

export function createMotion() {
  const pitch = { value: 0, velocity: 0 };
  const roll = { value: 0, velocity: 0 };
  const heave = { value: 0, velocity: 0 };
  let smoothSpeed = 0;
  const out = {
    pitch: 0, roll: 0, heave: 0, speed: 0, turn: 0, splash: 0,
    foam: { bow: 0, stern: 0, around: 0, turn: 0 },
  };

  /** pose: pose interpolada · boat: estado de la simulación · input: controles. */
  return function update(pose, boat, input, time, dt) {
    if (dt <= 0) return out;
    const sin = Math.sin(pose.heading);
    const cos = Math.cos(pose.heading);
    const speed = -sin * boat.vx - cos * boat.vz;
    const slip = cos * boat.vx - sin * boat.vz;
    const at = (f, r) => waveHeight(pose.x - sin * f + cos * r, pose.z - cos * f - sin * r, time);

    const half = LENGTH * 0.42;
    const bow = at(half, 0);
    const stern = at(-half, 0);
    const right = at(0, 0.3);
    const left = at(0, -0.3);

    // Aceleración a partir de una velocidad filtrada: sin saltos entre pasos de física.
    const before = smoothSpeed;
    smoothSpeed += (speed - smoothSpeed) * (1 - Math.exp(-9 * dt));
    const accel = clamp((smoothSpeed - before) / dt, -9, 9);
    const turning = clamp(boat.omega * speed, -5, 5);

    // Acelerar levanta la proa, frenar la hunde; al girar se inclina hacia dentro.
    out.pitch = spring(pitch, 1.4 * Math.atan2(bow - stern, 2 * half) + accel * 0.021 + Math.abs(speed) * 0.008, 45, 7, dt);
    out.roll = spring(roll, 1.3 * Math.atan2(right - left, 0.6) + turning * 0.03, 40, 6, dt);
    out.heave = spring(heave, (bow + stern + right + left) / 4, 80, 13, dt);

    const fast = Math.abs(speed);
    const braking = input.brake ? ramp(fast + Math.abs(slip), 0.3, 2.5) : 0;
    out.speed = speed;
    out.turn = clamp(boat.omega / 1.6, -1, 1);
    out.foam.bow = ramp(speed, 0.7, 4) * 0.8;
    out.foam.stern = Math.max(ramp(fast, 0.4, 3.5) * 0.7, Math.abs(input.throttle) * (input.brake ? 0 : 0.35));
    out.foam.around = braking;
    out.foam.turn = clamp(slip * 0.8, -0.9, 0.9);
    out.splash = clamp(ramp(speed, 1.8, 4.6) * 0.45 + braking * 0.9 + ramp(Math.abs(slip), 0.6, 1.8) * 0.4, 0, 1.2);
    return out;
  };
}
