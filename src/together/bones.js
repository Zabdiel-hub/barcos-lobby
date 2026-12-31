// Lleva una mano o un pie a un punto del mundo con dos huesos, y la orienta. Vale para brazos y piernas.
import * as THREE from '../three.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createLimb(upper, lower, end) {
  const long = lower.position.length();
  const short = end.position.length();
  const restLong = lower.position.clone().normalize();
  const restShort = end.position.clone().normalize();
  const [goal, line, bow, joint, way] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const [world, first, second, undo, last] = Array.from({ length: 5 }, () => new THREE.Quaternion());
  /**
   * target: punto del mundo para el extremo · pole: hacia dónde se dobla, en el mundo
   * turn: orientación del extremo en el mundo · k: 0 deja la postura, 1 llega del todo.
   */
  return function reach(target, pole, turn, k = 1) {
    if (k <= 0) return;
    const { parent } = upper;
    parent.updateWorldMatrix(true, false);
    parent.worldToLocal(goal.copy(target));
    parent.getWorldQuaternion(world).invert();
    line.subVectors(goal, upper.position);
    const d = clamp(line.length(), Math.abs(long - short) + 0.03, (long + short) * 0.997);
    line.normalize();
    const along = (long * long - short * short + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, long * long - along * along));
    bow.copy(pole).applyQuaternion(world);
    bow.addScaledVector(line, -bow.dot(line)).normalize();
    joint.copy(line).multiplyScalar(along).addScaledVector(bow, out);
    first.setFromUnitVectors(restLong, way.copy(joint).normalize());
    undo.copy(first).invert();
    way.copy(line).multiplyScalar(d).sub(joint).applyQuaternion(undo).normalize();
    second.setFromUnitVectors(restShort, way);
    last.copy(second).invert().multiply(undo).multiply(world).multiply(turn);
    upper.quaternion.slerp(first, k);
    lower.quaternion.slerp(second, k);
    end.quaternion.slerp(last, k);
  };
}

/**
 * Pies plantados: cada pie se queda clavado en su sitio de la cubierta y solo se mueve dando un paso.
 * Así no resbalan nunca, se ande hacia donde se ande. Medidas en ejes del bote. Sin gráficos.
 */
export function createFeet(unit) {
  const APART = 0.1 * unit;
  const feet = [1, -1].map((side) => ({ side, x: 0, z: 0, y: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, k: 1, time: 0.3 }));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let ready = false;
  let rest = 0;
  let last = 1;
  const speed = { x: 0, z: 0 };
  const before = { x: 0, z: 0 };
  function aim(f, p, ahead, wide) {
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    const w = f.side * APART * wide;
    return [p.x + c * w + s * p.reach + speed.x * ahead, p.z - s * w + c * p.reach + speed.z * ahead];
  }
  return {
    feet, speed,
    /** Los pone de golpe donde toca. */
    plant(p) {
      ready = false;
      this.update(0, p);
    },
    /** p: { x, z, yaw, reach: cuánto por delante van los pies (sentado), wide }. */
    update(dt, p) {
      if (!ready) {
        speed.x = speed.z = 0;
        for (const f of feet) {
          [f.x, f.z] = aim(f, p, 0, p.wide);
          f.yaw = p.yaw;
          f.k = 1;
          f.y = 0;
        }
        ready = true;
      } else if (dt > 0) {
        const k = 1 - Math.exp(-14 * dt);
        speed.x += ((p.x - before.x) / dt - speed.x) * k;
        speed.z += ((p.z - before.z) / dt - speed.z) * k;
      }
      Object.assign(before, { x: p.x, z: p.z });
      const pace = Math.hypot(speed.x, speed.z) / unit; // m/s
      const moving = pace > 0.12;
      rest = moving ? 0 : rest + dt;
      for (const f of feet) {
        if (f.k >= 1) continue;
        f.k = Math.min(1, f.k + dt / f.time);
        const [x, z] = aim(f, p, moving ? f.time * (1 - f.k) + f.time * 0.5 : 0, p.wide);
        const e = f.k * f.k * (3 - 2 * f.k);
        f.x = f.fx + (x - f.fx) * e;
        f.z = f.fz + (z - f.fz) * e;
        f.yaw = f.fyaw + wrap(p.yaw + f.side * p.splay - f.fyaw) * e;
        f.y = Math.sin(Math.PI * f.k) * (moving ? 0.075 : 0.045);
      }
      if (feet.some((f) => f.k < 1)) return;
      // Da el paso el pie que esté más lejos de su sitio; al andar, siempre alternando.
      let worst = null;
      let most = 0;
      for (const f of feet) {
        const [x, z] = aim(f, p, 0, p.wide);
        const off = Math.hypot(f.x - x, f.z - z) / unit + Math.abs(wrap(p.yaw + f.side * p.splay - f.yaw)) * 0.16 - (moving && f.side === last ? 0.12 : 0);
        if (off > most) [worst, most] = [f, off];
      }
      if (worst && most > (moving ? 0.1 : rest > 0.15 ? 0.045 : 0.09)) {
        Object.assign(worst, { fx: worst.x, fz: worst.z, fyaw: worst.yaw, k: 0, time: Math.min(0.36, Math.max(0.25, 0.4 - 0.08 * pace)) });
        last = worst.side;
      }
    },
  };
}
