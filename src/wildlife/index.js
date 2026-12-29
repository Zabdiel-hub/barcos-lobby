// Animales salvajes: visitas nocturnas de un cocodrilo o un tiburón y la ballena de día.
// No se pescan ni tocan el barco. El cocodrilo vive en el manglar, el tiburón en agua profunda y la
// ballena lejos de la costa y de las casas. Mientras ronda un depredador, los peces no pican.
import * as THREE from '../three.js';
import { waveHeight } from '../visual/waves.js';
import { BEASTS, createBeast } from './beasts.js';
import { createSchedule } from './schedule.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const between = (a, b) => a + Math.random() * (b - a);

const OUTSIDE = 3.3;    // m más allá del borde por donde pasa la ballena
const BREACH = { delay: 24, gravity: 2.5, depth: -2.9, speed: 4.9 };
const BLOWS = [2.2, 8, 13.8];
const HOME = 13;        // m que el depredador se aleja de donde apareció: basta con irse para librarse de él
const SCARE = 14;       // m a la redonda en los que no pica nada
const NIGHT = [0.68, 0.96]; // horas en las que puede empezar la visita

/** view: capa visual · area: { clearance(x, z), away(x, z) } · habitat: dónde vive cada uno, src/world/habitat.js (sin él, en el lobby, salen en cualquier sitio y la ballena pasa por fuera) · memory: del perfil · sound: src/audio · announce: aviso en pantalla. */
export function createWildlife({ view, area, habitat, memory, sound, announce }) {
  const open = Boolean(habitat);
  const { shared, plume } = view;
  const next = createSchedule(memory);
  const forced = new URLSearchParams(location.search).get('animal'); // ?animal=ballena | cocodrilo | tiburon
  const beasts = {};
  for (const kind of Object.keys(BEASTS)) {
    beasts[kind] = createBeast(kind, shared, view.absorption);
    view.scene.add(beasts[kind].mesh);
    beasts[kind].mesh.position.y = -60; // los primeros fotogramas suben la malla a la gráfica sin que se vea
  }
  const look = new THREE.Vector3();
  let warming = 4;
  let visit = null;
  let waiting = null; // animal al que le toca, pero el barco no está en su zona
  let retry = 0;
  let threat = null;  // depredador que espanta a los peces ahora mismo
  let menace = 0;
  let played = 0; // s desde Jugar: el animal forzado espera a que la cámara se coloque
  let pendingForce = forced ? { ballena: 'whale', cocodrilo: 'crocodile', tiburon: 'shark' }[forced] : null;

  const height = (x, z) => waveHeight(x, z, shared.uTime.value);

  /** Acerca un punto a la zona con al menos `margin` libre. */
  function keep(x, z, margin) {
    for (let i = 0; i < 4; i++) {
      const d = area.clearance(x, z);
      if (d >= margin) break;
      const [nx, nz] = area.away(x, z);
      x += nx * (margin - d);
      z += nz * (margin - d);
    }
    return [x, z];
  }
  /** En la bahía: agua profunda delante del barco, lejos de costa y casas y libre a lo largo de todo el recorrido, o null. */
  function clearLane(boat, a, reach) {
    for (const d of [10, 12, 14, 8.5, 17, 21, 26, 32]) for (const off of [0, 0.25, -0.25, 0.5, -0.5]) {
      const x = boat.x + Math.sin(a + off) * d;
      const z = boat.z + Math.cos(a + off) * d;
      if (!habitat.whale(x, z)) continue;
      for (let i = 0; i < 6; i++) {
        const heading = a + Math.PI / 2 + i * (Math.PI / 6);
        const free = [-reach, -reach / 2, 0, reach / 2, reach].every((s) => habitat.whale(x + Math.sin(heading) * s, z + Math.cos(heading) * s));
        if (free) return { x, z, heading: heading + (Math.random() < 0.5 ? Math.PI : 0) };
      }
    }
    return null;
  }

  /** Punto del contorno ampliado que se ve desde el barco, y rumbo paralelo al borde. */
  function outsideAhead(boat, camera, offset, reach) {
    camera.getWorldDirection(look);
    const a = Math.atan2(look.x, look.z) + offset;
    if (open) return clearLane(boat, a, reach);
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    let d = 0;
    while (area.clearance(boat.x + dx * d, boat.z + dz * d) > -OUTSIDE) d += 0.1;
    const x = boat.x + dx * d;
    const z = boat.z + dz * d;
    const along = Math.abs(x) > Math.abs(z) ? 0 : Math.PI / 2;
    return { x, z, heading: along + (Math.random() < 0.5 ? Math.PI : 0) };
  }

  // ---------- Ballena ----------
  function startWhale(boat, camera) {
    // Mejor por delante; si ahí no cabe, por los lados o por detrás.
    let spot = null;
    for (const turn of [0, 0.9, -0.9, 1.8, -1.8, 3.1]) spot ??= outsideAhead(boat, camera, turn + between(-0.2, 0.2), 8);
    if (!spot) return null; // aquí no cabe: se intenta más tarde
    // Empieza algo antes para que su lomo cruce por delante.
    return { kind: 'whale', clock: 0, ...spot, x: spot.x - Math.sin(spot.heading) * 5, z: spot.z - Math.cos(spot.heading) * 5, blows: 0, jumped: 0, fell: false, roll: Math.random() < 0.5 ? 1 : -1 };
  }

  function blow(v, beast, strength = 1) {
    // Chorro de la jorobada: bajo, ancho y en forma de árbol.
    const reach = beast.length * 0.33;
    const x = v.x + Math.sin(v.heading) * reach;
    const z = v.z + Math.cos(v.heading) * reach;
    v.spout = { x, z, left: 0.75, strength };
    sound.whaleBlow(strength);
  }
  function spout(v, dt) {
    const s = v.spout;
    if (!s) return;
    s.left -= dt;
    s.debt = (s.debt ?? 0) + dt * 130 * s.strength;
    for (; s.debt >= 1; s.debt--) {
      const a = Math.random() * 6.283;
      const up = between(0.7, 4.1) * s.strength;
      const out = 0.3 * up * Math.random() ** 0.6; // se abre al subir
      const mist = Math.random() < 0.72;
      plume.emit({
        x: s.x, y: 0.28, z: s.z, vx: Math.cos(a) * out, vy: up, vz: Math.sin(a) * out,
        size: mist ? between(0.18, 0.34) : between(0.02, 0.04), grow: mist ? 0.7 : 0, life: mist ? between(1.6, 3.2) : 1.5,
        alpha: mist ? 0.3 : 0.7, fall: mist ? 0.55 : 3.4, drag: mist ? 1.25 : 0.3, drop: mist ? 0 : 1,
      });
    }
    if (s.left <= 0) v.spout = null;
  }
  /** Cortina de agua alrededor de un punto. along: rumbo del cuerpo · long: medio largo de la zona. */
  function curtain(x, z, along, long, count, power) {
    for (let i = 0; i < count; i++) {
      const f = between(-long, long);
      const side = Math.random() < 0.5 ? -1 : 1;
      const out = side * between(0.5, 2) * power;
      const mist = Math.random() < 0.6;
      plume.emit({
        x: x + Math.sin(along) * f + Math.cos(along) * side * 0.4, y: 0.05, z: z + Math.cos(along) * f - Math.sin(along) * side * 0.4,
        vx: Math.cos(along) * out + between(-0.3, 0.3), vy: between(0.8, mist ? 4.4 : 5) * power * (1 - 0.35 * Math.abs(f) / long), vz: -Math.sin(along) * out + between(-0.3, 0.3),
        size: mist ? between(0.35, 0.9) : between(0.04, 0.12), grow: mist ? 0.7 : 0, life: mist ? between(1.5, 3) : 2.6,
        alpha: mist ? 0.5 : 0.9, fall: mist ? 2 : 3.4, drag: mist ? 0.9 : 0.15, drop: mist ? 0 : 1,
      });
    }
  }
  const foam = (x, z, radius, amount) => shared.uFoam.value.set(x, z, radius, amount);

  function updateWhale(v, beast, dt, boat, camera) {
    const { mesh, swim, body } = beast;
    const t = (v.clock += dt);
    const cruise = t < 15.5 ? 0.85 : 0.6;
    // Coletazos lentos, de unos 5 s: da dos o tres y se deja llevar. La onda va de la cabeza a la cola.
    const leaping = v.jumped && !v.fell;
    const push = leaping ? (v.out ? 0.35 : 1.25) : v.fell ? 0.3 : 0.62 + 0.38 * Math.sin(t * 0.42 - 0.6);
    v.power = (v.power ?? 0.6) + (push - (v.power ?? 0.6)) * (1 - Math.exp(-dt * 0.9));
    v.pace = (v.pace ?? 1.2) + ((leaping && !v.out ? 2.3 : 0.85 + 0.45 * v.power) - (v.pace ?? 1.2)) * (1 - Math.exp(-dt * 1.2));
    swim.x += dt * v.pace;
    swim.y = beast.sway * v.power;
    swim.w = 0;
    body.y = 0.06 * Math.sin(t * 0.9);
    let y;
    let pitch;
    let roll = 0.03 * Math.sin(t * 0.7);
    shared.uFoam.value.w = Math.max(0, shared.uFoam.value.w - dt * 0.16);

    if (t < BREACH.delay) {
      v.x += Math.sin(v.heading) * cruise * dt;
      v.z += Math.cos(v.heading) * cruise * dt;
      // Cada respiración: sube la cabeza, sopla, arquea el lomo y se hunde.
      let up = 0;
      pitch = 0;
      BLOWS.forEach((at, i) => {
        const k = t - at;
        up = Math.max(up, smooth(-1.6, 0.1, k) * smooth(3.4, 1.2, k));
        pitch += 0.13 * smooth(-1.6, -0.2, k) * smooth(1, 0, k) - 0.13 * smooth(0.4, 1.6, k) * smooth(3.6, 2, k);
        if (k >= 0 && v.blows === i) {
          v.blows++;
          blow(v, beast);
          foam(v.x, v.z, 1.5, 0.35);
          if (i === 0) announce('Una ballena jorobada', 3);
        }
      });
      y = -0.95 + 0.62 * up;
      // Tras el último soplido se sumerge y enseña la cola.
      const dive = smooth(15, 17.4, t);
      pitch -= 1.12 * dive;
      swim.w = -0.35 * smooth(14.6, 15.8, t) * smooth(18, 16.4, t);
      y += -0.15 * dive - 0.5 * Math.max(0, t - 17.6) ** 1.5;
      if (!v.fluke && t > 19.6) {
        v.fluke = true;
        sound.splash(0.25);
        foam(v.x - Math.sin(v.heading) * 1.4, v.z - Math.cos(v.heading) * 1.4, 1.2, 0.5);
      }
    } else {
      if (!v.jumped) { // sale donde se esté mirando
        v.jumped = t;
        Object.assign(v, outsideAhead(boat, camera, between(-0.16, 0.16), 3) ?? {}); // sin sitio mejor, salta donde está
      }
      const k = t - v.jumped;
      const { gravity, depth, speed } = BREACH;
      y = depth + speed * k - 0.5 * gravity * k * k;
      const flight = (2 * speed) / gravity; // vuelve a la profundidad de salida
      const u = clamp(k / flight, 0, 1);
      v.x += Math.sin(v.heading) * 0.55 * dt;
      v.z += Math.cos(v.heading) * 0.55 * dt;
      pitch = 1.38 - 1.3 * smooth(0.3, 0.92, u);           // casi vertical; se vence hacia delante
      roll = v.roll * 2.35 * smooth(0.12, 0.85, u);         // gira y cae de espaldas
      swim.w = 0.28 * smooth(0.1, 0.5, u);                  // el lomo se arquea
      body.y = 0.34 * smooth(0.12, 0.4, u);                 // abre las pectorales
      const nose = y + Math.sin(pitch) * beast.length * 0.5;
      if (!v.out && nose > 0.1) {
        v.out = true;
        curtain(v.x, v.z, v.heading, 0.6, 70, 0.75);
        foam(v.x, v.z, 1.5, 0.9);
        sound.whaleBreach(0.45);
      }
      if (v.out && !v.fell) { // el agua le resbala mientras sube
        v.debt = (v.debt ?? 0) + dt * 55 * smooth(1, 0.55, u);
        for (; v.debt >= 1; v.debt--) {
          const f = between(-0.35, 0.45) * beast.length;
          const h = y + Math.sin(pitch) * f;
          if (h > 0.1) plume.emit({ x: v.x + Math.sin(v.heading) * Math.cos(pitch) * f + between(-0.45, 0.45), y: h, z: v.z + Math.cos(v.heading) * Math.cos(pitch) * f + between(-0.45, 0.45), vx: 0, vy: 0.6, vz: 0, size: between(0.03, 0.08), life: 1.6, alpha: 0.7, fall: 3, drag: 0.2, drop: 1 });
        }
      }
      if (v.out && !v.fell && u > 0.6 && y < 0.25) { // el golpe
        v.fell = true;
        curtain(v.x, v.z, v.heading, 2.5, 260, 1.15);
        foam(v.x, v.z, 3, 1);
        sound.whaleBreach(1);
        view.shakeWater(v.x, v.z);
      }
      if (v.fell) { // se frena y se hunde despacio
        v.sink = (v.sink ?? Math.max(-0.35, y)) - dt * 0.42;
        y = v.sink;
      }
      if (v.fell && y < -3) return false;
    }
    view.focusShadow(y > -beast.length * 0.4 ? { x: v.x, y, z: v.z, radius: beast.length * 0.62 } : null);
    mesh.position.set(v.x, y + 0.6 * height(v.x, v.z), v.z);
    mesh.rotation.set(-pitch + 0.022 * v.power * Math.cos(swim.x + 0.5), v.heading, roll); // la cabeza compensa el coletazo
    spout(v, dt);
    return true;
  }

  // ---------- Cocodrilo y tiburón ----------
  function startHunter(kind, boat, camera) {
    if (habitat && !(kind === 'crocodile' ? habitat.mangrove(boat.x, boat.z) : habitat.deep(boat.x, boat.z))) return null;
    camera.getWorldDirection(look);
    let a = Math.atan2(look.x, look.z) + (Math.random() < 0.5 ? 1 : -1) * between(0.5, 0.9); // llega de lejos, por delante
    let away = 6.5;
    if (habitat && kind === 'crocodile') { // sale de entre las raíces
      const roots = habitat.mangrove(boat.x, boat.z);
      a = roots.angle;
      away = Math.max(2.6, roots.distance);
    }
    const [x, z] = keep(boat.x + Math.sin(a) * away, boat.z + Math.cos(a) * away, 0.6);
    return { kind, clock: 0, x, z, home: { x, z }, heading: a + Math.PI, side: Math.random() < 0.5 ? 1 : -1, turn: 0, speed: 0, up: 0, shown: 0, life: between(50, 62) };
  }

  function updateHunter(v, beast, dt, boat, camera) {
    const { mesh, swim } = beast;
    const croc = v.kind === 'crocodile';
    const t = (v.clock += dt);
    // Se cansa, o el barco se va de su zona: no lo persigue fuera de ella.
    if (t < v.life && (Math.hypot(boat.x - v.home.x, boat.z - v.home.z) > HOME || (habitat && !habitat.suits(v.kind, boat.x, boat.z)))) v.life = t;
    const leaving = t > v.life;
    const dx = v.x - boat.x;
    const dz = v.z - boat.z;
    const distance = Math.hypot(dx, dz);

    // Etapas: ronda, y de vez en cuando se queda quieto mirando (el cocodrilo) o acelera (el tiburón).
    const beat = t % 19;
    const special = !leaving && beat > 11 && beat < 16.5;
    const radius = leaving ? 14 : croc ? 2.9 : 3 + 0.6 * Math.sin(t * 0.31);
    // Va y viene por el lado hacia el que se mira.
    camera.getWorldDirection(look);
    const ahead = Math.atan2(look.x, look.z);
    const off = wrap(Math.atan2(dx, dz) - ahead);
    if (Math.abs(off) > 0.7) v.side = -Math.sign(off);
    const bearing = ahead + off + v.side * (leaving ? 0.1 : 0.55);
    let toX = boat.x + Math.sin(bearing) * radius;
    let toZ = boat.z + Math.cos(bearing) * radius;
    if (leaving && habitat) { // vuelve por donde vino
      toX = v.home.x + (v.home.x - boat.x) * 2;
      toZ = v.home.z + (v.home.z - boat.z) * 2;
    }
    if (!leaving || open) [toX, toZ] = keep(toX, toZ, 0.7);
    let want = Math.atan2(toX - v.x, toZ - v.z);
    if (croc && special) want = Math.atan2(-dx, -dz); // gira la cabeza hacia el bote
    if (distance < 1.9) want = Math.atan2(dx, dz);    // nunca lo toca
    const cruise = croc ? (special ? 0.03 : leaving ? 0.6 : 0.42) : special ? 1.5 : 0.75;
    v.speed += (cruise - v.speed) * (1 - Math.exp(-dt * 0.9));
    const turn = clamp(wrap(want - v.heading) * 1.4, -1, 1) * (croc ? 0.6 : 0.95);
    v.turn += (turn - v.turn) * (1 - Math.exp(-dt * 2.2));
    v.heading += v.turn * dt;
    v.x += Math.sin(v.heading) * v.speed * dt;
    v.z += Math.cos(v.heading) * v.speed * dt;
    if (distance < 1.35) { // si el bote se le echa encima, se aparta
      v.x += (dx / (distance || 1)) * (1.35 - distance);
      v.z += (dz / (distance || 1)) * (1.35 - distance);
    }

    if (open) [v.x, v.z] = keep(v.x, v.z, 0.35); // ni la orilla ni los muelles

    // A ratos solo se ve la sombra; a ratos asoman lomo y ojos, o la aleta.
    const rise = leaving ? 0 : special ? 1 : beat > 3 && beat < 9 ? 1 : 0;
    v.up += (rise - v.up) * (1 - Math.exp(-dt * (croc ? 0.9 : 1.3)));
    if (rise === 1 && !v.rose) sound.predator(croc);
    v.rose = rise === 1;
    v.shown += ((leaving ? 0 : 1) - v.shown) * (1 - Math.exp(-dt * (leaving ? 0.45 : 0.8)));
    const y = height(v.x, v.z) + (croc ? -0.26 + 0.222 * v.up : -0.36 + 0.265 * v.up) - (1 - v.shown) * 0.3;

    swim.x += dt * (croc ? 1.2 + 6 * v.speed : 2.5 + 4 * v.speed);
    swim.y = beast.sway * (croc ? 0.12 + clamp(v.speed / 0.42, 0, 1.1) : 0.7 + 0.4 * v.speed);
    swim.w = -v.turn * 0.32;
    // Acechando, el cocodrilo entreabre la boca.
    beast.body.x += ((croc && special ? 0.2 + 0.05 * Math.sin(t * 0.9) : 0.015) - beast.body.x) * (1 - Math.exp(-dt * 1.6));
    mesh.position.set(v.x, y, v.z);
    mesh.rotation.set(0, v.heading, croc ? 0 : -v.turn * 0.16);
    shared.uBeast.value.set(v.x, v.z, Math.sin(v.heading), Math.cos(v.heading));
    shared.uBeastLook.value.set(beast.length, croc ? 0 : 1, swim.x, v.shown * (0.72 + 0.2 * v.up));
    shared.uBeastBend.value.set(swim.y, swim.z, swim.w);
    if (v.speed > 0.2 && v.up > 0.3) view.churn(v.x + Math.sin(v.heading) * beast.length * 0.3, v.z + Math.cos(v.heading) * beast.length * 0.3, Math.min(0.33, 0.3 * v.speed) * v.up);
    v.near = !leaving && v.shown > 0.35 && distance < SCARE;
    v.menace = v.shown * smooth(9, 3, distance);
    return t < v.life + 9;
  }

  return {
    /** Lo que inquieta ahora mismo, 0..1: para el sonido. */
    get menace() { return menace; },
    /** 'crocodile' o 'shark' si hay uno cerca: mientras tanto no se puede pescar. */
    get threat() { return threat; },

    /** Llama a un animal cuanto antes, sea la hora que sea. */
    call(kind) { if (visit?.kind !== kind) waiting = { kind, forced: true }; },

    /** time: hora del ciclo · playing: ya se ha pulsado Jugar. */
    update(dt, { time, playing, raining, boat, camera }) {
      if (warming > 0 && --warming === 0) for (const { mesh } of Object.values(beasts)) mesh.visible = false;
      if (playing && warming === 0) {
        played += dt;
        retry -= dt;
        const due = next(time, raining > 0) ?? (played > 3 ? pendingForce : null);
        if (due) {
          waiting = { kind: due, forced: due === pendingForce };
          if (waiting.forced) pendingForce = null;
          retry = 0;
        }
        // Espera a que el barco pase por su zona. La ballena, solo de día; los otros, solo de noche.
        if (waiting && !waiting.forced) {
          if (waiting.kind === 'whale' && time > 0.55) waiting = null;
          else if (waiting.kind === 'hunter' && (time < NIGHT[0] || time > NIGHT[1])) {
            memory.set('nights', 1); // nadie lo vio: vuelve a intentarlo la noche siguiente
            waiting = null;
          }
        }
        if (waiting && !visit && retry <= 0) {
          retry = 3;
          let { kind } = waiting;
          if (kind === 'hunter') {
            kind = habitat ? habitat.hunterAt(boat.x, boat.z) : memory.get('last', 1) ? 'crocodile' : 'shark';
            if (!habitat) memory.set('last', kind === 'shark' ? 1 : 0); // en el lobby se turnan
          }
          visit = kind && (kind === 'whale' ? startWhale(boat, camera) : startHunter(kind, boat, camera));
          if (visit) {
            beasts[kind].mesh.visible = true;
            waiting = null;
          }
        }
      }
      let target = 0;
      if (visit) {
        const beast = beasts[visit.kind];
        const alive = visit.kind === 'whale' ? updateWhale(visit, beast, dt, boat, camera) : updateHunter(visit, beast, dt, boat, camera);
        target = visit.menace ?? 0;
        if (!alive) {
          beast.mesh.visible = false;
          view.focusShadow(null);
          shared.uBeastLook.value.w = 0;
          visit = null;
          target = 0;
        }
      } else if (shared.uFoam.value.w > 0) shared.uFoam.value.w = Math.max(0, shared.uFoam.value.w - dt * 0.16);
      const now = visit?.near ? visit.kind : null;
      if (now !== threat) {
        const name = (now ?? threat) === 'shark' ? 'tiburón' : 'cocodrilo';
        threat = now;
        announce(now ? `¡Un ${name}!\nLos peces huyeron: aléjate o espera a que se vaya` : `El ${name} se fue\nVuelven los peces`, 4);
      }
      menace += (target - menace) * (1 - Math.exp(-dt * 0.5));
    },
  };
}
