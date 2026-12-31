// Primera persona: coloca manos y caña según el estado de la pesca y dibuja sedal, pez y señuelo.
// Lee FishingSystem; nunca decide nada del juego.
import * as THREE from '../../three.js';
import { createSolidMaterial } from '../../visual/solidMaterial.js';
import { LANDING, ROD } from '../settings.js';
import { SPECIES, pickCatch } from '../species.js';
import { createCatch } from './fish.js';
import { createLineMesh } from './line.js';
import { createRod } from './rod.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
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
  let crank = 0;
  let cranking = 0; // rad/s de la manivela
  let time = 0;
  let sink = 0;
  // Los primeros fotogramas dibujan todo ante la cámara, tapado aún por la pantalla de carga, y
  // cambian una vez de pez: así ni entrar a pescar ni la primera picada dan un tirón.
  let warming = 5;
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
    get tip() { return rod.tip; },
    dress: rod.dress,

    /** Mueve brazos y caña; deja la punta lista para la simulación. raise: 0 = manos fuera de plano. */
    animate(system, camera, raise, relativeFish, dt) {
      time += dt;
      rig.visible = raise > 0;
      if (!rig.visible) return;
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
      const force = system.phase === 'hooked' || system.phase === 'bite' ? 0.1 + 0.9 * system.tension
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

