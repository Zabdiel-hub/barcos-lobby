// Por dónde se puede navegar. Da la distancia libre a la orilla, a los obstáculos y a los
// límites, y resuelve los choques del casco con ellos. La física del barco no cambia: esto actúa
// después de cada paso, con los mismos valores de amortiguación y rebote que el lobby.
import { BOAT, WALL } from '../config.js';
import { forEachWall } from '../lobby.js';

const L = BOAT.length / 2;
const B = BOAT.beam / 2;
const HULL = [[L, 0], [L * 0.4, B], [L * 0.4, -B], [-L * 0.3, B], [-L * 0.3, -B], [-L, B], [-L, -B]];
const INERTIA = (BOAT.length ** 2 + BOAT.beam ** 2) / 12;
const DRAFT = 0.4;  // unidades desde la orilla: ahí ya toca fondo
const BUCKET = 8;
export const OPEN_WATER = Object.freeze({ shape: 'square', size: 1e6 }); // lobby sin paredes para stepBoat

/** Obstáculos: cápsula { ax, az, bx, bz, r } (un círculo es una cápsula sin largo) o caja { x, z, hw, hd, turn }. */
function distanceTo(o, x, z) {
  if (o.hw !== undefined) {
    const dx = x - o.x;
    const dz = z - o.z;
    const u = Math.abs(dx * Math.cos(o.turn) - dz * Math.sin(o.turn)) - o.hw;
    const v = Math.abs(dx * Math.sin(o.turn) + dz * Math.cos(o.turn)) - o.hd;
    return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
  }
  const dx = o.bx - o.ax;
  const dz = o.bz - o.az;
  const t = Math.min(1, Math.max(0, ((x - o.ax) * dx + (z - o.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - o.ax - t * dx, z - o.az - t * dz) - o.r;
}

export function createArea(shore) {
  const buckets = new Map();
  const lines = [];

  const key = (i, j) => i * 4096 + j;
  function addObstacle(o) {
    const reach = (o.hw !== undefined ? Math.hypot(o.hw, o.hd) : o.r) + 2;
    const [x1, x2, z1, z2] = o.hw !== undefined ? [o.x, o.x, o.z, o.z] : [Math.min(o.ax, o.bx), Math.max(o.ax, o.bx), Math.min(o.az, o.bz), Math.max(o.az, o.bz)];
    for (let i = Math.floor((x1 - reach) / BUCKET); i <= Math.floor((x2 + reach) / BUCKET); i++) {
      for (let j = Math.floor((z1 - reach) / BUCKET); j <= Math.floor((z2 + reach) / BUCKET); j++) {
        if (!buckets.has(key(i, j))) buckets.set(key(i, j), []);
        buckets.get(key(i, j)).push(o);
      }
    }
  }

  /** Barrera de lado a lado. inside: un punto del lado permitido. */
  function addLine({ id, from, to, text, inside }) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const t = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    let normal = [-t[1], t[0]];
    if ((inside[0] - from[0]) * normal[0] + (inside[1] - from[1]) * normal[1] < 0) normal = [t[1], -t[0]];
    lines.push({ id, from, t, normal, length, text, closed: true });
  }

  /** Espacio libre en (x, z): negativo si ahí no cabe el barco. */
  function clearance(x, z) {
    let d = -shore(x, z) - DRAFT;
    const near = buckets.get(key(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
    if (near) for (const o of near) if (!o.off) d = Math.min(d, distanceTo(o, x, z));
    for (const line of lines) {
      if (!line.closed) continue;
      const px = x - line.from[0];
      const pz = z - line.from[1];
      const along = px * line.t[0] + pz * line.t[1];
      const side = px * line.normal[0] + pz * line.normal[1];
      if (along > -3 && along < line.length + 3 && side > -6) d = Math.min(d, side);
    }
    return d;
  }

  /** ¿Hay algo alto (ferri, casas) a menos de `margin` de este punto? Para la cámara. */
  function blocked(x, y, z, margin) {
    const near = buckets.get(key(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
    return Boolean(near?.some((o) => !o.off && o.tall > y && distanceTo(o, x, z) < margin));
  }

  /** Hacia dónde hay más sitio (vector unitario). */
  function away(x, z) {
    const e = 0.06;
    const nx = clearance(x + e, z) - clearance(x - e, z);
    const nz = clearance(x, z + e) - clearance(x, z - e);
    const l = Math.hypot(nx, nz);
    return l > 1e-6 ? [nx / l, nz / l] : [0, 1];
  }

  function collide(b, dt) {
    if (clearance(b.x, b.z) > L + WALL.cushion + 0.3) return;
    for (const [f, r] of HULL) {
      const sin = Math.sin(b.heading);
      const cos = Math.cos(b.heading);
      const rx = -sin * f + cos * r;
      const rz = -cos * f - sin * r;
      const d = clearance(b.x + rx, b.z + rz);
      if (d >= WALL.cushion) continue;
      const [nx, nz] = away(b.x + rx, b.z + rz);
      const arm = rz * nx - rx * nz;
      const push = (j) => {
        b.vx += j * nx;
        b.vz += j * nz;
        b.omega += (j * arm) / INERTIA;
      };
      const speed = () => (b.vx + b.omega * rz) * nx + (b.vz - b.omega * rx) * nz;
      push((WALL.stiffness * (WALL.cushion - Math.max(0, d)) + WALL.damping * Math.max(0, -speed())) * dt);
      if (d >= 0) continue;
      const v = speed();
      if (v < 0) push((-(1 + WALL.restitution) * v) / (1 + (arm * arm) / INERTIA));
      b.x -= nx * d;
      b.z -= nz * d;
    }
  }

  return {
    clearance, blocked, away, collide, addObstacle, addLine,
    setLine(id, closed) { for (const line of lines) if (line.id === id) line.closed = closed; },
    /** Barrera cerrada a menos de `reach`, o null. */
    lineNear(x, z, reach) {
      return lines.find((l) => {
        const px = x - l.from[0];
        const pz = z - l.from[1];
        const along = px * l.t[0] + pz * l.t[1];
        return l.closed && along > 0 && along < l.length && Math.abs(px * l.normal[0] + pz * l.normal[1]) < reach;
      }) ?? null;
    },
  };
}

/** El lobby de prueba (?lobby) visto como zona navegable. stepBoat ya resuelve sus paredes. */
export function createLobbyArea(lobby) {
  const clearance = (x, z) => {
    let distance = Infinity;
    forEachWall(lobby, x, z, (d) => { distance = Math.min(distance, d); });
    return distance;
  };
  return {
    clearance,
    collide() {},
    away(x, z) {
      const l = Math.hypot(x, z) || 1;
      return [-x / l, -z / l];
    },
  };
}
