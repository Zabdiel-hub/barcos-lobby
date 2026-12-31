// Lo que cada jugador cuenta de sí mismo 18 veces por segundo, y cómo se suaviza al recibirlo.
// Todo va respecto al bote, menos el propio bote. Va el estado completo, no los cambios: quien llega
// tarde o pierde un mensaje ve lo mismo que los demás con el siguiente.
const DELAY = 0.16;   // s por detrás: hay siempre dos mensajes entre los que mezclar
const MAX_JUMP = 1.2; // unidades: más que eso no es un movimiento, es otro sitio
const TAU = Math.PI * 2;
const wrap = (a) => a - Math.round(a / TAU) * TAU;

export const ROLE = { walk: 0, drive: 1, fish: 2, hold: 3 };
export const STAGE = { take: 0, show: 1, carry: 2, release: 3 };
export const PHASES = ['off', 'ready', 'charge', 'swing', 'flight', 'wait', 'bite', 'hooked', 'landed', 'broken'];

// Cómo se mezcla cada dato: L lineal · A ángulo · S salta · C reloj que sigue corriendo
const FIELDS = [
  ['t', 'S'],
  ['x', 'L'], ['z', 'L'], ['yaw', 'A'],
  ['role', 'S'], ['stage', 'S'], ['clock', 'C'], ['side', 'S'],
  ['phase', 'S'], ['lift', 'L'], ['force', 'L'], ['crank', 'L'],
  ['lx', 'P'], ['ly', 'P'], ['lz', 'P'],
  ['fishYaw', 'A'], ['hang', 'L'], ['roll', 'L'], ['bend', 'L'], ['pitch', 'L'], ['wild', 'L'],
  ['species', 'S'], ['length', 'S'], ['serial', 'S'],
  ['bx', 'B'], ['bz', 'B'], ['heading', 'L'], ['speed', 'L'], ['omega', 'L'], ['rudder', 'L'],
];
export const SIZE = FIELDS.length;
const INDEX = Object.fromEntries(FIELDS.map(([name], i) => [name, i]));

export function pack(state, out = new Float32Array(SIZE)) {
  FIELDS.forEach(([name], i) => { out[i] = state[name] ?? 0; });
  return out;
}
/** ¿Se puede fiar uno de este mensaje? */
export function valid(v) {
  if (v.length !== SIZE) return false;
  for (const n of v) if (!Number.isFinite(n) || Math.abs(n) > 1e6) return false;
  return Math.abs(v[INDEX.x]) < 2 && Math.abs(v[INDEX.z]) < 3 && v[INDEX.length] >= 0 && v[INDEX.length] < 6;
}

/** Mensajes recibidos -> estado suave en cada fotograma. */
export function createStream() {
  const list = [];
  let offset = Infinity; // reloj de aquí menos reloj del otro, con el menor retraso visto
  const out = {};
  return {
    push(v, now) {
      if (!valid(v)) return false;
      const last = list[list.length - 1];
      if (last && v[0] <= last[0]) return false; // llegó tarde
      offset = Math.min(offset + 0.0005, now - v[0]);
      list.push(Float32Array.from(v));
      if (list.length > 24) list.shift();
      return true;
    },
    /** s desde el último mensaje. */
    silence: (now) => (list.length ? now - offset - list[list.length - 1][0] : Infinity),
    get latest() { return list[list.length - 1] ?? null; },
    at(now) {
      if (!list.length) return null;
      const t = now - offset - DELAY;
      while (list.length > 2 && list[1][0] <= t) list.shift();
      const [a, b = a] = list;
      const span = b[0] - a[0];
      const k = span > 0 ? Math.min(1, Math.max(0, (t - a[0]) / span)) : 1;
      const past = k >= 1 ? b : a; // lo que no se mezcla cambia al llegar su momento
      const far = (i) => Math.hypot(b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2]) > MAX_JUMP;
      const jump = far(INDEX.lx);
      const leap = Math.hypot(b[INDEX.bx] - a[INDEX.bx], b[INDEX.bz] - a[INDEX.bz]) > 1.5 + span * 8;
      FIELDS.forEach(([name, kind], i) => {
        if (kind === 'S' || (kind === 'P' && jump) || (kind === 'B' && leap)) out[name] = past[i];
        else if (kind === 'C') out[name] = past[i] + Math.min(0.5, Math.max(0, t - past[0]));
        else if (kind === 'A') out[name] = a[i] + wrap(b[i] - a[i]) * k;
        else out[name] = a[i] + (b[i] - a[i]) * k;
      });
      // Sin noticias, el bote sigue un poco con la inercia.
      const over = Math.min(0.3, Math.max(0, t - b[0]));
      if (over > 0) {
        out.heading += out.omega * over;
        out.bx -= Math.sin(out.heading) * out.speed * over;
        out.bz -= Math.cos(out.heading) * out.speed * over;
      }
      return out;
    },
  };
}

/**
 * Posición única del bote para quien no lo lleva. Al cambiar de conductor los relojes no coinciden:
 * la diferencia se reparte en unas décimas y el bote no da un salto.
 */
export function createHull() {
  const gap = { x: 0, z: 0, heading: 0 };
  let source = null;
  return {
    /** from: id de quien lleva el bote · s: su estado · boat: se escribe aquí. */
    follow(from, s, boat, dt) {
      if (from !== source) {
        source = from;
        Object.assign(gap, { x: boat.x - s.bx, z: boat.z - s.bz, heading: wrap(boat.heading - s.heading) });
        if (Math.hypot(gap.x, gap.z) > 6) gap.x = gap.z = gap.heading = 0; // acaba de llegar
      }
      const keep = Math.exp(-4 * dt);
      gap.x *= keep;
      gap.z *= keep;
      gap.heading *= keep;
      boat.heading += wrap(s.heading + gap.heading - boat.heading);
      boat.x = s.bx + gap.x;
      boat.z = s.bz + gap.z;
      boat.vx = -Math.sin(boat.heading) * s.speed;
      boat.vz = -Math.cos(boat.heading) * s.speed;
      boat.omega = s.omega;
      boat.rudder = s.rudder;
    },
    /** Ahora lo lleva uno mismo. */
    own() { source = null; },
  };
}

/** Punto del mundo -> ejes del bote, y al revés. Solo el plano: la altura no cambia. */
export const toBoat = (b, x, z) => {
  const [dx, dz, s, c] = [x - b.x, z - b.z, Math.sin(b.heading), Math.cos(b.heading)];
  return [c * dx - s * dz, s * dx + c * dz];
};
export const toSea = (b, x, z) => {
  const [s, c] = [Math.sin(b.heading), Math.cos(b.heading)];
  return [b.x + c * x + s * z, b.z - s * x + c * z];
};
