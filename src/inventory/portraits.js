// Retratos de los artículos: los mismos modelos del juego, fotografiados una vez en el estudio.
import * as THREE from '../three.js';
import { createRod } from '../fishing/view/rod.js';
import { buildLamp } from '../visual/lamp.js';

const SHOTS = {
  rod: {
    make(material) {
      const rod = createRod(material({ DRY: '', SHADED: '' }), null, null);
      const [c, s] = [Math.cos(0.2), Math.sin(0.2)];
      rod.pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(c, s, 0), new THREE.Vector3(-s, c, 0)));
      const still = { yaw: 0, pitch: 0 };
      rod.update(0.016, new THREE.Vector3(0, -1, 0), 0, still, 0.9, 0);
      return rod.pivot;
    },
    from: [0.12, 0.2, 2.2], at: [0.1, 0.0, 0], fov: 12,
  },
  boat: { make: (material, view, look) => view.boatModel(material, look), from: [-3.95, 1.4, -1.5], at: [0, 0.4, -0.02], fov: 16.5 },
  lamp: { make: (material) => new THREE.Mesh(buildLamp(), material({ DRY: '', SHADED: '' })), from: [0.35, 0.02, 1.1], at: [0, -0.085, 0], fov: 14 },
};

/** look: aspecto del barco, solo para su retrato. */
export function drawPortrait(view, slot, canvas, look = null) {
  const { make, ...shot } = SHOTS[slot];
  view.stage.portrait(canvas, (material) => make(material, view, look), shot);
}
