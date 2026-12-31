// Una caña de la tienda lista para la mano: sus piezas, su pintura y su material.
import * as THREE from '../three.js';
import { buildBlank } from '../fishing/view/rod.js';
import { createSolidMaterial } from '../visual/solidMaterial.js';
import { createFinish } from './finish.js';
import { ROD_LIST } from './list.js';
import { LOOKS } from './looks.js';
import { heldParts } from './model.js';

/** Material de una caña pintada. make(defines, uniforms) -> material: el del juego o el del estudio de retratos. */
export function paintRod(look, sharp, make, extra = {}) {
  const finish = createFinish(look, sharp);
  const material = make({ DRY: '', SHADED: '', TACKLE: '', ...extra }, { uFinish: { value: finish }, uShine: { value: look.shine ?? 0 } });
  material.side = THREE.DoubleSide;
  return { material, finish };
}

/** sharp y detail: detalle de la pintura y de las piezas; menos para las cañas de otros, que se ven de lejos. */
export function createGear(id, { shared, absorption, sharp = 1, detail }) {
  const { model } = ROD_LIST.find((r) => r.id === id);
  const look = LOOKS[id];
  const parts = heldParts(model, look, detail);
  const { material, finish } = paintRod(look, sharp, (defines, uniforms) => createSolidMaterial(shared, { defines, uniforms: { uAbsorption: absorption, ...uniforms } }));
  parts.blank = buildBlank(true, parts.glow);
  return {
    ...parts, material,
    dispose() {
      for (const g of [...parts.still, parts.rotor, parts.crank, parts.guide, parts.wrap, parts.blank]) g.dispose();
      finish.dispose();
      material.dispose();
    },
  };
}
