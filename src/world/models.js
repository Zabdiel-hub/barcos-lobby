// Lector mínimo de glTF 2.0 (.glb y .gltf) para sustituir los objetos hechos con código.
// Admite mallas de triángulos sin comprimir (ni Draco ni meshopt), jerarquía de nodos, color por
// vértice, color base y UNA textura de color base. Sin animaciones ni esqueletos.
import * as THREE from '../three.js';
import { createBuilder } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const SCALE = { 5120: 1 / 127, 5121: 1 / 255, 5122: 1 / 32767, 5123: 1 / 65535 };

export function parseContainer(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 12 || view.getUint32(0, true) !== 0x46546c67) {
    return { json: JSON.parse(new TextDecoder().decode(buffer)), binary: null };
  }
  let json = null;
  let binary = null;
  for (let at = 12; at < view.byteLength;) {
    const length = view.getUint32(at, true);
    const type = view.getUint32(at + 4, true);
    const chunk = buffer.slice(at + 8, at + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) binary = chunk;
    at += 8 + length;
  }
  return { json, binary };
}

const get = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
};

/** Devuelve { geometry, map } en el formato del material del juego. scale: unidades por metro. */
export async function loadModel(url, scale) {
  const { json, binary } = parseContainer(await (await get(url)).arrayBuffer());
  if (json.extensionsRequired?.length) throw new Error(`glTF con extensiones no admitidas: ${json.extensionsRequired}`);
  const buffers = await Promise.all((json.buffers ?? []).map(async (b) => (b.uri ? (await get(new URL(b.uri, url))).arrayBuffer() : binary)));

  function read(id) {
    const a = json.accessors[id];
    const n = SIZES[a.type];
    const Type = TYPES[a.componentType];
    const out = new Float32Array(a.count * n);
    if (a.bufferView === undefined) return { data: out, n, count: a.count };
    const v = json.bufferViews[a.bufferView];
    const stride = v.byteStride ?? n * Type.BYTES_PER_ELEMENT;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const k = a.normalized ? SCALE[a.componentType] ?? 1 : 1;
    // Se copia la fila porque su posición puede no estar alineada con el tipo.
    for (let i = 0; i < a.count; i++) {
      const from = start + i * stride;
      const row = new Type(buffers[v.buffer].slice(from, from + n * Type.BYTES_PER_ELEMENT));
      for (let c = 0; c < n; c++) out[i * n + c] = row[c] * k;
    }
    return { data: out, n, count: a.count };
  }

  const builder = createBuilder();
  let image = null;
  function visit(id, parent) {
    const node = json.nodes[id];
    const local = new THREE.Matrix4();
    if (node.matrix) local.fromArray(node.matrix);
    else local.compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])));
    const world = parent.clone().multiply(local);
    for (const part of node.mesh !== undefined ? json.meshes[node.mesh].primitives : []) {
      if ((part.mode ?? 4) !== 4) continue;
      const { POSITION, NORMAL, TEXCOORD_0, COLOR_0 } = part.attributes;
      const position = read(POSITION);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position.data, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(TEXCOORD_0 === undefined ? new Float32Array(position.count * 2) : read(TEXCOORD_0).data, 2));
      g.setIndex(part.indices === undefined ? Array.from({ length: position.count }, (_, i) => i) : Array.from(read(part.indices).data));
      if (NORMAL === undefined) g.computeVertexNormals();
      else g.setAttribute('normal', new THREE.BufferAttribute(read(NORMAL).data, 3));
      g.applyMatrix4(world);
      const pbr = json.materials?.[part.material]?.pbrMetallicRoughness ?? {};
      const base = pbr.baseColorFactor ?? [1, 1, 1, 1];
      const texture = pbr.baseColorTexture ? json.images[json.textures[pbr.baseColorTexture.index].source] : null;
      if (texture) image ??= texture;
      const colors = COLOR_0 === undefined ? null : read(COLOR_0);
      let i = 0;
      builder.add(g, {
        kind: KIND.model,
        tint() {
          const c = colors ? [0, 1, 2].map((k) => colors.data[i * colors.n + k] * base[k]) : base.slice(0, 3);
          i++;
          return c;
        },
        decal: texture && texture === image ? (u, v) => [u, v] : () => [-9, -9],
      });
    }
    for (const child of node.children ?? []) visit(child, world);
  }
  const root = new THREE.Matrix4().makeScale(scale, scale, scale);
  for (const id of json.scenes[json.scene ?? 0].nodes) visit(id, root);

  let map = null;
  if (image) {
    let blob;
    if (image.uri) blob = await (await get(new URL(image.uri, url))).blob();
    else {
      const v = json.bufferViews[image.bufferView];
      blob = new Blob([buffers[v.buffer].slice(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)], { type: image.mimeType });
    }
    const picture = new Image();
    picture.src = URL.createObjectURL(blob);
    await picture.decode();
    map = new THREE.Texture(picture);
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }
  return { geometry: builder.build(), map };
}
