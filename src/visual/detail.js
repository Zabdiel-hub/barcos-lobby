// Detalle justo de los seres vivos: de lejos no se envían a la gráfica triángulos más pequeños que un píxel,
// y lo que queda fuera de la vista no se dibuja. La malla es la misma: solo cambia qué vértices se unen.
import * as THREE from '../three.js';
import { thin } from './lean.js';
import { CASTERS, DRY, addOutline } from './living.js';

const CELLS = [0.006, 0.012, 0.024, 0.048]; // m entre vértices en cada nivel, en medidas de la malla
const FINE = 0.6;       // px que puede moverse un vértice sin que se note
const ECHO = 3;         // nivel para la sombra y el reflejo, que van a baja resolución
const SPECK = 2;        // px de alto por debajo de los que no se dibuja
const reduced = new WeakMap(); // geometría -> [entera, nivel 1, ...]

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
