// Hilo de fondo: esculpe un personaje sin parar el juego.
import { sculpt } from './models.js';
import { buffersOf } from './pack.js';

onmessage = ({ data: id }) => {
  const model = sculpt(id);
  postMessage({ id, model }, buffersOf(model));
};
