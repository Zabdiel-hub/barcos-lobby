// Comportamiento del pez enganchado: sprints laterales, quiebros y pausas cortas.
// Lógica pura: no sabe de render ni de teclado. El azar se inyecta para poder probarlo.
import { FISH } from './settings.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const CALM = { speed: 1, strength: 1, jump: 0, tire: 1 };

export class FishAI {
  constructor(random = Math.random) {
    this.random = random;
    this.x = this.z = this.vx = this.vz = 0;
    this.heading = 0;
    this.mode = 'pause';
    this.pull = 0;      // 0..1, fuerza con la que tira ahora
    this.stamina = 1;
    this.traits = CALM;
    this.height = 0;    // m sobre el agua mientras salta
    this.rise = 0;      // m/s hacia arriba
  }

  /** anchor: posición del pescador · bearing: dirección del lance (rad, atan2(x, z)) · traits: carácter de la especie. */
  hook(x, z, anchor, bearing, traits = CALM) {
    this.traits = traits;
    this.height = this.rise = 0;
    Object.assign(this, { x, z, vx: 0, vz: 0, bearing, stamina: 1, pull: 0.9, side: this.random() < 0.5 ? -1 : 1 });
    this.heading = Math.atan2(x - anchor.x, z - anchor.z);
    this.start('sprint', anchor);
  }

  between(a, b) { return a + (b - a) * this.random(); }

  start(mode, anchor) {
    this.mode = mode;
    const away = Math.atan2(this.x - anchor.x, this.z - anchor.z);
    const vigor = 0.55 + 0.45 * this.stamina;
    if (mode === 'sprint') {
      this.timer = this.between(0.7, 1.5) * vigor;
      this.speed = this.between(...FISH.sprintSpeed) * vigor * this.traits.speed;
      this.dart = this.between(0.25, 0.6);
      this.course = away + this.side * this.between(0.9, 1.7);
      if (this.traits.jump > 0 && this.random() < this.traits.jump) this.leapIn = this.timer * 0.35;
    } else if (mode === 'cruise') {
      this.timer = this.between(0.7, 1.5);
      this.speed = FISH.cruiseSpeed;
      this.course = away + this.side * this.between(0.6, 1.5);
    } else {
      this.timer = this.between(0.6, 1.3) + (1 - this.stamina) * 0.8;
      this.speed = 0.2;
      this.course = this.heading;
    }
  }

  /** reel: m/s con los que el sedal lo arrastra hacia el pescador. inside(x, z): zona permitida. */
  update(dt, anchor, reel, inside) {
    this.timer -= dt;
    this.stamina = Math.max(0, this.stamina - FISH.tireRate * this.traits.tire * (reel > 0 ? 1.6 : 0.6) * dt);

    // Salto: sale del agua en arco y vuelve a caer.
    if (this.leapIn > 0 && (this.leapIn -= dt) <= 0) this.rise = this.between(1.7, 2.5) * (0.7 + 0.3 * this.stamina);
    if (this.rise !== 0 || this.height > 0) {
      this.height += this.rise * dt;
      this.rise -= FISH.gravity * dt;
      if (this.height <= 0) this.height = this.rise = 0;
    }

    if (this.mode === 'sprint') {
      this.dart -= dt;
      if (this.dart <= 0) { // quiebro brusco
        this.dart = this.between(0.25, 0.65);
        if (this.random() < 0.5) {
          this.side *= -1;
          this.course = Math.atan2(this.x - anchor.x, this.z - anchor.z) + this.side * this.between(0.8, 1.8);
        } else {
          this.course += this.between(-0.7, 0.7);
        }
      }
    }
    if (this.timer <= 0) {
      const r = this.random();
      if (this.mode === 'sprint') this.start(r < 0.6 ? 'pause' : 'cruise', anchor);
      else this.start(r < 0.4 + 0.4 * this.stamina ? 'sprint' : 'cruise', anchor);
    }

    // Vuelve al sector visible, y no se aleja más que el sedal ni sale del agua permitida.
    const away = Math.atan2(this.x - anchor.x, this.z - anchor.z);
    const distance = Math.hypot(this.x - anchor.x, this.z - anchor.z);
    const drift = wrap(away - this.bearing);
    if (Math.abs(drift) > FISH.sector) {
      this.side = -Math.sign(drift);
      this.course = away + this.side * 1.5;
    }
    if (distance > FISH.maxDistance || !inside(this.x + Math.sin(this.course) * 0.5, this.z + Math.cos(this.course) * 0.5)) {
      this.course = away + this.side * 2.3;
    }

    const blend = 1 - Math.exp(-(FISH.acceleration / Math.max(this.speed, 1)) * dt);
    this.vx += (Math.sin(this.course) * this.speed - this.vx) * blend;
    this.vz += (Math.cos(this.course) * this.speed - this.vz) * blend;
    this.x += (this.vx - Math.sin(away) * reel) * dt;
    this.z += (this.vz - Math.cos(away) * reel) * dt;

    const swim = Math.hypot(this.vx, this.vz);
    if (swim > 0.3) this.heading += wrap(Math.atan2(this.vx, this.vz) - this.heading) * (1 - Math.exp(-14 * dt));

    const force = { sprint: 1, cruise: 0.42, pause: 0.12 }[this.mode] * (0.6 + 0.4 * this.stamina) * this.traits.strength;
    this.pull = clamp(this.pull + (force - this.pull) * (1 - Math.exp(-7 * dt)), 0, 1);
  }
}
