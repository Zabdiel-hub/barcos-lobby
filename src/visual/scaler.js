// Resolución adaptativa: baja si el equipo no llega a 60 FPS y vuelve a subir en cuanto puede.
// Si bajar no da fluidez (el límite no son los píxeles), la devuelve: no se pierde nitidez a cambio de nada.
const SLOW = 1 / 54;   // s por fotograma a partir de los que se baja
const SMOOTH = 1 / 55; // s por fotograma con los que se prueba a subir (hay pantallas que van a 56 Hz)
const WINDOW = 0.6;    // s de medición antes de decidir
const STEP = 1.1;      // cuánto sube cada intento
const WORTH = 0.92;    // el fotograma tiene que durar menos de esta parte para que bajar compense
const TRIAL = 3;       // s en los que se ve si el intento aguanta
export const MIN_SCALE = 0.55;

/** apply(escala): se llama solo cuando cambia. */
export function createScaler(apply) {
  let scale = 1;
  let time = 0;
  let frames = 0;
  let slow = 0;     // ventanas lentas seguidas
  let calm = 0;     // s seguidos con fluidez
  let patience = 4; // s de fluidez antes de probar a subir; crece con cada intento fallido
  let before = 0;   // escala anterior a un intento en curso
  let lowered = null; // bajada por juzgar: { scale, average } de antes
  let rest = 0;     // s sin volver a bajar, tras una bajada que no sirvió
  let pause = 60;   // lo que durará ese descanso la próxima vez
  let grace = 2;    // s ignorados tras un cambio: compilar shaders da tirones

  function change(next) {
    scale = next;
    grace = 0.3;
    slow = calm = 0;
    apply(scale);
  }
  return {
    get scale() { return scale; },
    reset(to) {
      scale = Math.min(1, Math.max(MIN_SCALE, Number(to) || 1));
      time = frames = slow = calm = before = 0;
      patience = 4;
      lowered = null;
      rest = 0;
      pause = 60;
      grace = 2;
    },
    sample(elapsed) {
      if (elapsed > 0.2) return;
      if (grace > 0) {
        grace -= elapsed;
        return;
      }
      time += elapsed;
      frames++;
      if (time < WINDOW) return;
      const average = time / frames;
      // Dos ventanas lentas seguidas: un tirón suelto (carga, otra app) no cuenta.
      slow = average > SLOW ? slow + 1 : 0;
      calm = average < SMOOTH ? calm + time : 0;
      rest = Math.max(0, rest - time);
      time = frames = 0;
      if (lowered && (slow >= 2 || calm > 0)) {
        const { scale: old, average: was } = lowered;
        lowered = null;
        if (slow && average > was * WORTH) {
          rest = pause;
          pause = Math.min(960, pause * 4);
          change(old);
          return;
        }
      }
      if (slow >= 2 && scale > MIN_SCALE && !(rest > 0 && !before)) {
        if (before) { // el intento no aguantó: se vuelve atrás y se tarda más en repetirlo
          patience = Math.min(240, patience * 3);
          change(before);
          before = 0;
          return;
        }
        lowered = { scale, average };
        // El coste va con el área: la raíz lleva casi directo al tamaño correcto.
        change(Math.max(MIN_SCALE, scale * Math.min(0.93, Math.max(0.7, Math.sqrt(1 / 60 / average)))));
      } else if (before && calm > TRIAL) {
        before = 0;
        patience = Math.max(4, patience / 2);
        calm = 0;
      } else if (!before && scale < 1 && calm > patience) {
        before = scale;
        change(Math.min(1, scale * STEP));
      }
    },
  };
}
