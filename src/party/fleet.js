// Barcos de los demás jugadores: posición suavizada, malla compartida con la panga propia, nombre encima y estela.
import * as THREE from '../three.js';
import { createCaptain } from '../captain/index.js';
import { CANOPY } from '../visual/canopy.js';
import { createBuilder, rod, surface } from '../visual/geometry.js';
import { addOutline } from '../visual/living.js';
import { createMotion } from '../visual/motion.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';
import { createTrack } from './track.js';

export const COLORS = ['#e0b04a', '#d2543a', '#5fb8a5', '#b07cc6', '#7fb24d', '#e58fa3', '#5c8fd6', '#e8e0cc'];
function buildPennant(color) {
  const { add, build } = createBuilder();
  const y = CANOPY.height + 0.02;
  add(rod([0.2, y - 0.06, CANOPY.front + 0.12], [0.2, y + 0.36, CANOPY.front + 0.12], 0.007), { color: '#6b4a34', kind: KIND.wood, grain: 1 });
  add(surface(10, 4, (u, v) => [0.2 + 0.012 * Math.sin(u * 7) * u, y + 0.35 - 0.15 * v - 0.075 * u * (1 - 2 * v), CANOPY.front + 0.125 + 0.27 * u]), { color, kind: KIND.shirt, glow: 0.5 });
  return build();
}

export function createFleet(view, birdMesh, labels, wardrobe) {
  const pieces = createSolidMaterial(view.shared, { defines: { DRY: '' }, uniforms: { uAbsorption: view.absorption } });
  const ships = new Map();
  const point = new THREE.Vector3();
  const away = new THREE.Vector4(1e5, 1e5, 0, 1);
  const pennant = (color) => {
    const mesh = new THREE.Mesh(buildPennant(color), pieces);
    mesh.layers.enable(1);
    return mesh;
  };
  let mine = null;
  let wash = 0;

  return {
    ships,
    /** Banderín del propio barco, o null para quitarlo. */
    paint(color) {
      if (mine) {
        view.boat.remove(mine);
        mine.geometry.dispose();
      }
      mine = color ? pennant(color) : null;
      if (mine) view.boat.add(mine);
    },
    add(id, name, color, { captain, skin }) {
      this.remove(id);
      const copy = view.copyBoat();
      const bird = new THREE.Mesh(birdMesh.geometry, birdMesh.material);
      bird.position.copy(birdMesh.position);
      bird.quaternion.copy(birdMesh.quaternion);
      bird.scale.copy(birdMesh.scale);
      const line = addOutline(bird, 0.004);
      const flag = pennant(color);
      copy.group.add(bird, flag);
      copy.group.visible = false;
      view.scene.add(copy.group);
      const label = document.createElement('div');
      const dot = document.createElement('i');
      dot.style.background = color;
      const text = document.createElement('span');
      text.textContent = name;
      label.append(dot, text);
      label.hidden = true;
      labels.append(label);
      ships.set(id, { copy, label, line, flag, text, name, color, captain: createCaptain(view, copy.group, copy.rudder, captain), track: createTrack(), move: createMotion(), pose: null, talking: false });
      wardrobe.put(copy, skin);
    },
    rename(id, name, { captain, skin }) {
      const s = ships.get(id);
      if (!s) return;
      s.name = s.text.textContent = name;
      s.captain.wear(captain);
      wardrobe.put(s.copy, skin);
    },
    remove(id) {
      const s = ships.get(id);
      if (!s) return;
      view.scene.remove(s.copy.group);
      wardrobe.drop(s.copy);
      s.copy.dispose();
      s.captain.dispose();
      s.line?.material.dispose();
      s.flag.geometry.dispose();
      s.label.remove();
      ships.delete(id);
    },
    clear() {
      for (const id of [...ships.keys()]) this.remove(id);
      this.paint(null);
      view.shared.uLampB.value.w = view.shared.uLampC.value.w = 0;
      view.shared.uOthers.value.forEach((v) => v.copy(away));
    },
    /** now: s · me: el barco propio · show: ¿se dibujan los nombres? */
    update(dt, now, me, camera, show) {
      const time = view.shared.uTime.value;
      wash -= dt;
      const near = [];
      for (const s of ships.values()) {
        const pose = (s.pose = s.track.at(now));
        const { group } = s.copy;
        group.visible = Boolean(pose);
        if (!pose) continue;
        s.distance = Math.hypot(pose.x - me.x, pose.z - me.z);
        near.push(s);
        const input = { throttle: Math.min(1, Math.abs(pose.speed) / 2), brake: false };
        const m = s.tilt = s.move(pose, pose, input, time, dt);
        group.position.set(pose.x, m.heave, pose.z);
        group.rotation.set(m.pitch, pose.heading, m.roll);
        s.copy.rudder.rotation.y = -pose.rudder * 0.6;
        view.lampLight.hang(s.copy.lamp, m, null);
        s.captain.visible = s.distance < 60;
        s.captain.update(dt, pose);
        s.copy.setDetailed(s.distance < 14);
        s.copy.sync();
        if (wash <= 0 && s.distance < 11 && Math.abs(pose.speed) > 0.3) {
          view.churn(pose.x + Math.sin(pose.heading) * 0.8, pose.z + Math.cos(pose.heading) * 0.8, Math.min(1, Math.abs(pose.speed) / 3.6));
        }
        point.set(pose.x, 1.75, pose.z).project(camera);
        const seen = show && point.z < 1 && s.distance < 90 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05;
        if (s.label.hidden === seen) s.label.hidden = !seen;
        if (seen) {
          s.label.style.transform = `translate(${(((point.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - point.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
          s.label.style.opacity = Math.min(1, (95 - s.distance) / 30).toFixed(2);
          s.label.classList.toggle('talking', s.talking);
        }
      }
      if (wash <= 0) wash = 0.045;
      // El agua se abre dentro de los cascos más cercanos.
      near.sort((a, b) => a.distance - b.distance);
      view.shared.uOthers.value.forEach((v, i) => {
        const p = near[i]?.pose;
        if (p) v.set(p.x, p.z, Math.sin(p.heading), Math.cos(p.heading)); else v.copy(away);
      });
      [view.shared.uLampB, view.shared.uLampC].forEach((lamp, i) => {
        const s = near[i];
        if (s) (i ? view.shared.uTintC : view.shared.uTintB).value.set(...s.copy.light);
        if (s && s.distance < 40) view.lampLight.hang(s.copy.lamp, s.tilt, lamp, 3 + i * 5); else lamp.value.w = 0;
      });
    },
  };
}
