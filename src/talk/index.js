// Los personajes en 3D de los diálogos: se esculpen en segundo plano mientras se mira el inicio y se dibujan con los gráficos del juego.
import { createActor } from './actor.js';
import { unpack } from './pack.js';

/** Mallas empaquetadas esculpidas en otro hilo, de uno en uno: { id: promesa }. Si no hay hilos, se hace aquí. */
export function loadModels(ids) {
  const ready = Object.fromEntries(ids.map((id) => [id, Promise.withResolvers?.() ?? later()]));
  const here = async () => {
    const { sculpt } = await import('./models.js');
    for (const id of ids) if (!ready[id].done) ready[id].resolve(sculpt(id));
  };
  try {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    let left = ids.length;
    worker.onmessage = ({ data: { id, model } }) => {
      ready[id].done = true;
      ready[id].resolve(model);
      if (!--left) worker.terminate();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      here().catch((error) => ids.forEach((id) => ready[id].reject(error)));
    };
    for (const id of ids) worker.postMessage(id);
  } catch {
    here().catch((error) => ids.forEach((id) => ready[id].reject(error)));
  }
  return Object.fromEntries(ids.map((id) => [id, ready[id].promise]));
}
function later() {
  const out = {};
  out.promise = new Promise((resolve, reject) => Object.assign(out, { resolve, reject }));
  return out;
}

/** stage: src/visual/stage.js. onReady(id): ya se puede dibujar. */
export function createTalkers(stage, { onReady } = {}) {
  const actors = {};
  for (const [id, model] of Object.entries(loadModels(['pelican', 'martin']))) {
    model.then((data) => {
      actors[id] = stage.addActor((make) => createActor(id, make, unpack(data)));
      onReady?.(id);
    }).catch((error) => console.warn(`Sin el personaje ${id}; se puede hablar igual.`, error));
  }
  return {
    get: (id) => actors[id],
    /** Lo dibuja en su hueco, sobre la escena ya oscurecida. */
    draw(dt, id, element) { stage.renderActor(dt, actors[id], element, true); },
    /** Retrato en un lienzo. */
    portrait(id, canvas, shot) { stage.actorPortrait(canvas, actors[id], shot); },
  };
}
