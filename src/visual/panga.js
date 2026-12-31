// Panga pesquera artesanal de Golfito con toldo. Proa en -Z, línea de flotación en y = 0.
// Todo cabe dentro del contorno de colisión de la beta, salvo la pala del timón.
import * as THREE from '../three.js';
import { CANOPY, NEST } from './canopy.js';
import { DECAL, createDecalTexture } from './decals.js';
import { box, createBuilder, rod, rope, surface } from './geometry.js';
import { LENGTH, hullHalf } from './hull.js';
import { buildLamp, LAMP } from './lamp.js';
import { KIND, createSolidMaterial } from './solidMaterial.js';
import { PALETTE } from './settings.js';
import { KEROSENE } from './shared.js';
import { BENCH, POSTS as FEW, benchAt, wallAt } from '../together/deck.js';

const BAND = 0.64; // altura relativa del casco donde el azul pasa a crema
const FLOOR = 0.05;
const POSTS = [-0.44, -0.03, 0.38, 0.78]; // 4 pares

const keelY = (s) => -0.13 + 0.2 * s ** 7;
/** Altura de la borda. s: 0 = popa, 1 = proa. */
export const sheerY = (s) => 0.2 + 0.025 * (1 - s) ** 2 + 0.17 * s ** 2.8;
const flare = (t) => 0.12 * t + 0.88 * t ** 0.2;
const zAt = (s, t = 1) => LENGTH / 2 - LENGTH * s + 0.13 * (1 - t) * s ** 6; // proa lanzada
const sAt = (z) => 0.5 - z / LENGTH;

/** Nido de ramas sobre una tarima atada al toldo: asiento del pelícano. */
function addNest(add, C) {
  const [cx, cy, cz] = NEST;
  let seed = 7;
  const chance = () => { // azar fijo: el nido es siempre el mismo
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const dz of [-0.085, 0, 0.085]) add(box(0.32, 0.011, 0.07, cx, cy - 0.014, cz + dz), { color: C.bench, kind: KIND.wood, grain: 0 });
  add(new THREE.TorusGeometry(0.112, 0.02, 6, 24).rotateX(Math.PI / 2).translate(cx, cy + 0.012, cz), { color: '#3d2d1e', kind: KIND.rope, ao: 0.55 });
  add(new THREE.CircleGeometry(0.11, 20).rotateX(-Math.PI / 2).translate(cx, cy + 0.006, cz), { color: '#5b4630', kind: KIND.rope, ao: 0.4 });
  const tones = ['#7a5f43', '#5d4630', '#8d765a', '#4b3a2a', '#9a8464'];
  for (let i = 0; i < 170; i++) {
    const a = chance() * Math.PI * 2;
    const span = 0.45 + chance() * 0.75;
    const lap = chance() * Math.PI * 2; // en qué lado del rollo va
    const at = (t) => {
      const angle = a + span * (t - 0.5);
      const r = 0.114 + 0.031 * Math.cos(lap + t * 1.6) + (chance() - 0.5) * 0.026;
      return [cx + Math.cos(angle) * r, cy + 0.018 + 0.028 * Math.sin(lap + t * 1.6) + (chance() - 0.4) * 0.022, cz + Math.sin(angle) * r];
    };
    add(rope([at(0), at(0.35), at(0.7), at(1)], 0.0022 + 0.0026 * chance(), 5, 4), {
      color: tones[i % 5], kind: KIND.wood, grain: 0, ao: (x, y) => 0.5 + 0.5 * Math.min(1, Math.max(0, (y - cy) / 0.04)),
    });
  }
  // Cabos que lo atan al borde del toldo.
  for (const side of [-1, 1]) for (const dz of [-0.09, 0.09]) {
    add(rope([[cx + side * 0.14, cy - 0.006, cz + dz], [cx + side * 0.2, cy - 0.022, cz + dz * 1.1], [cx + side * 0.29, cy - 0.075, cz + dz * 1.2]], 0.0045, 6), { color: C.rope, kind: KIND.rope });
  }
}

/** Lo que sube el toldo del bote compartido, para que se vean las caras de quienes van de pie. */
export const HEADROOM = 0.09;
function raise(geometry) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y > 0.45) position.setY(i, y + HEADROOM);
  }
  return geometry;
}
/** Una banca a cada lado, siguiendo la curva del casco, con frente de tablas. */
function addSideBenches(add, parts, C, kind) {
  const { top, front, back } = BENCH;
  const wood = { color: C.bench, ao: 0.75, kind, grain: 2 };
  const z = (v) => front + (back - front) * v;
  const faces = [ // [x interior o de la pared, y] de un borde y del otro
    [[1, top], [0, top]], [[0, top], [0, top - 0.02]], [[0, top - 0.02], [1, top - 0.02]],
  ];
  for (const side of [-1, 1]) {
    const x = (v, wall) => side * (wall ? wallAt(z(v)) + 0.004 : benchAt(z(v)));
    for (const [a, b] of faces) {
      add(surface(parts, 1, (u, v) => {
        const t = side > 0 ? 1 - u : u;
        const [wall, y] = v ? b : a;
        return [x(t, wall), y, z(t)];
      }), wood);
    }
    for (const v of [0, 1]) { // cantos
      const [xa, xb] = [x(v, 0), x(v, 1)];
      add(box(Math.abs(xb - xa), 0.0205, 0.006, (xa + xb) / 2, top - 0.01, z(v)), wood);
    }
    for (const v of [0.12, 0.5, 0.88]) add(box(0.012, top - 0.02 - FLOOR, 0.03, x(v, 0) + side * 0.02, (top - 0.02 + FLOOR) / 2, z(v)), { ...wood, grain: 1, ao: 0.5 }); // patas
  }
}

/** Punto del casco. t: 0 = quilla, 1 = borda. */
function hullPoint(s, t, side, inset = 0) {
  const y = keelY(s) + (sheerY(s) - keelY(s)) * t;
  return [side * Math.max(0, hullHalf(s) - inset) * flare(t), y, zAt(s, t)];
}

/**
 * shared: el bote de «Jugar en el mismo bote», con bancas a los lados, pasillo y sin postes en medio.
 * look: una skin de src/skins (colores y dónde cae cada dibujo), o null para el barco de siempre. No cambia la forma.
 */
function buildGeometry(detailed, shared = false, look = null) {
  const C = look ? { ...PALETTE, ...look.colors } : PALETTE;
  const seat = look ? KIND.paint : KIND.wood;
  const { add, build } = createBuilder();
  const stations = detailed ? 32 : 14;
  const ribs = detailed ? 16 : 8;
  const inside = (x, y) => 0.32 + 0.6 * Math.min(1, Math.max(0, (y - FLOOR) / 0.17));

  // Casco exterior y espejo de popa: azul bajo la franja crema.
  const band = (v) => Math.abs(2 * v - 1) - BAND;
  add(surface(stations, ribs, (s, v) => hullPoint(s, Math.abs(2 * v - 1), Math.sign(2 * v - 1) || 1)), {
    decal: look && ((s, v, x, y) => look.at.hull(s, Math.abs(2 * v - 1), y)),
    color: C.hullBlue, glow: 0.12, band: (x, y, z, u, v) => band(v), ao: (x, y) => (y < 0 ? 0.65 : 0.95),
  });
  add(surface(6, 6, (u, t) => {
    const [x, y, z] = hullPoint(0, t, 1);
    return [x * (2 * u - 1), y, z];
  }), { color: C.hullBlue, band: (x, y, z, u, v) => v - BAND, decal: look && ((u, v, x, y) => look.at.transom(x, y)) });

  // Interior hueco: pared y fondo.
  add(surface(stations, ribs, (s, v) => {
    const [x, y, z] = hullPoint(s * 0.985 + 0.014, Math.abs(2 * v - 1), Math.sign(2 * v - 1) || 1, 0.026);
    return [x, Math.max(y, FLOOR), z];
  }), { color: C.interior, ao: inside });
  add(surface(4, 4, (u, t) => {
    const [x, y] = hullPoint(0.014, t, 1, 0.026);
    return [x * (2 * u - 1), Math.max(y, FLOOR), zAt(0.014)];
  }), { color: C.interior, ao: inside });

  // Borda gruesa.
  const ring = [[-0.034, -0.012], [-0.034, 0.02], [0.01, 0.02], [0.01, -0.012]];
  for (const side of [-1, 1]) {
    ring.forEach((corner, i) => { // una tira por cara, para que las aristas queden vivas
      const face = [corner, ring[(i + 1) % 4]];
      add(surface(stations, 1, (s, v) => {
        const [dx, dy] = face[v];
        return [side * Math.max(0, hullHalf(s) + dx), sheerY(s) + dy, zAt(s)];
      }), { color: C.gunwale, glow: 0.05, decal: look && ((s, v) => look.at.rail(s, v)) });
    });
  }
  add(box(hullHalf(0) * 2, 0.034, 0.045, 0, sheerY(0) + 0.004, 0.875), { color: C.gunwale });

  // Bancas transversales.
  if (shared) addSideBenches(add, detailed ? 16 : 6, C, seat);
  for (const z of shared ? [0.62] : [-0.36, -0.03, 0.3, 0.62]) {
    add(box(hullHalf(sAt(z)) * 1.78, 0.02, 0.1, 0, sheerY(sAt(z)) - 0.055, z), { color: C.bench, ao: 0.7, kind: seat, grain: 0 });
  }

  // Tapa, capitel y poste de proa.
  add(surface(4, 6, (u, v) => {
    const s = 0.84 + 0.155 * v;
    return [(2 * u - 1) * Math.max(0, hullHalf(s) - 0.02), sheerY(s) + 0.008, zAt(s)];
  }), { color: C.hullCream });
  const tip = [0, sheerY(0.96), zAt(0.965)];
  add(rod([0, tip[1] - 0.03, tip[2]], [0, tip[1] + 0.085, tip[2]], 0.017), { color: C.gunwale });
  add(box(0.05, 0.02, 0.05, 0, tip[1] + 0.09, tip[2]), { color: C.hullCream });

  // Toldo: lona crema arqueada, envés verde, cenefa azul y lona verde asomando.
  const canopyWidth = (v) => CANOPY.halfWidth * (1 - 0.16 * v * v);
  const canopyY = (u, v) => CANOPY.height + CANOPY.arch * (1 - u * u) + 0.03 * Math.sin(Math.PI * v);
  const canopyAt = (u, v, drop = 0, out = 0) => [
    u * (canopyWidth(v) + out),
    canopyY(u, v) - drop,
    CANOPY.back + (CANOPY.front - CANOPY.back) * v,
  ];
  const nu = detailed ? 10 : 4;
  const nv = detailed ? 14 : 5;
  add(surface(nu, nv, (u, v) => canopyAt(2 * u - 1, v)), { color: C.canopy, glow: 0.35, kind: KIND.cloth, decal: look && ((u, v) => look.at.canopy(u, v)) });
  add(surface(nu, nv, (u, v) => canopyAt(2 * u - 1, v, 0.018)), { color: C.tarp, glow: 0.45, ao: 0.6, kind: KIND.cloth });
  const edgeAt = (side, t) => [[2 * t - 1, 0], [1, t], [1 - 2 * t, 1], [-1, 1 - t]][side];
  const edge = (p) => {
    const side = Math.min(3, Math.floor(p * 4));
    return edgeAt(side, p * 4 - side);
  };
  const around = detailed ? 128 : 16;
  add(surface(around, 1, (p, v) => canopyAt(...edge(p), v * 0.05 - 0.004, 0.005)), { color: C.valance, glow: 0.5, kind: KIND.cloth });
  const scallop = (p) => 0.07 + 0.026 * Math.abs(Math.sin(p * Math.PI * 24));
  if (look) { // un paño por lado, para que el dibujo no se corte en las esquinas
    for (let side = 0; side < 4; side++) {
      add(surface(around / 4, 1, (t, v) => canopyAt(...edgeAt(side, t), 0.03 + v * scallop((side + t) / 4), -0.008)), {
        color: C.tarp, glow: 0.6, ao: 0.8, kind: KIND.cloth, decal: (t, v) => look.at.valance(side, t, v * scallop((side + t) / 4)),
      });
    }
  } else {
    add(surface(around, 1, (p, v) => canopyAt(...edge(p), 0.03 + v * scallop(p), -0.008)), { color: C.tarp, glow: 0.6, ao: 0.8, kind: KIND.cloth });
  }

  // 8 postes, 4 por banda.
  for (const z of shared ? FEW : POSTS) {
    const v = (CANOPY.back - z) / (CANOPY.back - CANOPY.front);
    for (const side of [-1, 1]) {
      const base = [side * (hullHalf(sAt(z)) - 0.012), sheerY(sAt(z)), z];
      const top = [side * canopyWidth(v) * 0.93, canopyY(0.93, v) - 0.015, z];
      add(rod(base, top, 0.0125, detailed ? 6 : 4), {
        color: C.post, grain: 1,
        ao: (x, y) => 0.45 + 0.55 * Math.sin(Math.PI * Math.min(0.85, Math.max(0.1, (y - base[1]) / (top[1] - base[1])))),
      });
    }
  }
  addNest(add, C);
  add(rod([0.245, 0.66, 0.775], [LAMP[0], LAMP[1] + 0.022, LAMP[2] + 0.012], 0.0075, 6), { color: C.post, grain: 1 }); // brazo del farol
  if (!detailed) return build();

  // Cuerda verde en la proa: dos vueltas al poste y un cabo que cae a cubierta.
  for (const dy of [0.022, 0.038]) {
    add(new THREE.TorusGeometry(0.022, 0.008, 5, 10).rotateX(Math.PI / 2).translate(0, tip[1] + dy, tip[2]), { color: C.rope, kind: KIND.rope });
  }
  add(rope([[0.02, tip[1] + 0.03, tip[2]], [0.05, 0.36, -0.76], [0.02, 0.325, -0.68], [-0.07, 0.26, -0.6], [-0.1, 0.1, -0.52]], 0.008), { color: C.rope, kind: KIND.rope });

  // Boya ocre en la popa.
  add(new THREE.SphereGeometry(0.052, 18, 12).translate(0.17, 0.275, 0.82), { color: C.buoy, glow: 0.1, kind: KIND.plastic });
  add(rope([[0.17, 0.3, 0.8], [0.1, 0.26, 0.82], [0.05, 0.235, 0.86]], 0.006, 6), { color: C.rope, kind: KIND.rope });

  // Bandera sobre el toldo, atrás.
  const mast = [-0.2, 0.72, 0.6];
  add(rod(mast, [mast[0], 0.98, mast[2]], 0.006, 5), { color: C.bench, kind: KIND.wood, grain: 1 });
  add(surface(8, 3, (u, v) => [mast[0], 0.86 + v * 0.11, mast[2] + u * 0.18]), {
    color: C.hullCream, glow: 0.7, kind: KIND.cloth, wave: (x, y, z, u) => u,
    decal: (u, v) => (look ? look.at.flag(u, v) : [DECAL.flag[0] + 0.005 + u * 0.24, v]),
  });
  if (look) return build(); // sin rótulos: taparían el dibujo

  // Rótulos pegados a la curva del casco. En babor se invierte s para que se lean.
  const stick = (side, s0, s1, t0, t1, [u0, u1]) =>
    add(surface(8, 3, (u, v) => {
      const s = side > 0 ? s0 + (s1 - s0) * u : s1 - (s1 - s0) * u;
      const [x, y, z] = hullPoint(s, t0 + (t1 - t0) * v, side);
      return [x + side * 0.005, y, z - 0.002];
    }), { color: C.hullCream, decal: (u, v) => [u0 + (u1 - u0) * u, v] });
  for (const side of [-1, 1]) {
    stick(side, 0.72, 0.85, 0.67, 0.95, DECAL.plate);
    stick(side, 0.3, 0.36, 0.67, 0.96, DECAL.crab);
  }
  return build();
}

/** Centro de la empuñadura del timón, en ejes de la pala. */
export const TILLER = [0, 0.252, -0.225];
function buildRudder(look = null) {
  const C = look ? { ...PALETTE, ...look.colors } : PALETTE;
  const { add, build } = createBuilder();
  add(box(0.03, 0.3, 0.1, 0, 0.05, 0.05), { color: C.bench, kind: look ? KIND.paint : KIND.wood, grain: 1 });
  add(rod([0, 0.2, 0.03], [0, 0.236, -0.15], 0.012), { color: C.bench, kind: KIND.wood, grain: 1 });
  add(rod([0, 0.236, -0.14], [0, TILLER[1] + 0.003, TILLER[2] - 0.035], 0.0058, 10), { color: C.bench, kind: KIND.wood, grain: 1 }); // empuñadura
  return build();
}

/** Capa 0: cámara principal. Capa 1: reflejo y refracción, con la versión simplificada. */
export function createPanga(shared, absorption) {
  const rotation = new THREE.Matrix3();
  const plain = { suits: {}, texture: createDecalTexture(), light: KEROSENE }; // la panga de siempre
  let deck = '';       // 'deck': con el reparto del bote compartido
  let current = plain; // lo que lleva puesto
  /** Una pieza del barco con un aspecto. Se construye la primera vez y se comparte. */
  function piece(name, look = plain, where = '') {
    const skin = look === plain ? null : look;
    return (look.suits[name + where] ??= {
      full: () => (where ? raise(buildGeometry(true, true, skin)) : buildGeometry(true, false, skin)),
      simple: () => (where ? raise(buildGeometry(false, true, skin)) : buildGeometry(false, false, skin)),
      rudder: () => buildRudder(skin),
      lamp: () => buildLamp(skin?.lamp),
    }[name]());
  }
  /** Pone un aspecto en las cuatro mallas de un barco y en su material. */
  function suit([full, simple, rudder, lamp], uniforms, look, where) {
    full.geometry = piece('full', look, where);
    simple.geometry = piece('simple', look, where);
    rudder.geometry = piece('rudder', look);
    lamp.geometry = piece('lamp', look);
    uniforms.uDecals.value = look.texture;
    uniforms.uSkinned.value = Number(look !== plain);
  }
  const material = createSolidMaterial(shared, {
    defines: { BOAT: '', SHADED: '' },
    uniforms: {
      uAbsorption: absorption,
      uDecals: { value: plain.texture },
      uBoatRotation: { value: rotation },
      uSkinned: { value: 0 },
    },
  });
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const full = new THREE.Mesh(piece('full'), material);
  const simple = new THREE.Mesh(piece('simple'), material);
  simple.layers.set(1);
  const rudder = new THREE.Mesh(piece('rudder'), material);
  rudder.position.set(0, 0, LENGTH / 2);
  const lamp = new THREE.Mesh(piece('lamp'), material);
  lamp.position.set(...LAMP);
  lamp.layers.enable(1);
  group.add(full, simple, rudder, lamp);

  const parts = [full, simple, rudder, lamp];
  return {
    group,
    full,
    /** Le pone un aspecto de src/skins, o null para volver al de siempre. */
    wear(look) {
      current = look ?? plain;
      suit(parts, material.uniforms, current, deck);
      shared.uTintA.value.set(...current.light);
    },
    /** Reparto de la cubierta: el de siempre, o el del bote compartido. */
    setShared(on) {
      deck = on ? 'deck' : '';
      suit(parts, material.uniforms, current, deck);
      lamp.position.y = LAMP[1] + (on ? HEADROOM : 0);
    },
    /** El barco con otro material y el aspecto que se pida: para su retrato del inventario. */
    model(make, look) {
      const worn = look ?? plain;
      const own = make({ BOAT: '', SHADED: '' }, { uDecals: { value: worn.texture }, uSkinned: { value: Number(worn !== plain) }, uBoatRotation: { value: new THREE.Matrix3() } });
      const still = new THREE.Group();
      for (const [name, at] of [['full', full], ['rudder', rudder], ['lamp', lamp]]) {
        const mesh = new THREE.Mesh(piece(name, worn), own);
        mesh.position.copy(at.position);
        still.add(mesh);
      }
      still.children[2].position.y = LAMP[1];
      return still;
    },
    /** El barco de otro jugador, con su propio aspecto. */
    copy() {
      const turn = new THREE.Matrix3();
      const own = material.clone();
      own.uniforms = { ...material.uniforms, uBoatRotation: { value: turn }, uDecals: { value: plain.texture }, uSkinned: { value: 0 } };
      const twin = new THREE.Group();
      twin.rotation.order = 'YXZ';
      const [near, far, helm, light] = ['full', 'simple', 'rudder', 'lamp'].map((name) => new THREE.Mesh(piece(name), own));
      far.layers.set(1);
      helm.position.copy(rudder.position);
      light.position.copy(lamp.position);
      light.layers.enable(1);
      twin.add(near, far, helm, light);
      return {
        group: twin,
        rudder: helm,
        lamp: light,
        light: KEROSENE, // color de su farol
        wear(look) {
          suit([near, far, helm, light], own.uniforms, look ?? plain, '');
          this.light = (look ?? plain).light;
        },
        setDetailed(on) {
          near.visible = on && full.visible;
          if (near.visible) far.layers.disable(0); else far.layers.enable(0);
        },
        sync() {
          twin.updateMatrixWorld();
          turn.setFromMatrix4(twin.matrixWorld);
        },
        dispose() { own.dispose(); },
      };
    },
    /** ¿Le cae la lluvia a este punto? Lo que hay bajo el toldo queda seco. */
    exposed: (x, y, z) => y > CANOPY.height - 0.02 || z < CANOPY.front - 0.02 || z > CANOPY.back + 0.01,
    rudder,
    lamp,
    setDetailed(detailed) {
      full.visible = detailed;
      if (detailed) simple.layers.disable(0);
      else simple.layers.enable(0);
    },
    sync() {
      group.updateMatrixWorld();
      rotation.setFromMatrix4(group.matrixWorld);
    },
  };
}
