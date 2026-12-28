// Cámara única del juego: vista del menú, tercera persona al manejar y primera al pescar.
// La vista de seguimiento es la de siempre (src/camera.js); aquí solo se mezcla.
import * as THREE from '../three.js';
import { createFollowCamera } from '../camera.js';
import { CAMERA_FP, CAMERA_MENU, LOOK } from './settings.js';

const MIN_ASPECT = 0.8;
const NEAR = 0.02; // las manos quedan a pocos centímetros
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** En pantallas verticales abre el ángulo para que quepan los lados del barco y las manos. */
function widen(fov, aspect) {
  if (aspect >= MIN_ASPECT) return fov;
  return (Math.atan(Math.tan((fov * Math.PI) / 360) * (MIN_ASPECT / aspect)) * 360) / Math.PI;
}

export class CameraController {
  constructor() {
    this.follow = createFollowCamera();
    this.camera = new THREE.PerspectiveCamera(this.follow.camera.fov, 1, this.follow.camera.near, this.follow.camera.far);
    this.blend = 0;         // 0 = tercera persona, 1 = primera
    this.firstPerson = false;
    this.inMenu = true;
    this.menu = 1;          // 1 = vista del menú, 0 = juego
    this.pointer = { x: 0, y: 0 }; // -1..1
    this.yaw = 0;
    this.pitch = 0;
    this.focus = 0;         // rad hacia el pez, relativos al rumbo
    this.trauma = 0;
    this.time = 0;
    this.ground = null;     // (x, z) => altura del terreno; null en el lobby
    this.lift = 0;
    this.scenic = new THREE.PerspectiveCamera(); // solo posición y giro
    this.eye = new THREE.Vector3();
    this.above = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  snap(pose) {
    this.follow.snap(pose);
    this.firstPerson = false;
    this.blend = this.trauma = 0;
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    if (on && this.blend === 0) this.yaw = this.pitch = this.pointer.x = this.pointer.y = 0;
  }

  leaveMenu() {
    this.inMenu = false;
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Dirección horizontal a la que mira el pescador. */
  aim(pose) {
    const a = pose.heading + this.yaw;
    return { x: -Math.sin(a), z: -Math.cos(a) };
  }

  /** Vista del menú: deja el barco a la derecha del título, o debajo en vertical. */
  orbit(pose) {
    const { radius, height, speed, start } = CAMERA_MENU;
    const a = start + this.time * speed;
    const wide = this.camera.aspect >= 1;
    const side = wide ? 1.35 : 0;
    const r = wide ? radius : radius * 1.15;
    const { scenic } = this;
    scenic.position.set(pose.x + Math.sin(a) * r, height, pose.z + Math.cos(a) * r);
    scenic.lookAt(pose.x - Math.cos(a) * side, wide ? 0.9 : 1.9, pose.z + Math.sin(a) * side);
  }

  /** hull: objeto 3D del barco ya colocado, con su cabeceo y balanceo. */
  update(hull, pose, dt) {
    const { camera, follow } = this;
    this.time += dt;
    follow.update(pose, dt);
    this.blend = clamp(this.blend + (this.firstPerson ? dt : -dt) / CAMERA_FP.transition, 0, 1);
    this.trauma = Math.max(0, this.trauma - 1.7 * dt);

    const k = 1 - Math.exp(-LOOK.lag * dt);
    this.yaw += (clamp(-this.pointer.x * LOOK.yaw + this.focus * LOOK.followFish, -1.2, 1.2) - this.yaw) * k;
    this.pitch += (-this.pointer.y * LOOK.pitch - this.pitch) * k;

    const t = ease(this.blend);
    camera.position.copy(follow.camera.position);
    camera.quaternion.copy(follow.camera.quaternion);
    if (!this.inMenu) this.menu = Math.max(0, this.menu - dt / CAMERA_MENU.transition);
    if (this.menu > 0) {
      const m = ease(this.menu);
      this.orbit(pose);
      camera.position.lerp(this.scenic.position, m);
      camera.quaternion.slerp(this.scenic.quaternion, m);
    }
    if (this.ground) { // junto a la orilla sube para no meterse en el terreno
      const need = Math.max(0, this.ground(camera.position.x, camera.position.z) + 0.7 - camera.position.y);
      this.lift += (need - this.lift) * (1 - Math.exp(-(need > this.lift ? 12 : 3) * Math.min(dt, 0.1)));
      camera.position.y += Math.max(this.lift, need * 0.8);
    }
    if (t > 0) {
      hull.localToWorld(this.eye.set(...CAMERA_FP.eye));
      // Baja por delante del toldo en vez de atravesarlo.
      this.above.copy(this.eye);
      this.above.y += 1.5;
      camera.position.lerp(this.above, t).lerp(this.above.lerp(this.eye, t), t);

      const s = CAMERA_FP.boatSway;
      this.euler.set(CAMERA_FP.basePitch + this.pitch + hull.rotation.x * s, pose.heading + this.yaw, hull.rotation.z * s);
      camera.quaternion.slerp(this.turn.setFromEuler(this.euler), t);

      const shake = this.trauma ** 2 * t;
      const w = this.time;
      camera.rotateX(shake * 0.05 * Math.sin(w * 61));
      camera.rotateY(shake * 0.035 * Math.sin(w * 47 + 1));
      camera.rotateZ(shake * 0.045 * Math.sin(w * 53 + 2));
    }

    const fov = widen(follow.camera.fov + (CAMERA_FP.fov - follow.camera.fov) * t, camera.aspect);
    const near = t > 0 ? NEAR : follow.camera.near;
    if (fov !== camera.fov || near !== camera.near) {
      camera.fov = fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
}
