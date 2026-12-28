// Pargo y señuelo. El pez mira a +Z y nada doblando el cuerpo en el shader.
import * as THREE from '../../three.js';
import { createBuilder, surface } from '../../visual/geometry.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND, createSolidMaterial } from '../../visual/solidMaterial.js';

const LENGTH = 0.42;
const zAt = (s) => (0.5 - s) * LENGTH; // s: 0 = hocico, 1 = base de la cola
const bump = (s, peak, sharp) => (s / peak) ** sharp * Math.exp((sharp * (1 - (s / peak) ** 2)) / 2);
const top = (s) => 0.073 * bump(s, 0.34, 0.75) * (1 - 0.35 * s) + 0.004;
const bottom = (s) => 0.062 * bump(s, 0.38, 0.8) * (1 - 0.35 * s) + 0.003;
const half = (s) => 0.036 * bump(s, 0.33, 0.7) * (1 - 0.55 * s) + 0.002;
const sway = (z) => Math.max(0, 0.32 - z / LENGTH) ** 1.6;

function buildFish() {
  const { add, build } = createBuilder();
  const wave = (x, y, z) => sway(z);
  add(surface(30, 20, (s, v) => {
    const a = v * Math.PI * 2;
    const c = Math.cos(a);
    return [Math.sin(a) * half(s) * (0.85 + 0.15 * Math.abs(c)), c * (c > 0 ? top(s) : bottom(s)), zAt(s * 0.94)];
  }), { color: C.fish, wave, kind: KIND.fish });

  // Aletas: láminas finas, dentadas en el borde.
  const fin = (s0, s1, base, height, lean, spikes) => add(surface(16, 4, (u, v) => {
    const s = s0 + (s1 - s0) * u;
    const crest = Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12)) ** 0.6 * (1 - 0.12 * Math.abs(Math.sin(u * Math.PI * spikes)));
    return [0, base(s) + height * crest * v, zAt(s) - lean * v];
  }), { color: C.fishFin, glow: 0.6, wave, kind: KIND.fish });
  fin(0.26, 0.8, (s) => top(s) * 0.92, 0.042, 0.02, 9);
  fin(0.6, 0.8, (s) => -bottom(s) * 0.9, -0.034, 0.02, 4);
  add(surface(8, 10, (u, v) => { // cola ahorquillada
    const y = (v - 0.5) * 2;
    return [0, y * (0.014 + 0.064 * u), zAt(0.92) - u * (0.042 + 0.048 * Math.abs(y) ** 1.4)];
  }), { color: C.fishFin, glow: 0.6, wave, kind: KIND.fish });
  for (const side of [-1, 1]) {
    add(surface(6, 4, (u, v) => [side * (half(0.3) * 0.9 + 0.028 * u), -0.008 - 0.022 * u + (v - 0.5) * 0.028 * (0.4 + u), zAt(0.3) - 0.048 * u]), {
      color: C.fishFin, glow: 0.6, kind: KIND.fish,
    });
    add(new THREE.SphereGeometry(0.0095, 12, 10).scale(0.45, 1, 1).translate(side * half(0.13) * 0.95, 0.017, zAt(0.125)), { color: C.gold, kind: KIND.gloss });
    add(new THREE.SphereGeometry(0.0056, 10, 8).scale(0.6, 1, 1).translate(side * (half(0.13) * 0.95 + 0.003), 0.017, zAt(0.125)), { color: 0x080808, kind: KIND.gloss });
  }
  return build();
}

function buildLure() {
  const { add, build } = createBuilder();
  const body = new THREE.SphereGeometry(1, 16, 12);
  add(body, { color: C.lure, kind: KIND.gloss });
  const g = build();
  // Mitad roja y mitad crema, con vientre afinado.
  const color = new THREE.Color(C.hullCream);
  for (let i = 0; i < g.attributes.position.count; i++) {
    if (g.attributes.position.getZ(i) < 0.1) g.attributes.color.setXYZ(i, color.r, color.g, color.b);
  }
  return g.scale(0.0125, 0.0145, 0.036);
}

export function createCatch(shared, absorption) {
  const uSwim = { value: new THREE.Vector2(0, 0.02) }; // fase, amplitud (m)
  const fish = new THREE.Mesh(buildFish(), createSolidMaterial(shared, { defines: { DRY: '', SWIM: '' }, uniforms: { uAbsorption: absorption, uSwim } }));
  const lure = new THREE.Mesh(buildLure(), createSolidMaterial(shared, { defines: { DRY: '' }, uniforms: { uAbsorption: absorption } }));
  fish.rotation.order = 'YXZ';
  for (const mesh of [fish, lure]) {
    mesh.layers.enable(1); // también se ve bajo el agua y reflejado
    mesh.visible = false;
  }
  let phase = 0;
  return {
    fish,
    lure,
    /** speed: rapidez de nado, que marca el ritmo de la cola. */
    swim(speed, dt) {
      phase += (5 + speed * 9) * dt;
      uSwim.value.set(phase, 0.016 + 0.012 * Math.min(1, speed / 3));
    },
    /** Pez con la boca en p. hanging: 0 = nadando, 1 = colgado del sedal. */
    place(p, heading, hanging) {
      fish.rotation.set(-hanging * Math.PI / 2, heading, 0);
      fish.position.set(0, 0, -LENGTH * 0.49).applyEuler(fish.rotation).add(p);
    },
  };
}
