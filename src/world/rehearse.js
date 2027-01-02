// Ensayo: dibuja un material nuevo, sin que se vea, en los primeros fotogramas de la carga. Algunas gráficas no
// terminan de preparar un shader hasta que se usa, y daría un tirón al llegar al sitio.
const FRAMES = 6;

/** mesh: malla de usar y tirar con el material y los mismos atributos que la de verdad. */
export function rehearse(mesh) {
  let left = FRAMES;
  mesh.scale.setScalar(1e-5);
  mesh.position.y = -50;
  mesh.frustumCulled = false;
  mesh.onAfterRender = () => { if (--left === 0) mesh.visible = false; };
  return mesh;
}
