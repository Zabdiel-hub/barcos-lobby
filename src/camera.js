// Cámara de seguimiento con retardo exponencial, independiente de los FPS.
import * as THREE from './three.js';
import { CAMERA_VIEW as CAMERA } from './visual/settings.js';

const RADIUS = Math.hypot(CAMERA.distance, CAMERA.height);
const ELEVATION = Math.atan2(CAMERA.height, CAMERA.distance);
const AHEAD = { yaw: 0, pitch: 0 };

export function createFollowCamera() {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 700);
  let x = 0;
  let z = 0;
  let yaw = 0;

  /** look: giro que el jugador suma a la vista (src/look.js). Con cero queda detrás del barco. */
  function update(pose, dt, look = AHEAD) {
    const kPos = 1 - Math.exp(-CAMERA.positionLag * dt);
    const kYaw = 1 - Math.exp(-CAMERA.yawLag * dt);
    x += (pose.x - x) * kPos;
    z += (pose.z - z) * kPos;
    yaw += (pose.heading - yaw) * kYaw; // heading es continuo: no hay salto en ±180°

    const fx = -Math.sin(yaw + look.yaw);
    const fz = -Math.cos(yaw + look.yaw);
    const elevation = ELEVATION + look.pitch;
    const distance = RADIUS * Math.cos(elevation);
    camera.position.set(x - fx * distance, RADIUS * Math.sin(elevation), z - fz * distance);
    // Al bajar la cámara, la mirada sube del barco al horizonte y a los cerros.
    camera.lookAt(x + fx * CAMERA.lookAhead, Math.max(0, -look.pitch) * 6, z + fz * CAMERA.lookAhead);
  }

  /** Coloca la cámara en su sitio sin transición (dt infinito → factor 1). */
  const snap = (pose) => update(pose, Infinity);

  return { camera, update, snap };
}
