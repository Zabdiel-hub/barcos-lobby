// Acabado de los seres vivos (animales, peces y personas): sombra suave propia y contorno fino.
// La luz de borde está en solidMaterial.js, con el define LIVE.
import * as THREE from '../three.js';
import { follow } from './lean.js';
import { createTarget } from './pass.js';
import { passMode } from './solidMaterial.js';

export const LIVING = {
  outline: 1.25,  // px del contorno; 0 lo quita
  shadow: 0.85,   // fuerza de la sombra
  shadowSize: 384, // px de lado del mapa de sombra: más pequeño, más difusa
};
export const CASTERS = 3; // capa de los que dan sombra
export const DRY = 4;     // capa de lo que se refleja pero no toca el agua

/** Contorno: la misma malla, algo inflada y vista por dentro. cap: grosor máximo en unidades del mundo.
 * cell: con él, la silueta sale de una malla más ligera (lean.js). */
export function addOutline(mesh, cap, cell = 0) {
  if (!LIVING.outline) return null;
  const { material, geometry } = mesh;
  const ink = new THREE.ShaderMaterial({
    vertexShader: material.vertexShader, fragmentShader: material.fragmentShader,
    defines: { ...material.defines, OUTLINE: '' }, side: THREE.BackSide,
  });
  ink.uniforms = { ...material.uniforms, uOutline: { value: new THREE.Vector2(LIVING.outline, cap) } };
  let line;
  if (mesh.isInstancedMesh) {
    line = new THREE.InstancedMesh(geometry, ink, mesh.count);
    line.instanceMatrix = mesh.instanceMatrix;
  } else if (mesh.isSkinnedMesh) {
    line = new THREE.SkinnedMesh(geometry, ink);
    line.bindMode = mesh.bindMode;
    line.bind(mesh.skeleton, mesh.bindMatrix);
  } else line = new THREE.Mesh(geometry, ink);
  line.frustumCulled = false;
  if (cell) follow(line, mesh, cell);
  mesh.add(line);
  return line;
}

/** cell: m entre vértices de la malla que da la sombra (lean.js); 0, la misma que se ve. */
export function castsShadow(mesh, cell = 0) {
  if (!cell) return void mesh.layers.enable(CASTERS);
  const caster = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, mesh.material) : new THREE.Mesh(mesh.geometry, mesh.material);
  if (mesh.isSkinnedMesh) {
    caster.bindMode = mesh.bindMode;
    caster.bind(mesh.skeleton, mesh.bindMatrix);
  }
  follow(caster, mesh, cell);
  Object.defineProperty(caster, 'material', { get: () => mesh.material, set() {} });
  caster.layers.set(CASTERS);
  caster.frustumCulled = false;
  mesh.add(caster);
}

/** Mapa de sombra pequeño que sigue a lo que se está mirando: el barco, las manos o la ballena. */
export function createSoftShadow(renderer, shared, size = LIVING.shadowSize) {
  const target = createTarget({ depth: true });
  target.setSize(size, size);
  target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  const light = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4);
  light.layers.set(CASTERS);
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  shared.uShadeTune.value.set(size, 0);
  const at = new THREE.Vector3();
  let special = null;
  return {
    /** Algo que se mira en lugar del barco: { x, y, z, radius, size }, o null. size: px del mapa, si se mira de cerca. */
    focus(spot) { special = spot; },
    render(scene, camera, boat) {
      const sun = shared.uSun.value;
      const px = special?.size ?? size;
      if (px !== target.width) target.setSize(px, px);
      shared.uShadeTune.value.x = px;
      const near = camera.position.distanceTo(boat.position) < 1.3; // primera persona
      let radius = near ? 0.95 : 1.6;
      if (special) {
        at.set(special.x, special.y, special.z);
        radius = special.radius;
      } else if (near) camera.getWorldDirection(at).multiplyScalar(0.45).add(camera.position);
      else at.copy(boat.position).setY(boat.position.y + 0.55);
      shared.uShadeTune.value.y = LIVING.shadow * Math.min(1, Math.max(0, sun.y * 8));
      light.left = light.bottom = -radius;
      light.right = light.top = radius;
      light.far = radius * 4;
      light.position.copy(at).addScaledVector(sun, radius * 2);
      light.up.set(0, 0, 1);
      light.lookAt(at);
      light.updateProjectionMatrix();
      light.updateMatrixWorld();
      shared.uShadeMatrix.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
      shared.uShadeTune.value.z = 0.02 * Math.sqrt(radius);
      passMode.value = 3;
      shared.uShade.value = blank; // no se puede leer el mapa mientras se dibuja en él
      renderer.setRenderTarget(target);
      renderer.render(scene, light);
      passMode.value = 0;
      shared.uShade.value = target.depthTexture;
    },
  };
}
