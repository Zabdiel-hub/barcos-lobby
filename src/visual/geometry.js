// Utilidades para modelar con código y fundir todo en una sola malla (1 draw call).
import * as THREE from '../three.js';
import { KIND } from './solidMaterial.js';

/** Superficie paramétrica: point(u, v) -> [x, y, z], con u y v en 0..1. */
export function surface(nu, nv, point) {
  const positions = [];
  const uvs = [];
  const index = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      positions.push(...point(i / nu, j / nv));
      uvs.push(i / nu, j / nv);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function box(w, h, d, x, y, z) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/** Cilindro entre dos puntos. */
export function rod(from, to, radius, sides = 6) {
  const a = new THREE.Vector3(...from);
  const direction = new THREE.Vector3(...to).sub(a);
  const length = direction.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return new THREE.CylinderGeometry(radius, radius, length, sides, 1)
    .translate(0, length / 2, 0)
    .applyQuaternion(turn)
    .translate(a.x, a.y, a.z);
}

export function rope(points, radius, segments = 12, sides = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, sides);
}

/** Acumula piezas con sus atributos de superficie y las funde en una geometría. */
export function createBuilder() {
  const data = { position: [], normal: [], color: [], aSurface: [], aKind: [], aDecal: [] };
  const index = [];
  const resolve = (option, p) => (typeof option === 'function' ? option(...p) : option);

  /** ao, glow, band y wave: número o función (x, y, z, u, v). decal: (u, v, x, y, z) -> [u, v] del atlas. grain: eje de la veta (0 x, 1 y, 2 z). tint: (x, y, z, u, v) -> [r, g, b], en lugar de color. */
  function add(geometry, { color, tint, ao = 1, glow = 0, band = -1, wave = 0, decal, kind = KIND.paint, grain = 2 }) {
    const { position, normal, uv } = geometry.attributes;
    const base = data.position.length / 3;
    const { r, g, b } = new THREE.Color(color);
    for (let i = 0; i < position.count; i++) {
      const p = [position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i)];
      data.position.push(p[0], p[1], p[2]);
      data.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      data.color.push(...(tint ? tint(...p) : [r, g, b]));
      data.aSurface.push(resolve(ao, p), resolve(glow, p), resolve(band, p), resolve(wave, p));
      data.aKind.push(kind, grain);
      data.aDecal.push(...(decal ? decal(p[3], p[4], p[0], p[1], p[2]) : [-1, -1]));
    }
    for (let i = 0; i < geometry.index.count; i++) index.push(geometry.index.getX(i) + base);
    geometry.dispose();
  }

  function build() {
    const merged = new THREE.BufferGeometry();
    const sizes = { position: 3, normal: 3, color: 3, aSurface: 4, aKind: 2, aDecal: 2 };
    for (const [name, values] of Object.entries(data)) {
      merged.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name]));
    }
    merged.setIndex(index);
    return merged;
  }

  return { add, build };
}
