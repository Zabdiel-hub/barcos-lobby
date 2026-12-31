// Detalle justo de los seres vivos: de lejos no se envían a la gráfica triángulos más pequeños que un píxel,
// y lo que queda fuera de la vista no se dibuja. La malla es la misma: solo cambia qué vértices se unen.
import * as THREE from '../three.js';
import { CASTERS, addOutline } from './living.js';

const CELLS = [0.006, 0.012, 0.024, 0.048]; // m entre vértices en cada nivel, en medidas de la malla
const FINE = 0.6;       // px que puede moverse un vértice sin que se note
const ECHO = 2;         // nivel para la sombra y el reflejo, que van a baja resolución
const SPECK = 2;        // px de alto por debajo de los que no se dibuja
const reduced = new WeakMap(); // geometría -> [entera, nivel 1, ...]

/** Une los vértices de cada celda que miran al mismo lado y mueve el mismo hueso. Comparte los datos de la original. */
export function thin(geometry, cell) {
  const { position, normal, aKind, skinIndex, skinWeight } = geometry.attributes;
  const p = position.array;
  const n = normal.array;
  const same = new Uint32Array(position.count);
  const first = new Map();
  for (let i = 0; i < position.count; i++) {
    const o = i * 3;
    const [x, y, z] = [Math.abs(n[o]), Math.abs(n[o + 1]), Math.abs(n[o + 2])];
    const axis = x > y && x > z ? 0 : y > z ? 1 : 2;
    const side = axis * 2 + (n[o + axis] < 0 ? 1 : 0);
    const bone = skinIndex ? skinIndex.getComponent(i, skinWeight.getComponent(i, 1) > 0.5 ? 1 : 0) : 0;
    const kind = aKind ? aKind.array[i * 2] : 0;
    let key = Math.floor(p[o] / cell) + 2048;
    key = key * 4096 + Math.floor(p[o + 1] / cell) + 2048;
    key = key * 4096 + Math.floor(p[o + 2] / cell) + 2048;
    key = ((key * 6 + side) * 32 + bone) * 32 + kind;
    const found = first.get(key);
    if (found === undefined) first.set(key, i);
    same[i] = found ?? i;
  }
  const from = geometry.index.array;
  const index = [];
  for (let i = 0; i < from.length; i += 3) {
    const [a, b, c] = [same[from[i]], same[from[i + 1]], same[from[i + 2]]];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  const lean = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) lean.setAttribute(name, attribute);
  lean.setIndex(index);
  return lean;
}

function levels(geometry) {
  if (!reduced.has(geometry)) reduced.set(geometry, [geometry, ...CELLS.map((cell) => thin(geometry, cell))]);
  return reduced.get(geometry);
}

/** Nivel más ligero cuyo error no llega a FINE. px: píxeles por metro de la malla. */
export function levelFor(px) {
  let level = 0;
  while (level < CELLS.length && CELLS[level] * px < FINE) level++;
  return level;
}

const DRY = 4;                  // capa de lo que se refleja pero no toca el agua
const crowd = new Set();
const center = new THREE.Vector3();

/**
 * Viste un cuerpo con esqueleto: contorno, sombra, reflejo y nivel de detalle.
 * reach: esfera que lo contiene en cualquier postura, en medidas de la malla. cap: grosor máximo del contorno.
 * swims: puede meterse en el agua, y entonces también se ve a través de ella.
 */
export function addLiving(mesh, { cap, swims = false, reach = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35) }) {
  const line = addOutline(mesh, cap);
  const echo = new THREE.SkinnedMesh(mesh.geometry, mesh.material); // el que se ve en la sombra y en el agua
  echo.bind(mesh.skeleton, mesh.bindMatrix);
  echo.layers.set(swims ? 1 : DRY);
  echo.layers.enable(CASTERS);
  mesh.add(echo);
  for (const m of [mesh, line, echo]) if (m) {
    m.boundingSphere = reach;
    m.frustumCulled = true;
  }
  const being = {
    mesh, reach,
    wear(geometry) {
      this.shapes = levels(geometry);
      this.show(0);
    },
    show(level) {
      mesh.geometry = this.shapes[level];
      if (line) line.geometry = mesh.geometry;
      echo.geometry = this.shapes[Math.max(ECHO, level)];
    },
    /** Demasiado lejos para verse: nada en ninguna pasada. */
    hide(on) {
      if (on) mesh.layers.disable(0); else mesh.layers.enable(0);
      if (line) line.layers.mask = mesh.layers.mask;
      echo.visible = !on;
    },
    dispose() {
      crowd.delete(this);
      line?.material.dispose();
    },
  };
  being.wear(mesh.geometry);
  crowd.add(being);
  return being;
}

/** Una vez por fotograma, con todo colocado. focal: px por unidad a una unidad de distancia. */
export function updateLiving(camera, focal) {
  for (const being of crowd) {
    const { mesh, reach } = being;
    const { elements: m } = mesh.matrixWorld;
    center.copy(reach.center).applyMatrix4(mesh.matrixWorld);
    const size = Math.hypot(m[4], m[5], m[6]);
    // Hasta lo más cercano del cuerpo, no hasta su centro.
    const near = Math.max(0.05, center.distanceTo(camera.position) - reach.radius * size);
    const px = (focal * size) / near;
    being.hide(px * reach.radius < SPECK);
    being.show(levelFor(px));
  }
}
