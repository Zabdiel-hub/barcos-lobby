// Pasadas a pantalla completa y destinos de render.
import * as THREE from '../three.js';

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const triangle = new THREE.BufferGeometry();
triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const mesh = new THREE.Mesh(triangle);
mesh.frustumCulled = false;

export function runPass(renderer, material, target) {
  mesh.material = material;
  renderer.setRenderTarget(target);
  renderer.render(mesh, camera);
}

/** Compila un pase sin dibujarlo. */
export function compilePass(renderer, material, target) {
  mesh.material = material;
  renderer.setRenderTarget(target);
  return renderer.compileAsync(mesh, camera);
}

export function createPass(fragmentShader, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
  });
}

export function createTarget({ hdr = false, depth = false, samples = 0 } = {}) {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: depth,
    samples,
  });
}
