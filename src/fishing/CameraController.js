// Cámara única del juego: tercera persona al manejar y primera al pescar.
// La vista de seguimiento es la de siempre (src/camera.js); aquí solo se mezcla.
import * as THREE from '../three.js';
import { createFollowCamera } from '../camera.js';
import { createLook } from '../look.js';
import { CAMERA_FP, LOOK } from './settings.js';

const PIVOT = 0.6;  // altura del barco que tiene que quedar a la vista
const STEEP = 0.8;  // rad: lo más que sube la cámara para esquivar algo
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
    this.look = createLook(); // giro del jugador al navegar
    this.camera = new THREE.PerspectiveCamera(this.follow.camera.fov, 1, this.follow.camera.near, this.follow.camera.far);
    this.blend = 0;         // 0 = tercera persona, 1 = primera
    this.firstPerson = false;
    this.inMenu = true;
    this.pointer = { x: 0, y: 0 }; // -1..1
    this.yaw = 0;
    this.pitch = 0;
    this.focus = 0;         // rad hacia el pez, relativos al rumbo
    this.trauma = 0;
    this.time = 0;
    this.ground = null;     // (x, z) => altura del terreno; null en el lobby
    this.lift = 0;
    this.blocked = null;    // (x, y, z, margen) => hay un ferri o una casa; null en el lobby
    this.near = 0;          // cuánto se acerca al barco en una escena, 0..1
    this.nearGoal = 0;
    this.rise = 0;          // rad que sube para mirar por encima
    this.view = { yaw: 0, pitch: 0 };
    this.shot = null;       // plano fijo de una escena: { eye, at }
    this.film = 0;          // cuánto manda ese plano, 0..1
    this.shotEye = new THREE.Vector3();
    this.shotAt = new THREE.Vector3();
    this.scenic = new THREE.PerspectiveCamera(); // solo posición y giro
    this.eye = new THREE.Vector3();
    this.deck = null;       // punto de la persona a la que sigue a bordo, o null: se ve el barco entero
    this.deckAt = new THREE.Vector3();
    this.deckK = 0;
    this.seat();
    this.above = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  /** Plano de una escena: mira el barco desde ese giro y se acerca. Sin argumentos, vuelve detrás del barco. */
  show(yaw = 0, pitch = 0, near = 0) {
    this.look.aim(yaw, pitch);
    this.nearGoal = near;
  }

  /** Dónde está quien pesca, en ejes del barco, hacia dónde mira (rad desde la proa) y cuánto agacha la vista. */
  seat(at = CAMERA_FP.eye, facing = 0, bow = 0) {
    this.eyeAt = at;
    this.facing = facing;
    this.bow = bow;
  }

  /** Plano fijo en el mundo: desde eye mirando a at. cut: cambia de golpe, como en el cine. Sin argumentos, vuelve al barco. */
  frame(eye, at, cut = false) {
    if (eye) {
      eye = new THREE.Vector3(...eye);
      at = new THREE.Vector3(...at);
      if (this.camera.aspect < 0.9) eye.lerp(at, -0.4); // en vertical, de más lejos
      if (cut || this.film < 0.02) {
        this.shotEye.copy(eye);
        this.shotAt.copy(at);
      }
    }
    this.shot = eye ? { eye, at } : null;
  }

  snap(pose) {
    this.shot = null;
    this.film = 0;
    this.near = this.nearGoal = 0;
    this.look.reset();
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
    const a = pose.heading + this.facing + this.yaw;
    return { x: -Math.sin(a), z: -Math.cos(a) };
  }

  /** Sube la cámara para mirar por encima si un ferri o una casa se mete entre ella y el barco. */
  dodge(pose, dt) {
    const { follow, look, view } = this;
    const p = follow.camera.position;
    const hidden = (pitch) => {
      view.pitch = pitch;
      follow.update(pose, 0, view);
      for (let s = 0.25; s <= 1.1; s += 0.05) {
        if (this.blocked(pose.x + (p.x - pose.x) * s, PIVOT + (p.y - PIVOT) * s, pose.z + (p.z - pose.z) * s, 0.35)) return true;
      }
      return false;
    };
    view.yaw = look.yaw;
    let pitch = look.pitch;
    while (pitch < STEEP && hidden(pitch)) pitch += 0.08;
    const rise = Math.max(0, Math.min(pitch, STEEP) - look.pitch);
    this.rise += (rise - this.rise) * (1 - Math.exp(-(rise > this.rise ? 9 : 2) * Math.min(dt, 0.1)));
    view.pitch = look.pitch + this.rise;
    follow.update(pose, 0, view);
  }

  /** hull: objeto 3D del barco ya colocado, con su cabeceo y balanceo. */
  update(hull, pose, dt) {
    const { camera, follow } = this;
    this.time += dt;
    this.look.update(dt, this.deck ? 0 : pose.speed ?? 0, this.firstPerson && !this.deck);
    follow.update(pose, dt, this.look);
    if (this.blocked) this.dodge(pose, dt);
    this.blend = clamp(this.blend + (this.firstPerson ? dt : -dt) / CAMERA_FP.transition, 0, 1);
    this.trauma = Math.max(0, this.trauma - 1.7 * dt);

    const k = 1 - Math.exp(-LOOK.lag * dt);
    this.yaw += (clamp(-this.pointer.x * LOOK.yaw + this.focus * LOOK.followFish, -1.2, 1.2) - this.yaw) * k;
    this.pitch += (-this.pointer.y * LOOK.pitch - this.pitch) * k;

    const t = ease(this.blend);
    camera.position.copy(follow.camera.position);
    camera.quaternion.copy(follow.camera.quaternion);
    this.near += ((this.firstPerson ? 0 : this.nearGoal) - this.near) * (1 - Math.exp(-2.5 * dt));
    if (this.near > 0.001) camera.position.lerp(this.above.set(pose.x, PIVOT, pose.z), this.near);
    if (this.ground) { // junto a la orilla sube para no meterse en el terreno
      const need = Math.max(0, this.ground(camera.position.x, camera.position.z) + 0.7 - camera.position.y);
      this.lift += (need - this.lift) * (1 - Math.exp(-(need > this.lift ? 12 : 3) * Math.min(dt, 0.1)));
      camera.position.y += Math.max(this.lift, need * 0.8);
    }
    // A bordo: detrás de la persona y por debajo del toldo.
    this.deckK = clamp(this.deckK + (this.deck ? dt : -dt) / 1.1, 0, 1);
    if (this.deckK > 0) {
      if (this.deck) this.deckAt.copy(this.deck);
      const a = pose.heading + this.look.yaw;
      const up = clamp(0.13 + this.look.pitch * 0.85, -0.06, 0.8);
      const far = camera.aspect < 0.9 ? 1.75 : 1.3;
      const { scenic, deckAt: p } = this;
      scenic.position.set(p.x + Math.sin(a) * far * Math.cos(up), Math.max(0.24, p.y + 0.03 + far * Math.sin(up)), p.z + Math.cos(a) * far * Math.cos(up));
      scenic.lookAt(p.x, p.y + 0.02, p.z);
      camera.position.lerp(scenic.position, ease(this.deckK));
      camera.quaternion.slerp(scenic.quaternion, ease(this.deckK));
    }
    this.film = clamp(this.film + (this.shot ? dt : -dt) / 1.3, 0, 1);
    if (this.film > 0) {
      if (this.shot) {
        this.shotEye.lerp(this.shot.eye, 1 - Math.exp(-2.6 * dt));
        this.shotAt.lerp(this.shot.at, 1 - Math.exp(-2.6 * dt));
      }
      const { scenic } = this;
      scenic.position.copy(this.shotEye);
      scenic.lookAt(this.shotAt);
      camera.position.lerp(scenic.position, ease(this.film));
      camera.quaternion.slerp(scenic.quaternion, ease(this.film));
    }
    if (t > 0) {
      hull.localToWorld(this.eye.set(...this.eyeAt));
      // Baja por delante del toldo en vez de atravesarlo.
      this.above.copy(this.eye);
      this.above.y += this.deckK > 0.5 ? 0 : 1.5; // ya bajo el toldo: directo
      camera.position.lerp(this.above, t).lerp(this.above.lerp(this.eye, t), t);

      const s = CAMERA_FP.boatSway;
      this.euler.set(CAMERA_FP.basePitch + this.bow + this.pitch + hull.rotation.x * s, pose.heading + this.facing + this.yaw, hull.rotation.z * s);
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
