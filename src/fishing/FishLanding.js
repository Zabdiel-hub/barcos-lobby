// Saca el pez del agua, lo enseña y lo devuelve al mar. Lógica pura, sin render.
//
// draw (llega a la superficie) -> lift (sale, la cabeza primero) -> hold (cuelga) -> lower -> away
// Los que pesan demasiado no se izan: draw -> hold (junto al barco) -> away.
import { LANDING, LINE } from './settings.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => t * t * (3 - 2 * t);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class FishLanding {
  constructor(random, emit) {
    this.random = random;
    this.emit = emit;
    this.stage = 'away';
    this.clock = 0;
    this.extra = 0;      // s de más enseñando el pez
    this.hang = 0;       // 0 = tumbado en el agua, 1 = vertical
    this.roll = 0;       // de costado, solo los grandes
    this.struggle = 0;   // 0..1, fuerza del coletazo en curso
    this.beat = 0;       // rad, vaivén de la cola
    this.sway = { x: 0, z: 0, vx: 0, vz: 0 }; // rad, balanceo del cuerpo bajo la boca
    this.velocity = { x: 0, y: 0, z: 0 };
  }

  /** length: largo del pez en el mundo · big: no se iza · bearing: dirección del lance. */
  start({ fish, length, big, bearing }) {
    Object.assign(this, { length, big, bearing, hang: 0, roll: 0, struggle: 0, beat: 0, spin: 0, wet: 1, clear: false, energy: 1 });
    Object.assign(this.sway, { x: 0, z: 0, vx: 0, vz: 0 });
    this.velocity.x = clamp(fish.vx, -1.2, 1.2);
    this.velocity.y = 0;
    this.velocity.z = clamp(fish.vz, -1.2, 1.2);
    this.burst = 0.75;
    this.rest = 0;
    this.drip = 0;
    // Enseña el costado que le quede más a mano.
    this.show = bearing + (wrap(fish.heading - bearing) > 0 ? 1 : -1) * Math.PI / 2;
    this.go('draw');
  }

  go(stage) {
    this.stage = stage;
    this.clock = 0;
    this.skipped = false;
    this.emit('landing', { stage });
  }

  /** El jugador no quiere esperar más. */
  skip() {
    if (this.stage === 'hold' && this.clock > 0.6) this.skipped = true;
  }

  get done() { return this.stage === 'away' && this.clock > LANDING.away; }
  /** Todavía va sujeto por la boca. */
  get hooked() { return this.stage !== 'away'; }
  get reeling() { return (this.stage === 'draw' && !this.big) || this.stage === 'lift'; }
  get liftTime() { return LANDING.lift * (0.8 + 0.8 * this.length); }

  step(dt, tip, lure, fish, water) {
    this.clock += dt;
    this.thrash(dt);
    if (this.stage === 'away') this.swimOff(dt, lure, fish, water);
    else this.pull(dt, tip, lure, fish, water);
  }

  /** Coletazos por ráfagas, con descansos cada vez más largos: así pelea un pez cansado. */
  thrash(dt) {
    if (this.burst > 0) this.burst -= dt;
    else if ((this.rest -= dt) <= 0 && this.stage !== 'away') {
      this.burst = 0.45 + 0.6 * this.random();
      this.rest = 0.5 + (1.1 + 0.8 * this.random()) * (1.6 - this.energy);
      this.force = (0.55 + 0.45 * this.random()) * this.energy;
      this.emit('flop', { strength: this.force, size: this.length });
      this.energy = Math.max(0.35, this.energy * 0.84);
    }
    const target = this.burst > 0 && this.stage !== 'away' ? this.force ?? 0.7 : 0;
    this.struggle += (target - this.struggle) * (1 - Math.exp(-(target > this.struggle ? 11 : 4.5) * dt));
    this.beat += dt * (9 + 12 * this.struggle) * Math.min(1.35, 0.5 / Math.sqrt(this.length));
  }

  pull(dt, tip, lure, fish, water) {
    const { stage, clock, length, big, velocity: v } = this;
    const surface = water(lure.x, lure.z);
    const top = tip.y - LINE.dangle;
    const ahead = { x: Math.sin(this.bearing), z: Math.cos(this.bearing) };

    // Adónde va la boca.
    let raise = 0;
    let out = big ? 0.12 : 0.2;
    if (stage === 'lift') raise = smooth(clamp(clock / this.liftTime, 0, 1));
    else if (stage === 'hold' && !big) raise = 1;
    else if (stage === 'lower') raise = 1 - smooth(clamp(clock / LANDING.lower, 0, 1));
    out *= 1 - raise;
    const y = surface + 0.01 + (top - surface - 0.01) * raise;

    // En el agua avanza con rozamiento; en el aire cuelga y oscila como un péndulo.
    const free = big ? 0 : smooth(clamp(this.hang * 1.2 - 0.2, 0, 1));
    const swing = Math.sqrt(LANDING.gravity / (LINE.dangle + length * 0.5));
    const w = 3.1 + (swing - 3.1) * free;
    const damp = 2 * w * (1 - 0.86 * free);
    const kick = 6 * this.struggle * Math.sin(this.beat) * (0.3 + 0.7 * free);
    const ax = (tip.x + ahead.x * out - lure.x) * w * w - v.x * damp + Math.cos(fish.heading) * kick;
    const az = (tip.z + ahead.z * out - lure.z) * w * w - v.z * damp - Math.sin(fish.heading) * kick;
    v.x += ax * dt;
    v.z += az * dt;
    v.y += ((y - lure.y) * 64 - v.y * 16) * dt;
    lure.x += v.x * dt;
    lure.y += v.y * dt;
    lure.z += v.z * dt;

    // Mientras la cola siga en el agua, el cuerpo se levanta lo que permite su largo.
    const height = lure.y - water(lure.x, lure.z);
    const tilt = big ? 0 : Math.asin(clamp(height / length, 0, 1)) / (Math.PI / 2);
    this.hang += (tilt - this.hang) * (1 - Math.exp(-9 * dt));

    // El cuerpo se retrasa respecto a la boca y luego se balancea.
    const s = this.sway;
    const k = (1.5 * LANDING.gravity) / length;
    for (const [axis, speed, a] of [['x', 'vx', ax], ['z', 'vz', az]]) {
      s[speed] += (-k * s[axis] - 0.45 * Math.sqrt(k) * s[speed] - (0.7 * a) / length) * dt;
      s[axis] = clamp(s[axis] + s[speed] * dt, -0.55, 0.55);
    }

    // Rumbo: primero hacia el pescador; al salir gira despacio y enseña el costado.
    const aside = big ? smooth(clamp((stage === 'draw' ? clock : 9) / LANDING.drawBig, 0, 1)) : smooth(clamp(this.hang, 0, 1));
    const facing = this.bearing + Math.PI;
    const idle = big ? 0.05 * Math.sin(clock * 1.1) : 0.32 * aside * Math.sin(clock * 0.8);
    const want = facing + wrap(this.show - facing) * aside + idle;
    this.spin += (wrap(want - fish.heading) * 14 - this.spin * 6.5) * dt;
    fish.heading = wrap(fish.heading + this.spin * dt);
    this.roll += ((big && stage === 'hold' ? -0.95 : 0) - this.roll) * (1 - Math.exp(-2 * dt));

    this.drops(dt, lure, fish, height);

    const next = {
      draw: big ? LANDING.drawBig : LANDING.draw,
      lift: this.liftTime + 0.25,
      hold: LANDING.hold + this.extra,
      lower: LANDING.lower + 0.3,
    }[stage];
    if (this.clock < next && !this.skipped) return;
    if (stage === 'draw') this.go(big ? 'hold' : 'lift');
    else if (stage === 'lift') this.go('hold');
    else if (stage === 'hold' && !big) this.go('lower');
    else {
      const reach = length * 0.45;
      fish.x = lure.x - Math.sin(fish.heading) * reach;
      fish.z = lure.z - Math.cos(fish.heading) * reach;
      this.depth = surface - lure.y;
      this.mouth = { ...lure };
      this.speed = 0;
      this.emit('splash', { x: fish.x, z: fish.z, strength: 0.45 });
      this.go('away');
    }
  }

  /** Agua que chorrea y salpicaduras de la cola. */
  drops(dt, lure, fish, height) {
    const back = this.length * Math.cos(this.hang * Math.PI / 2);
    const x = lure.x - Math.sin(fish.heading) * back;
    const z = lure.z - Math.cos(fish.heading) * back;
    if (height > 0.04) this.wet *= Math.exp(-dt / 2.4);
    const inWater = height < this.length * 0.97;
    this.drip -= dt * (inWater ? this.struggle * 1.4 : this.wet);
    if (this.drip <= 0) {
      this.drip = 0.13 + 0.16 * this.random();
      if (inWater && this.struggle > 0.3) this.emit('splash', { x, z, strength: 0.2 + 0.25 * this.struggle });
      else if (!inWater && this.wet > 0.1) this.emit('drip', { x, z });
    }
    if (!inWater && !this.clear) { // la cola se despega
      this.clear = true;
      this.emit('splash', { x, z, strength: 0.35 });
    }
  }

  /** Libre: coge velocidad, se da la vuelta y se hunde. */
  swimOff(dt, lure, fish, water) {
    const away = this.bearing + Math.sign(wrap(fish.heading - this.bearing) || 1) * 0.35;
    this.speed += (2.3 - this.speed) * (1 - Math.exp(-1.7 * dt));
    fish.heading = wrap(fish.heading + clamp(wrap(away - fish.heading), -1, 1) * 2.6 * dt);
    fish.vx = Math.sin(fish.heading) * this.speed;
    fish.vz = Math.cos(fish.heading) * this.speed;
    fish.x += fish.vx * dt;
    fish.z += fish.vz * dt;
    this.depth += dt * 0.2 * Math.min(1, this.clock * 1.4);
    this.hang *= Math.exp(-5 * dt);
    this.roll *= Math.exp(-3 * dt);
    this.sway.x *= Math.exp(-5 * dt);
    this.sway.z *= Math.exp(-5 * dt);
    const reach = this.length * 0.45;
    this.mouth = {
      x: fish.x + Math.sin(fish.heading) * reach,
      y: water(fish.x, fish.z) - this.depth,
      z: fish.z + Math.cos(fish.heading) * reach,
    };
  }
}
