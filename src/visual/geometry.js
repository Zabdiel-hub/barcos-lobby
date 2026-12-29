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
const tone = new THREE.Color();
export function createBuilder() {
  const data = { position: [], normal: [], color: [], aSurface: [], aKind: [], aDecal: [], skinIndex: [], skinWeight: [] };
  const index = [];
  const resolve = (option, p) => (typeof option === 'function' ? option(...p) : option);

  /** ao, glow, band y wave: número o función (x, y, z, u, v). decal: (u, v, x, y, z) -> [u, v] del atlas. grain: eje de la veta (0 x, 1 y, 2 z). tint: (x, y, z, u, v) -> [r, g, b], en lugar de color. bone: (x, y, z, u, v) -> [hueso a, hueso b, cuánto de b], para mallas con esqueleto. */
  function add(geometry, { color, tint, ao = 1, glow = 0, band = -1, wave = 0, decal, kind = KIND.paint, grain = 2, bone }) {
    const position = geometry.attributes.position.array;
    const normal = geometry.attributes.normal.array;
    const uv = geometry.attributes.uv.array;
    const base = data.position.length / 3;
    const { r, g, b } = tone.set(color ?? 0xffffff);
    const count = position.length / 3;
    if (bone) for (let i = 0; i < count; i++) {
      const [a, b, t] = bone(position[i * 3], position[i * 3 + 1], position[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]);
      data.skinIndex.push(a, b, 0, 0);
      data.skinWeight.push(1 - t, t, 0, 0);
    }
    // Sin arreglos intermedios cuando no hay funciones: el mapa pasa por aquí en plena partida.
    const varies = tint || decal || [ao, glow, band, wave].some((o) => typeof o === 'function');
    for (let i = 0, o = 0; i < count; i++, o += 3) {
      const x = position[o];
      const y = position[o + 1];
      const z = position[o + 2];
      data.position.push(x, y, z);
      data.normal.push(normal[o], normal[o + 1], normal[o + 2]);
      data.aKind.push(kind, grain);
      if (!varies) {
        data.color.push(r, g, b);
        data.aSurface.push(ao, glow, band, wave);
        data.aDecal.push(-1, -1);
        continue;
      }
      const p = [x, y, z, uv[i * 2], uv[i * 2 + 1]];
      if (tint) data.color.push(...tint(...p)); else data.color.push(r, g, b);
      data.aSurface.push(resolve(ao, p), resolve(glow, p), resolve(band, p), resolve(wave, p));
      if (decal) data.aDecal.push(...decal(p[3], p[4], x, y, z)); else data.aDecal.push(-1, -1);
    }
    const faces = geometry.index.array;
    for (let i = 0; i < faces.length; i++) index.push(faces[i] + base);
    geometry.dispose();
  }

  function build() {
    const merged = new THREE.BufferGeometry();
    const sizes = { position: 3, normal: 3, color: 3, aSurface: 4, aKind: 2, aDecal: 2, skinWeight: 4 };
    for (const [name, values] of Object.entries(data)) {
      if (!values.length) continue;
      if (name === 'skinIndex') merged.setAttribute(name, new THREE.Uint16BufferAttribute(values, 4));
      else merged.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name]));
    }
    merged.setIndex(index);
    return merged;
  }

  return { add, build };
}
