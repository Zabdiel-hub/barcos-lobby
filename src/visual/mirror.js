// Reflejo y refracción a baja resolución. Solo se dibujan panga simplificada,
// pilotes y boyas (capa 1), así que cada pasada son tres llamadas de dibujo.
import * as THREE from '../three.js';
import { passMode } from './solidMaterial.js';
import { DRY } from './living.js';
import { createTarget } from './pass.js';

export function createMirror(renderer) {
  const reflected = createTarget({ hdr: true, depth: true });
  const sunken = createTarget({ hdr: true, depth: true });
  const virtual = new THREE.PerspectiveCamera();
  virtual.layers.set(1);
  const matrix = new THREE.Matrix4();
  const target = new THREE.Vector3();
  let scale = 0;
  let land = false;

  return {
    uniforms: {
      uMirror: { value: reflected.texture },
      uSunken: { value: sunken.texture },
      uMirrorMatrix: { value: matrix },
      uResolution: { value: new THREE.Vector2(1, 1) },
    },

    /** Reflejar también terreno y árboles (capa 2). Sin ello, el agua los aproxima. */
    setLand(on) { land = on; },

    setSize(width, height, newScale) {
      scale = newScale;
      this.uniforms.uResolution.value.set(width, height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      reflected.setSize(w, h);
      sunken.setSize(w, h);
    },

    render(scene, camera) {
      if (scale === 0) return;
      camera.updateMatrixWorld();
      // Cámara reflejada en el plano del agua (y = 0).
      camera.getWorldDirection(target).add(camera.position);
      virtual.position.set(camera.position.x, -camera.position.y, camera.position.z);
      virtual.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      virtual.up.y *= -1;
      virtual.lookAt(target.x, -target.y, target.z);
      virtual.projectionMatrix.copy(camera.projectionMatrix);
      virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      virtual.updateMatrixWorld();
      matrix.multiplyMatrices(virtual.projectionMatrix, virtual.matrixWorldInverse);

      passMode.value = 1;
      virtual.layers.set(1);
      virtual.layers.enable(DRY); // la gente, y lo que hay en tierra firme: se refleja, pero no está bajo el agua
      if (land) virtual.layers.enable(2);
      renderer.setRenderTarget(reflected);
      renderer.render(scene, virtual);

      passMode.value = 2;
      camera.layers.set(1);
      renderer.setRenderTarget(sunken);
      renderer.render(scene, camera);
      camera.layers.set(0);
      passMode.value = 0;
    },
  };
}
