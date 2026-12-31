// Máquina de estados de la pesca. Lógica pura: recibe la punta de la caña y el
// botón, y emite eventos que cámara, sonido y efectos interpretan.
//
// ready -> charge -> swing -> flight -> wait -> bite -> hooked -> landed | broken -> ready
import { effectsOf } from '../rods/effects.js';
import { FishAI } from './FishAI.js';
import { FishLanding } from './FishLanding.js';
import { FishingLinePhysics } from './FishingLinePhysics.js';
import { BITE, CAST, LINE, ROD, TOO_BIG } from './settings.js';
import { pickCatch } from './species.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class FishingSystem {
  /**
   * water(x, z): altura del agua · inside(x, z, margen): dentro de la zona de pesca.
   * speciesAt(x, z): especies que pican ahí; sin ella, todas. Es donde se enchufarán los bancos del mapa.
   */
  constructor({ water, inside, emit, random = Math.random, speciesAt, patience, predator, night, mangrove }) {
    this.rod = effectsOf(null); // lo que cambia la caña en uso
    this.night = night;       // () => ¿es de noche?
    this.mangrove = mangrove; // (x, z) => ¿hay manglar cerca?
    this.predator = predator; // () => depredador que ronda, o null: con él no se pesca
    this.stealIn = null;      // s hasta que se lleva la carnada o el pez
    this.stolen = false;
    this.speciesAt = speciesAt;
    this.patience = patience; // (x, z) => cuánto se alarga la espera ahí
    this.catch = null;    // { species, length, weight } del próximo pez
    this.water = water;
    this.inside = inside;
    this.emit = emit;
    this.random = random;
    this.line = new FishingLinePhysics();
    this.fish = new FishAI(random);
    this.landing = new FishLanding(random, emit);
    this.lure = { x: 0, y: 0, z: 0 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.phase = 'off';
    this.clock = 0;       // s dentro del estado actual
    this.charge = 0;
    this.reeling = false;
    this.held = false;
    this.airborne = false;
    this.idle = 0;        // s de pelea sin recoger
  }

  /** Lo cerca que está de romperse el sedal: por tensión, por tardar en apretar o por dejar que se lo lleve. */
  get tension() {
    if (this.phase === 'bite') return clamp(this.held ? this.line.tension : this.clock / this.reaction, 0, 1);
    if (this.phase !== 'hooked') return 0;
    return clamp(Math.max(this.line.tension, (this.idle / this.runOut) ** 2), 0, 1);
  }

  /** Lo que pelea la especie: cuanto más, menos tiempo da. */
  get vigor() { return this.catch ? this.catch.species.speed * this.catch.species.strength : 1; }

  /** s para apretar tras la picada. */
  get reaction() { return clamp(BITE.react / this.vigor, ...BITE.reactRange) * this.rod.react(this.night?.() ?? false); }

  /** s que aguanta el sedal sin que se recoja. */
  get runOut() { return LINE.runOut / this.vigor; }

  /** El pez rompe el sedal y se va. why: tension, late (no se apretó a tiempo) o empty (se lo llevó todo). */
  snap(tip, why) {
    this.line.recoil(tip);
    this.emit('snap', { x: this.lure.x, z: this.lure.z, why });
    this.enter('broken');
  }

  /** Hay algo en el agua al otro lado del sedal. */
  get lineOut() { return ['flight', 'wait', 'bite', 'hooked'].includes(this.phase); }

  /** Con un depredador cerca, cuenta atrás hasta que ataca. Devuelve true en el momento del mordisco. */
  hunted(dt, soonest, latest) {
    if (!this.predator?.()) {
      this.stealIn = null;
      return false;
    }
    this.stealIn = (this.stealIn ?? soonest + this.random() * (latest - soonest)) - dt;
    return this.stealIn <= 0;
  }

  /** El depredador se lleva lo que haya en el anzuelo. */
  steal(tip, fish) {
    const { lure } = this;
    this.stealIn = null;
    this.stolen = true;
    this.emit('splash', { x: lure.x, z: lure.z, strength: 1 });
    this.line.recoil(tip);
    this.emit('stolen', { x: lure.x, z: lure.z, fish, by: this.predator() });
    this.enter('broken');
  }

  enter(phase) {
    this.phase = phase;
    this.clock = 0;
    this.emit('phase', { phase });
  }

  begin(tip) {
    this.line.reset(tip, LINE.dangle);
    this.held = this.reeling = false;
    this.enter('ready');
  }

  end() {
    this.held = this.reeling = false;
    this.charge = 0;
    this.enter('off');
  }

  press() {
    this.held = true;
    if (this.phase === 'landed') this.landing.skip();
    if (this.phase === 'ready') {
      this.charge = 0;
      this.enter('charge');
    }
  }

  /** aim: dirección horizontal unitaria { x, z } hacia la que mira el pescador. */
  release(aim) {
    this.held = false;
    if (this.phase !== 'charge') return;
    this.aim = { ...aim };
    this.power = Math.max(0.08, this.charge);
    this.enter('swing');
  }

  launch(tip) {
    let distance = CAST.minDistance + (CAST.maxDistance * this.rod.cast - CAST.minDistance) * this.power;
    // Acorta el lance si se sale de la zona, en vez de rechazarlo.
    while (distance > 1.4 && !this.inside(tip.x + this.aim.x * distance, tip.z + this.aim.z * distance, CAST.overshoot)) distance -= 0.25;
    const x = tip.x + this.aim.x * distance;
    const z = tip.z + this.aim.z * distance;
    const time = 0.72 + distance * 0.095;
    this.line.end(this.lure);
    this.velocity.x = (x - this.lure.x) / time;
    this.velocity.z = (z - this.lure.z) / time;
    this.velocity.y = (this.water(x, z) - this.lure.y) / time + 0.5 * CAST.gravity * time;
    this.bearing = Math.atan2(this.aim.x, this.aim.z);
    this.stealIn = null;
    this.stolen = false;
    this.emit('cast', { power: this.power });
    this.enter('flight');
  }

  update(dt, tip) {
    this.clock += dt;
    this.reeling = false;
    const { line, lure, fish } = this;
    const step = (to, options) => line.step(dt, tip, to, { water: this.water, ...options });

    switch (this.phase) {
      case 'ready':
        step(null);
        line.end(lure);
        break;

      case 'charge':
        this.charge = clamp(this.clock / CAST.chargeTime, 0, 1);
        step(null);
        line.end(lure);
        break;

      case 'swing':
        step(null);
        line.end(lure);
        if (this.clock >= CAST.swingTime) this.launch(tip);
        break;

      case 'flight': {
        this.velocity.y -= CAST.gravity * dt;
        lure.x += this.velocity.x * dt;
        lure.y += this.velocity.y * dt;
        lure.z += this.velocity.z * dt;
        step(lure, { slack: 0.02 });
        if (lure.y <= this.water(lure.x, lure.z) && this.velocity.y < 0) {
          this.biteIn = BITE.minWait + this.random() * (BITE.maxWait - BITE.minWait);
          this.biteIn *= (this.patience?.(lure.x, lure.z) ?? 1) * this.rod.wait(this.mangrove?.(lure.x, lure.z) ?? false);
          this.catch = pickCatch(this.random, this.speciesAt?.(lure.x, lure.z));
          this.emit('splash', { x: lure.x, z: lure.z, strength: 0.7 });
          this.enter('wait');
        }
        break;
      }

      case 'wait': {
        const dx = tip.x - lure.x;
        const dz = tip.z - lure.z;
        const distance = Math.hypot(dx, dz);
        this.reeling = this.held;
        if (this.held) {
          const pace = LINE.lureReelSpeed * this.rod.reel * dt;
          lure.x += (dx / distance) * pace;
          lure.z += (dz / distance) * pace;
        }
        lure.y = this.water(lure.x, lure.z) + 0.004;
        step(lure, { slack: this.held ? 0.004 : 0.05, taut: this.held ? 0.15 : 0 });
        if (this.predator?.()) { // no pica nada: los peces se han ido
          this.biteIn = Math.max(this.biteIn, BITE.minWait);
          if (this.hunted(dt, 3, 8) && distance > 1.2) {
            this.steal(tip, false);
            break;
          }
        } else {
          this.stealIn = null;
          this.biteIn -= dt;
        }
        if (distance < 0.75) {
          line.reset(tip, LINE.dangle);
          this.enter('ready');
        } else if (this.biteIn <= 0 && distance > 1.6) {
          fish.hook(lure.x, lure.z, tip, this.bearing, { ...this.catch.species, tire: this.catch.species.tire * this.rod.tire(this.catch) });
          line.tension = 0.45;
          line.limit = 0;
          this.idle = 0;
          this.emit('bite', { x: lure.x, z: lure.z });
          this.emit('splash', { x: lure.x, z: lure.z, strength: 1 });
          this.enter('bite');
        }
        break;
      }

      case 'bite': // el tirón: el señuelo desaparece bajo el agua
        fish.update(dt, tip, 0, (x, z) => this.inside(x, z, CAST.overshoot));
        this.follow(dt);
        step(lure, { slack: 0, taut: 0.9 });
        if (this.held && this.clock >= BITE.hookTime * this.rod.hook) this.enter('hooked');
        else if (this.clock >= this.reaction) this.snap(tip, 'late');
        break;

      case 'hooked': {
        this.reeling = this.held;
        fish.update(dt, tip, this.held ? line.reelSpeed(fish.pull) * this.rod.reel : 0, (x, z) => this.inside(x, z, CAST.overshoot));
        this.follow(dt);
        if (this.hunted(dt, 2, 5)) {
          this.steal(tip, true);
          break;
        }
        this.idle = Math.max(0, this.idle + (this.held ? -3 : 1) * dt);
        const snapped = line.strain(dt, fish.pull, this.held, this.rod.tension(this.catch, fish.pull), this.rod.grace);
        if (!snapped && line.limit > 0 && !this.warned) this.emit('limit', {});
        this.warned = line.limit > 0;
        const loose = 1 - clamp(line.tension / 0.45, 0, 1);
        step(lure, { slack: 0.07 * loose * loose, taut: clamp((line.tension - 0.25) / 0.4, 0, 1) });
        if (snapped) this.snap(tip, 'tension');
        else if (this.idle >= this.runOut) this.snap(tip, 'empty');
        else if (Math.hypot(fish.x - tip.x, fish.z - tip.z) < LINE.landDistance) {
          this.emit('splash', { x: fish.x, z: fish.z, strength: 0.55 });
          this.emit('landed', this.catch);
          fish.height = fish.rise = 0;
          this.airborne = false;
          this.landing.start({ fish, length: this.catch.length * ROD.scale, big: this.alongside, bearing: this.bearing });
          this.enter('landed');
        }
        break;
      }

      case 'broken': // el pez huye
        if (!this.stolen) fish.update(dt, tip, 0, (x, z) => this.inside(x, z, CAST.overshoot));
        step(null);
        if (this.clock > 2) {
          line.reset(tip, LINE.dangle);
          this.enter('ready');
        }
        break;

      case 'landed': {
        const { landing } = this;
        landing.step(dt, tip, lure, fish, this.water);
        this.reeling = landing.reeling;
        if (landing.hooked) step(lure, { slack: 0.004, taut: 0.7 });
        else { // suelto: el sedal se recoge solo hasta quedar colgando
          line.length = Math.max(LINE.dangle, line.length - 1.6 * dt);
          line.tension = 0;
          step(null);
        }
        if (landing.done) this.enter('ready');
        break;
      }
    }
  }

  /** Lleva todo lo que hay en el agua con el bote, que va de a a b ({ x, z, heading }). */
  carry(a, b) {
    const turn = b.heading - a.heading;
    if (a.x === b.x && a.z === b.z && turn === 0) return;
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const spin = (o, x = 'x', z = 'z') => {
      if (!o) return;
      [o[x], o[z]] = [c * o[x] + s * o[z], c * o[z] - s * o[x]];
    };
    const shift = (o, x = 'x', z = 'z') => {
      if (!o) return;
      o[x] -= a.x;
      o[z] -= a.z;
      spin(o, x, z);
      o[x] += b.x;
      o[z] += b.z;
    };
    const { fish, landing, line } = this;
    [this.lure, fish, landing.mouth].forEach((o) => shift(o));
    [this.velocity, this.aim, landing.velocity].forEach((o) => spin(o));
    spin(fish, 'vx', 'vz');
    for (const nodes of [line.positions, line.previous]) for (let i = 0; i < nodes.length; i += 3) shift(nodes, i, i + 2);
    fish.heading += turn;
    fish.course += turn;
    fish.bearing += turn;
    landing.bearing += turn;
    landing.show += turn;
    this.bearing += turn;
  }

  get alongside() { return this.catch !== null && this.catch.length > TOO_BIG; }

  /** El extremo del sedal va en la boca del pez, más cerca de la superficie al esprintar. */
  follow(dt) {
    const { fish, lure } = this;
    const reach = this.catch.length * ROD.scale * 0.45; // del centro a la boca
    const depth = 0.085 - 0.07 * fish.pull;
    lure.x = fish.x + Math.sin(fish.heading) * reach;
    lure.z = fish.z + Math.cos(fish.heading) * reach;
    if (fish.height > 0 !== this.airborne) { // sale o entra al agua
      this.airborne = !this.airborne;
      this.emit('splash', { x: fish.x, z: fish.z, strength: 0.6 + 0.4 * Math.min(1, this.catch.length / 2) });
    }
    if (this.airborne) {
      lure.y = this.water(fish.x, fish.z) + fish.height;
      return;
    }
    const y = this.water(lure.x, lure.z) - depth;
    lure.y += (y - lure.y) * (1 - Math.exp(-12 * dt));
  }
}
