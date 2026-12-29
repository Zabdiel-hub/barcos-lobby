// Movimiento de los barcos ajenos: posiciones que llegan por la red y choques entre cascos. Sin gráficos.
const DELAY = 0.17; // s que van por detrás los demás: hay siempre dos posiciones entre las que mezclar
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Posiciones recibidas -> posición suave en cada fotograma. Sin gráficos, para poder probarlo. */
export function createTrack() {
  const list = [];
  let offset = Infinity; // reloj de aquí menos reloj del otro, con el menor retraso visto
  const out = { x: 0, z: 0, heading: 0, speed: 0, omega: 0, rudder: 0, fishing: false, vx: 0, vz: 0 };
  return {
    /** v: [s, x, z, rumbo, m/s, giro, timón, pescando] · now: s de aquí. */
    push(v, now) {
      if (![...v].every(Number.isFinite) || Math.abs(v[1]) > 5000 || Math.abs(v[2]) > 5000) return;
      const last = list[list.length - 1];
      if (last && v[0] <= last[0]) return; // llegó tarde
      offset = Math.min(offset + 0.0005, now - v[0]);
      list.push(Float64Array.from(v));
      if (list.length > 20) list.shift();
    },
    at(now) {
      if (!list.length) return null;
      const t = now - offset - DELAY;
      while (list.length > 2 && list[1][0] <= t) list.shift();
      const [a, b = a] = list;
      const span = b[0] - a[0];
      let k = span > 0 ? (t - a[0]) / span : 0;
      const jump = Math.hypot(b[1] - a[1], b[2] - a[2]) > 6 + span * 6; // volvió a la salida
      if (jump) k = k < 1 ? 0 : 1;
      const over = Math.min(0.35, Math.max(0, t - b[0])); // sin noticias: sigue un poco con la inercia
      k = Math.min(1, Math.max(0, k));
      out.heading = a[3] + wrap(b[3] - a[3]) * k + (over ? b[5] * over : 0);
      out.speed = a[4] + (b[4] - a[4]) * k;
      if (t - b[0] > 1) out.speed = 0;
      out.x = a[1] + (b[1] - a[1]) * k - Math.sin(out.heading) * out.speed * over;
      out.z = a[2] + (b[2] - a[2]) * k - Math.cos(out.heading) * out.speed * over;
      out.omega = a[5] + (b[5] - a[5]) * k;
      out.rudder = b[6];
      out.fishing = b[7] > 0.5;
      out.vx = -Math.sin(out.heading) * out.speed;
      out.vz = -Math.cos(out.heading) * out.speed;
      return out;
    },
  };
}

/** Separa los cascos si se tocan: dos círculos por barco. Cada jugador aparta solo el suyo. */
export function nudge(boat, other) {
  for (const f of [-0.45, 0.45]) for (const g of [-0.45, 0.45]) {
    const dx = boat.x - Math.sin(boat.heading) * f - (other.x - Math.sin(other.heading) * g);
    const dz = boat.z - Math.cos(boat.heading) * f - (other.z - Math.cos(other.heading) * g);
    const d = Math.hypot(dx, dz);
    if (d >= 0.76 || d < 1e-4) continue;
    const [nx, nz] = [dx / d, dz / d];
    boat.x += nx * (0.76 - d) * 0.12;
    boat.z += nz * (0.76 - d) * 0.12;
    const closing = (boat.vx - other.vx) * nx + (boat.vz - other.vz) * nz;
    if (closing < 0) {
      boat.vx -= closing * nx * 0.3;
      boat.vz -= closing * nz * 0.3;
    }
  }
}

