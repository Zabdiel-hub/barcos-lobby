// Física del barco: cuerpo rígido 2D en el plano XZ. Sin dependencias de render.
//
// Convención: heading 0 mira a -Z y crece hacia babor (izquierda), igual que
// rotation.y en Three.js. Masa = 1, así que fuerza y aceleración coinciden.
import { BOAT, WALL } from './config.js';
import { forEachWall } from './lobby.js';

const L = BOAT.length / 2;
const B = BOAT.beam / 2;
// Contorno del casco [adelante, derecha]: proa, amuras y popa.
const HULL = [[L, 0], [L * 0.4, B], [L * 0.4, -B], [-L, B], [-L, -B]];
const INERTIA = (BOAT.length ** 2 + BOAT.beam ** 2) / 12;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createBoat() {
  return { x: 0, z: 0, heading: 0, vx: 0, vz: 0, omega: 0, rudder: 0 };
}

export const forwardSpeed = (b) => -Math.sin(b.heading) * b.vx - Math.cos(b.heading) * b.vz;

/** Avanza un paso. input: { throttle: -1..1, steer: -1..1 (+ = izquierda), brake: bool } */
export function stepBoat(b, input, lobby, dt) {
  const throttle = input.brake ? 0 : input.throttle;
  b.rudder += (input.steer - b.rudder) * (1 - Math.exp(-BOAT.rudderRate * dt));

  const sin = Math.sin(b.heading);
  const cos = Math.cos(b.heading);

  // Velocidad en ejes del barco: el agua frena poco a lo largo y mucho de lado.
  let surge = -sin * b.vx - cos * b.vz;
  let sway = cos * b.vx - sin * b.vz;

  surge += throttle * (throttle > 0 ? BOAT.forwardAccel : BOAT.reverseAccel) * dt;
  const brake = input.brake ? BOAT.brakeLinear : 0;
  surge *= Math.exp(-(BOAT.linearDrag + BOAT.quadraticDrag * Math.abs(surge) + brake) * dt);
  sway *= Math.exp(-(BOAT.lateralDrag + brake) * dt);

  // El timón necesita agua en movimiento: parado no gira, y marcha atrás se invierte.
  const wash = Math.max(0, throttle) * BOAT.propWash;
  const flow = clamp(surge / BOAT.fullRudderSpeed + wash, -1, 1);
  b.omega += b.rudder * flow * BOAT.maxTurnRate * BOAT.angularDrag * dt;
  b.omega *= Math.exp(-(BOAT.angularDrag + (input.brake ? BOAT.brakeAngular : 0)) * dt);

  b.vx = -sin * surge + cos * sway;
  b.vz = -cos * surge - sin * sway;

  applyCushion(b, lobby, dt);

  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.heading += b.omega * dt;

  resolveWalls(b, lobby);
}

/** Recorre los puntos del casco: visit(distancia, nx, nz, rx, rz), con r relativo al centro. */
function forEachContact(b, lobby, visit) {
  const sin = Math.sin(b.heading);
  const cos = Math.cos(b.heading);
  for (const [f, r] of HULL) {
    const rx = -sin * f + cos * r;
    const rz = -cos * f - sin * r;
    forEachWall(lobby, b.x + rx, b.z + rz, (d, nx, nz) => visit(d, nx, nz, rx, rz));
  }
}

const normalVelocity = (b, nx, nz, rx, rz) =>
  (b.vx + b.omega * rz) * nx + (b.vz - b.omega * rx) * nz;

function applyImpulse(b, j, nx, nz, rx, rz) {
  b.vx += j * nx;
  b.vz += j * nz;
  b.omega += (j * (rz * nx - rx * nz)) / INERTIA;
}

/** Zona blanda: un muelle amortiguado empuja hacia dentro antes de tocar el borde. */
function applyCushion(b, lobby, dt) {
  forEachContact(b, lobby, (d, nx, nz, rx, rz) => {
    if (d >= WALL.cushion) return;
    const depth = WALL.cushion - Math.max(0, d);
    const approach = Math.max(0, -normalVelocity(b, nx, nz, rx, rz));
    applyImpulse(b, (WALL.stiffness * depth + WALL.damping * approach) * dt, nx, nz, rx, rz);
  });
}

/** Límite duro: ningún punto del casco puede quedar fuera del lobby. */
function resolveWalls(b, lobby) {
  // Impulso solo sobre la componente hacia la pared, para poder deslizar a lo largo.
  forEachContact(b, lobby, (d, nx, nz, rx, rz) => {
    if (d >= 0) return;
    const vn = normalVelocity(b, nx, nz, rx, rz);
    if (vn >= 0) return;
    const arm = rz * nx - rx * nz;
    applyImpulse(b, (-(1 + WALL.restitution) * vn) / (1 + (arm * arm) / INERTIA), nx, nz, rx, rz);
  });
  // Las distancias se recalculan en cada pasada porque cada corrección mueve el barco.
  for (const [f, r] of HULL) {
    const rx = -Math.sin(b.heading) * f + Math.cos(b.heading) * r;
    const rz = -Math.cos(b.heading) * f - Math.sin(b.heading) * r;
    forEachWall(lobby, b.x + rx, b.z + rz, (d, nx, nz) => {
      if (d >= 0) return;
      b.x -= nx * d;
      b.z -= nz * d;
    });
  }
}
