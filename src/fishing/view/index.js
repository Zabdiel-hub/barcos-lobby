// Primera persona: coloca manos y caña según el estado de la pesca y dibuja sedal, pez y señuelo.
// Lee FishingSystem; nunca decide nada del juego.
import * as THREE from '../../three.js';
import { gaspAt, holdFor, holdState, isBig, shakeAt } from '../../together/carry.js';
import { STAGE } from '../../together/wire.js';
import { createSolidMaterial } from '../../visual/solidMaterial.js';
import { LANDING, ROD } from '../settings.js';
import { SPECIES, pickCatch } from '../species.js';
import { createGear } from '../../rods/gear.js';
import { createCatch } from './fish.js';
import { createLineMesh } from './line.js';
import { createRod } from './rod.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const SWING = 0.5;  // s acercando el pez con la caña
const FALL = 0.85;  // s hasta apartar la caña; entonces suben las manos
const smooth = (t) => t * t * (3 - 2 * t);

// Pose de la empuñadura en ejes de cámara (m reales) y ángulos de la caña (rad).
const IDLE = { x: 0.135, y: -0.2, z: -0.5, lift: 0.6, yaw: 0.1 };
const BACK = { x: 0.23, y: -0.13, z: -0.34, lift: 2.05, yaw: -0.12 };
const KEYS = Object.keys(IDLE);
const WARM_UP = pickCatch(Math.random, SPECIES.filter((s) => s.id === 'dorado'));

/** hands: las dos manos de loadHands(). */
export function createFishingView({ scene, shared, absorption, rain }, lineNodes, hands) {
  const material = createSolidMaterial(shared, { defines: { DRY: '', SHADED: '' }, uniforms: { uAbsorption: absorption } });
  const rig = new THREE.Group();
  rig.scale.setScalar(ROD.scale);
  const rod = createRod(material, createSolidMaterial(shared, { defines: { DRY: '', RIGGED: '', LIVE: '0.7', SHADED: '', INSET: '0.007' }, uniforms: { uAbsorption: absorption } }), hands);
  rig.add(rod.pivot);
  for (const mesh of rod.exposed) rain.addObject(mesh, mesh.geometry, 80, { tilts: true });
  rig.visible = false;
  const line = createLineMesh(shared, rod.path.length - 1 + lineNodes);
  line.mesh.visible = false;
  const prey = createCatch(shared, absorption);
  scene.add(rig, line.mesh, prey.fish, prey.lure);

  const pose = { ...IDLE };
  const speed = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const target = { ...IDLE };
  const pull = new THREE.Vector3(0, -1, 0);
  const swing = { pitch: 0, yaw: 0 };
  const mouth = new THREE.Vector3();
  let force = 0.025;
  let crank = 0;
  let cranking = 0; // rad/s de la manivela
  let time = 0;
  let sink = 0;
  // Los primeros fotogramas dibujan todo ante la cámara, tapado aún por la pantalla de carga, y
  // cambian una vez de pez: así ni entrar a pescar ni la primera picada dan un tirón.
  let warming = 5;
  let taking = null;
  let held = null; // piezas de la caña en uso, si no es la clásica
  const eye = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const [spot, turn, spin] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  const [grips, along, palms] = Array.from({ length: 3 }, () => [new THREE.Vector3(), new THREE.Vector3()]);
  const [AXIS_X, AXIS_Y, AXIS_Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

  /** Las dos manos cogen el pez: la izquierda bajo el vientre y la derecha en el arranque de la cola. */
  function gather(camera, dt) {
    const { hold, length } = taking;
    const { fish } = prey;
    taking.clock += dt;
    const t = taking.clock;
    const s = holdState(STAGE.take, t, length);
    const big = isBig(length);
    eye.turn.copy(camera.quaternion).invert();
    if (!taking.from) { // el pez, en ejes de cámara, tal como colgaba
      taking.from = { at: fish.position.clone().sub(camera.position).applyQuaternion(eye.turn), turn: eye.turn.clone().multiply(fish.quaternion) };
    }
    const beat = Math.sin(time * 13);
    const shake = shakeAt(t + 1, length * 9) * 0.6;
    // Al final, de través ante el pecho; uno grande sube desde el agua.
    const k = ROD.scale;
    const rise = big ? 1 - s.low : 1;
    spot.set(-0.015, -0.235 + 0.035 * hold.big - 0.26 * (1 - rise) + 0.004 * Math.sin(time * 1.6) - 0.012 * shake * beat, -0.56 - Math.min(0.42, hold.wide * 2.2)).multiplyScalar(k);
    turn.setFromAxisAngle(AXIS_Y, Math.PI).multiply(spin.setFromAxisAngle(AXIS_Z, hold.tilt * 0.8 + 0.05 * shake * beat)).multiply(spin.setFromAxisAngle(AXIS_X, -0.12));
    along[0].set(hold.offset * k, 0, 0).applyQuaternion(turn).add(spot); // centro del pez
    const center = along[0].clone().divideScalar(k);
    const facing = spin.setFromAxisAngle(AXIS_Y, Math.PI / 2).premultiply(turn).clone();
    // Primero la caña lo trae colgando; luego se tumba en las manos, que ya lo esperan.
    const near = smooth(clamp(t / 0.95, 0, 1));
    fish.position.lerpVectors(taking.from.at, along[0], near);
    fish.quaternion.slerpQuaternions(taking.from.turn, facing, smooth(clamp((t - 0.45) / 0.75, 0, 1)));
    const away = 1 - smooth(clamp((t - FALL + 0.1) / 0.45, 0, 1));
    hold.hands.forEach((h, i) => {
      const side = i ? -1 : 1;
      // Un pez ancho se abraza por el costado de acá: los dedos pasan por debajo.
      const hug = clamp((h.tall - 0.12) / 0.15, 0, 1);
      grips[i].set(h.x - hold.offset, h.y * (1 - 0.5 * hug), (i ? 0 : -0.2 * hold.wide) * (1 - hug) - 0.86 * hold.wide * hug).applyQuaternion(turn).add(center);
      grips[i].x -= side * 0.06 * away;
      grips[i].y -= 0.3 * away;
      grips[i].z += 0.1 * away;
      along[i].set(side * 0.42, 0.1 - 0.75 * hug, -1 + 0.2 * hug).normalize();
      palms[i].set(side * 0.12, 1, 0.22 - 1.1 * hug);
      palms[i].addScaledVector(along[i], -palms[i].dot(along[i])).normalize();
    });
    // La derecha rodea la cola si le cabe en el puño; si no, la sostiene abierta.
    const tail = hold.hands[1].tall;
    if (t >= FALL) rod.cradle(grips, along, palms, [0.78 + 0.1 * hold.big, clamp(0.3 + (tail - 0.03) * 5, 0.3, 0.85)]);
    fish.position.applyQuaternion(camera.quaternion).add(camera.position);
    fish.quaternion.premultiply(camera.quaternion);
    const [mouth, gill] = gaspAt(time);
    prey.swim(0.3, dt, 0.35 * shake, 0.3);
    prey.breathe(0.12 * Math.sin(time * 1.1) + 0.5 * shake * beat, mouth, gill);
    fish.visible = true;
  }
  const parts = [rig, line.mesh, prey.fish, prey.lure];
  for (const part of parts) part.traverse((o) => { o.frustumCulled = false; });

  /** Pose objetivo y rigidez del brazo en cada estado. Devuelve [rigidez, amortiguación relativa]. */
  function choose(system, relativeFish) {
    Object.assign(target, IDLE);
    const { phase, clock, fish, reeling, tension } = system;
    switch (phase) {
      case 'charge': {
        const t = smooth(system.charge);
        for (const k of KEYS) target[k] = lerp(IDLE[k], BACK[k], t);
        target.lift += 0.02 * Math.sin(time * 17) * t; // tensión del brazo
        return [130, 0.95];
      }
      case 'swing':
        Object.assign(target, { x: 0.13, y: -0.18, z: -0.56, lift: 0.3, yaw: 0.03 });
        return [520, 0.8];
      case 'flight':
        Object.assign(target, { x: 0.13, y: -0.2, z: -0.54, lift: 0.34, yaw: 0.03 });
        return [150, 0.8];
      case 'wait':
        target.lift = reeling ? 0.5 : 0.42;
        return [45, 1];
      case 'bite': // tirón brusco hacia abajo
        Object.assign(target, { y: -0.26, z: -0.58, lift: 0.02 });
        return [900, 0.7];
      case 'hooked':
        target.lift = 0.98 + 0.14 * Number(reeling) - 0.34 * fish.pull;
        target.y = -0.19 - 0.035 * fish.pull;
        target.z = -0.49 - 0.05 * fish.pull;
        target.yaw = clamp(relativeFish * 0.35, -0.35, 0.35);
        target.lift += 0.018 * tension * Math.sin(time * 38); // temblor por el esfuerzo
        return [110, 0.8];
      case 'broken': // latigazo hacia atrás
        if (clock < 0.45) {
          Object.assign(target, { y: -0.18, z: -0.38, lift: 1.5 });
          return [700, 0.55];
        }
        return [40, 0.9];
      case 'landed': { // sube la caña poco a poco: el pez pesa
        const { stage, clock: t, liftTime, big, struggle, beat } = system.landing;
        let up = 0;
        if (stage === 'lift') up = smooth(clamp(t / liftTime, 0, 1));
        else if (stage === 'hold') up = big ? 0 : 1;
        else if (stage === 'lower') up = 1 - smooth(clamp(t / LANDING.lower, 0, 1));
        Object.assign(target, { y: lerp(-0.21, -0.19, up), z: -0.52, lift: lerp(big ? 0.5 : 0.4, 0.72, up), yaw: lerp(0.1, 0.32, up) });
        target.lift += 0.02 * struggle * Math.sin(beat);
        target.yaw += 0.012 * struggle * Math.sin(beat - 1);
        return [38, 1];
      }

      default:
        return [70, 0.9];
    }
  }

  return {
    /** Postura de la caña, para dibujarla en otras pantallas. */
    report(out) {
      out.lift = pose.lift;
      out.force = force;
      out.crank = crank;
      return out;
    },
    /** ¿Está cogiendo el pez con las manos? */
    get taking() { return taking !== null; },
    /** Suelta la caña y coge el pez que cuelga del sedal, o el grande desde el agua. */
    take({ catch: { species, length } }) {
      const spread = Math.min(0.44, 0.34 + 0.2 * length);
      taking = { clock: 0, length, hold: holdFor(species.id, length, spread), from: null };
    },
    /** Ya lo tiene en brazos y se ve desde fuera. */
    taken() {
      if (!taking) return;
      taking = null;
      prey.breathe(0, 0, 0);
      rod.letGo(false);
    },
    get tip() { return rod.tip; },
    dress: rod.dress,
    /** id: src/rods/list.js, o null para la clásica. */
    equip(id) {
      held?.dispose();
      held = id ? createGear(id, { shared, absorption }) : null;
      rod.equip(held);
    },

    /** Mueve brazos y caña; deja la punta lista para la simulación. raise: 0 = manos fuera de plano. */
    animate(system, camera, raise, relativeFish, dt) {
      time += dt;
      rig.visible = raise > 0;
      if (!rig.visible) {
        this.taken();
        return;
      }
      if (taking) {
        rig.position.copy(camera.position);
        rig.quaternion.copy(camera.quaternion);
        if (taking.clock < FALL) { // trae el pez hacia sí y baja la caña fuera de la vista
          const near = smooth(clamp(taking.clock / SWING, 0, 1));
          const k = smooth(clamp((taking.clock - SWING + 0.1) / (FALL - SWING + 0.1), 0, 1));
          rod.pivot.position.set(pose.x + 0.05 * near, pose.y + 0.03 * near - 0.8 * k, pose.z + 0.06 * near);
          rod.pivot.rotation.set(-Math.PI / 2 + pose.lift + 0.45 * near - 0.4 * k, pose.yaw, 0);
          rig.updateMatrixWorld();
          rod.update(dt, pull, 0.2 * (1 - k), { pitch: 0, yaw: 0 }, crank, 0);
          return;
        }
        rod.letGo(true);
        rod.pivot.position.set(0, 0, 0);
        rod.pivot.rotation.set(0, 0, 0);
        return;
      }
      const [stiffness, ratio] = choose(system, relativeFish);
      const damping = 2 * Math.sqrt(stiffness) * ratio;
      const before = { lift: pose.lift, yaw: pose.yaw };
      const steps = Math.max(1, Math.ceil(dt / 0.004));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) for (const k of KEYS) {
        speed[k] += ((target[k] - pose[k]) * stiffness - speed[k] * damping) * h;
        pose[k] += speed[k] * h;
      }
      swing.pitch = pose.lift - before.lift;
      swing.yaw = pose.yaw - before.yaw;

      // La respiración evita que las manos parezcan pegadas a la pantalla.
      const breath = Math.sin(time * 1.5) * 0.0035 + Math.sin(time * 0.63 + 1) * 0.002;
      const drift = Math.sin(time * 0.81) * 0.0022 + Math.sin(time * 2.3 + 2) * 0.0007; // pulso
      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);
      rod.pivot.position.set(pose.x + drift, pose.y + breath - (1 - smooth(raise)) * 0.45, pose.z);
      rod.pivot.rotation.set(-Math.PI / 2 + pose.lift + breath, pose.yaw + drift, 0);
      rig.updateMatrixWorld();

      // La manivela va al ritmo al que entra el sedal, con arranque y frenado suaves.
      const pace = !system.reeling ? 0 : system.phase === 'hooked' ? 13 * (1 - 0.6 * system.fish.pull) : system.phase === 'landed' ? 6 : 13;
      cranking += (pace - cranking) * (1 - Math.exp(-dt * 6));
      if (!pace && cranking < 0.02) cranking = 0;
      crank -= dt * cranking * (1 + 0.07 * Math.sin(crank)); // se empuja un poco más al bajar
      force = system.phase === 'hooked' || system.phase === 'bite' ? 0.1 + 0.9 * system.tension
        : system.phase === 'landed' ? (system.landing.hooked ? 0.3 + 0.14 * system.landing.struggle : 0.03) : system.phase === 'wait' && system.reeling ? 0.09 : 0.025;
      rod.update(dt, pull, force, swing, crank, Math.min(1, cranking / 5));
    },

    /** Dibuja sedal, señuelo y pez con el resultado de la simulación. */
    draw(system, camera, viewportHeight, raise, dt) {
      if (warming > 0) {
        warming--;
        prey.prepare(WARM_UP);
        for (const part of parts) {
          part.visible = warming > 0;
          if (warming) camera.getWorldDirection(part.position).multiplyScalar(3).add(camera.position);
          else part.position.set(0, 0, 0);
        }
        return;
      }
      if (taking) {
        gather(camera, dt);
        prey.lure.visible = false;
        line.mesh.visible = taking.clock < SWING; // el sedal sigue en su boca hasta que baja la caña
        if (line.mesh.visible) {
          const p = system.line.positions;
          const { count } = system.line;
          mouth.set(0, 0, 0.47).applyMatrix4(prey.fish.matrixWorld.compose(prey.fish.position, prey.fish.quaternion, prey.fish.scale));
          for (let i = 0; i < count; i++) spot.lerpVectors(rod.tip, mouth, i / (count - 1)).toArray(p, i * 3);
          line.update(rod.path, p, (2 * Math.tan((camera.fov * Math.PI) / 360)) / viewportHeight);
        }
        rig.updateMatrixWorld();
        return;
      }
      const { line: cord, phase, fish, lure, clock } = system;
      const shown = raise > 0 && phase !== 'off';
      line.mesh.visible = shown;
      const p = cord.positions;
      if (shown) {
        // El primer nodo se pega a la punta de este fotograma, no a la del último paso.
        rod.tip.toArray(p, 0);
        line.update(rod.path, p, (2 * Math.tan((camera.fov * Math.PI) / 360)) / viewportHeight);
        const n = Math.min(4, cord.count - 1) * 3;
        pull.set(p[n] - p[0], p[n + 1] - p[1], p[n + 2] - p[2]);
        if (pull.lengthSq() < 1e-10) pull.set(0, -1, 0);
        pull.normalize();
      }

      prey.lure.visible = shown && (['ready', 'charge', 'swing', 'flight', 'wait'].includes(phase) || (phase === 'landed' && !system.landing.hooked));
      if (prey.lure.visible) {
        const e = (cord.count - 1) * 3;
        const dx = p[e - 6] - p[e];
        const dy = p[e - 5] - p[e + 1];
        const dz = p[e - 4] - p[e + 2];
        prey.lure.position.set(p[e], p[e + 1], p[e + 2]);
        if (phase === 'wait') { // flota, y cabecea un poco
          prey.lure.rotation.set(0.12 * Math.sin(time * 2.6), Math.atan2(dx, dz), 0.1 * Math.sin(time * 1.9));
        } else {
          prey.lure.lookAt(p[e] + dx, p[e + 1] + dy, p[e + 2] + dz);
        }
      }

      if (system.catch) prey.prepare(system.catch); // mientras se espera la picada
      const fleeing = phase === 'broken' && !system.stolen && clock < 1.2;
      const landed = phase === 'landed';
      prey.fish.visible = shown && (phase === 'bite' || phase === 'hooked' || landed || fleeing);
      if (!prey.fish.visible) return;
      if (landed) {
        const { landing } = system;
        const { hang, struggle, beat } = landing;
        const from = landing.hooked ? lure : landing.mouth;
        const free = landing.stage === 'away';
        prey.swim(free ? landing.speed : 0.8 * (1 - hang), dt, 0.3 * struggle, landing.stage === 'draw' || free ? 0 : 1);
        prey.place(mouth.set(from.x, from.y - 0.012 * (1 - hang), from.z), fish.heading + 0.1 * struggle * Math.sin(beat - 0.7), hang, {
          roll: landing.roll + (system.alongside ? 0.05 * Math.sin(time * 1.7) : 0),
          bend: 0.5 * struggle * Math.sin(beat),
          sway: landing.sway,
          dt,
        });
      } else {
        sink = fleeing ? sink + dt * 0.25 : 0;
        const speed = Math.hypot(fish.vx, fish.vz);
        const air = system.airborne && !fleeing;
        prey.swim(speed, dt, air ? 0.5 : 0);
        const reach = system.catch.length * ROD.scale * 0.45;
        prey.place(mouth.set(
          fleeing ? fish.x + Math.sin(fish.heading) * reach : lure.x,
          fleeing ? system.water(fish.x, fish.z) - 0.08 - sink : lure.y - (air ? 0 : 0.012),
          fleeing ? fish.z + Math.cos(fish.heading) * reach : lure.z,
        ), fish.heading, 0, {
          pitch: air ? Math.atan2(fish.rise, Math.max(speed, 1.2)) : 0,
          roll: air ? 0.5 * Math.sin(time * 9) : 0,
          dt,
        });
      }
    },
  };
}

