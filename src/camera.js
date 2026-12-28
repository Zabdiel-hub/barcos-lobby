// Cámara de seguimiento con retardo exponencial, independiente de los FPS.
import * as THREE from './three.js';
import { CAMERA_VIEW as CAMERA } from './visual/settings.js';

export function createFollowCamera() {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 700);
  let x = 0;
  let z = 0;
  let yaw = 0;

  function update(pose, dt) {
    const kPos = 1 - Math.exp(-CAMERA.positionLag * dt);
    const kYaw = 1 - Math.exp(-CAMERA.yawLag * dt);
    x += (pose.x - x) * kPos;
    z += (pose.z - z) * kPos;
    yaw += (pose.heading - yaw) * kYaw; // heading es continuo: no hay salto en ±180°

    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    camera.position.set(x - fx * CAMERA.distance, CAMERA.height, z - fz * CAMERA.distance);
    camera.lookAt(x + fx * CAMERA.lookAhead, 0, z + fz * CAMERA.lookAhead);
  }

  /** Coloca la cámara en su sitio sin transición (dt infinito → factor 1). */
  const snap = (pose) => update(pose, Infinity);

  return { camera, update, snap };
}
