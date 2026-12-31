// Retratos de los artículos: los mismos modelos del juego, fotografiados una vez en el estudio.
import * as THREE from '../three.js';
import { createRod } from '../fishing/view/rod.js';
import { ROD_LIST } from '../rods/list.js';
import { LOOKS } from '../rods/looks.js';
import { createRodModel } from '../rods/model.js';
import { paintRod } from '../rods/gear.js';
import { buildLamp } from '../visual/lamp.js';

/** Cada tipo de caña, de cerca: y y z del centro, ancho a la vista. */
const CLOSE = { spinning: [0.05, -0.035, 0.42], surf: [0.07, -0.05, 0.56], casting: [0.03, 0.012, 0.38], trolling: [0.03, 0.045, 0.66] };
const FOV = 14;

/** Tumbada, con la manivela de cara y la punta algo levantada. */
function lay(rod, model) {
  const flip = model === 'casting' || model === 'trolling' ? 1 : -1;
  const [y, z] = CLOSE[model];
  const [c, s] = [Math.cos(0.2), Math.sin(0.2)];
  const along = new THREE.Vector3(c * flip, s, 0);
  const up = new THREE.Vector3(-s * flip, c, 0);
  rod.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, flip), along, up));
  rod.position.copy(along).multiplyScalar(-y).addScaledVector(up, -z);
}
function close(model) {
  const away = CLOSE[model][2] / 2 / (16 / 9) / Math.tan((FOV * Math.PI) / 360);
  return { from: [0, away * 0.22, away * 0.976], at: [0, 0, 0], fov: FOV, radius: 0.4 };
}

const SHOTS = {
  rod: { // la clásica

    make(material) {
      const rod = createRod(material({ DRY: '', SHADED: '' }), null, null);
      lay(rod.pivot, 'spinning');
      const still = { yaw: 0, pitch: 0 };
      rod.update(0.016, new THREE.Vector3(0, -1, 0), 0, still, 0.9, 0);
      return rod.pivot;
    },
    ...close('spinning'),
  },
  boat: { make: (material, view, look) => view.boatModel(material, look), from: [-3.95, 1.4, -1.5], at: [0, 0.4, -0.02], fov: 16.5 },
  lamp: { make: (material) => new THREE.Mesh(buildLamp(), material({ DRY: '', SHADED: '' })), from: [0.35, 0.02, 1.1], at: [0, -0.085, 0], fov: 14 },
};

/** Retrato de una caña de la tienda. Devuelve cómo soltar lo que ha usado: mejor al final, para no compilar otra vez lo mismo. */
export function drawRod(view, id, canvas) {
  const { model } = ROD_LIST.find((r) => r.id === id);
  let used = null;
  const group = new THREE.Group();
  view.stage.portrait(canvas, (material) => {
    used = paintRod(LOOKS[id], 1, material, { STUDIO: '' });
    const rod = createRodModel(model, LOOKS[id], used.material).group;
    lay(rod, model);
    return group.add(rod);
  }, { ...close(model), lamps: false });
  group.traverse((o) => o.geometry?.dispose());
  used.finish.dispose();
  return () => used.material.dispose();
}
/** look: aspecto del barco, solo para su retrato. */
export function drawPortrait(view, slot, canvas, look = null) {
  const { make, ...shot } = SHOTS[slot];
  view.stage.portrait(canvas, (material) => make(material, view, look), shot);
}
