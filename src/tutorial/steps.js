// Pasos del tutorial. Solo decide en cuál se está y qué se lee; no dibuja nada.
export const GOALS = [[15, 14], [5, 14], [5, 6], [15, 6]]; // puntos del recinto, en metros
export const NEAR = 1;   // m: error que se admite al marcar el punto y al llegar
const SAIL = 4;          // m que hay que navegar en el primer paso

const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
export const say = ([x, y]) => `(${x}, ${y})`;

/** El punto de práctica más lejano al barco: así siempre hay ruta que trazar. */
export const pickGoal = (at) => GOALS.reduce((best, g) => (far(g, at) > far(best, at) ? g : best));

const ORDER = ['sail', 'map', 'mark', 'point', 'follow', 'rod', 'cast', 'catch'];

/**
 * update(estado) avanza. estado: { at: [x, y] del barco, sailed, stopped, mapOpen, marks, firstPerson, phase, caught }
 * phase: la de src/fishing/FishingSystem.js.
 */
export function createSteps() {
  let step = 'sail';
  let goal = GOALS[0];
  let wrong = false; // el último punto B no era el pedido
  const rules = {
    sail: (s) => s.sailed >= SAIL && 'map',
    map: (s) => s.mapOpen && 'mark',
    mark(s) {
      if (!s.mapOpen) return 'map';
      return s.marks.length === 1 && far(s.marks[0], s.at) < 0.3 && 'point';
    },
    point(s) {
      if (s.marks.length === 2) {
        wrong = far(s.marks[1], goal) > NEAR;
        return wrong ? 'mark' : 'follow';
      }
      return (!s.mapOpen || !s.marks.length) && 'map';
    },
    follow: (s) => !s.mapOpen && far(s.at, goal) < NEAR && s.stopped && 'rod',
    rod: (s) => s.firstPerson && 'cast',
    cast(s) {
      if (!s.firstPerson) return 'rod';
      return ['wait', 'bite', 'hooked'].includes(s.phase) && 'catch';
    },
    catch(s) {
      if (s.caught) return 'done';
      if (!s.firstPerson) return 'rod';
      return ['ready', 'charge'].includes(s.phase) && 'cast'; // se rompió el sedal o lo recogió vacío
    },
    done: () => false,
  };
  return {
    get step() { return step; },
    get goal() { return goal; },
    get number() { return ORDER.indexOf(step) + 1; },
    total: ORDER.length,
    update(state) {
      const next = rules[step](state);
      if (!next) return false;
      if (step === 'map') goal = pickGoal(state.at);
      if (step === 'point' && next === 'follow') wrong = false;
      step = next;
      return true;
    },
    /** touch: se juega con los dedos · mapOpen: el mapa está abierto · firstPerson: con la caña en la mano. */
    text(touch, { mapOpen = false, firstPerson = false } = {}) {
      if (firstPerson && ['sail', 'map', 'follow'].includes(step)) return touch ? 'Toca Timón para volver a manejar.' : 'Pulsa F para volver al timón.';
      return {
        sail: touch ? 'Mueve el bote con la palanca.' : 'Mueve el bote: W acelera, A y D giran.',
        map: touch ? 'Abre el mapa con este icono.' : 'Abre el mapa con la tecla G o con su icono.',
        mark: `${wrong ? 'Ese no era el punto. Prueba otra vez: toca' : 'Toca'} el círculo con cuatro marcas. Pone el punto A en tu bote.`,
        point: `Ahora toca el punto ${say(goal)}: ${goal[0]} en el eje X, abajo, y ${goal[1]} en el eje Y, a la izquierda.`,
        follow: mapOpen
          ? '¡Muy bien! Esa es tu ruta. Cierra el mapa para seguirla.'
          : `Sigue la línea morada y detente dentro del círculo verde ${touch ? 'con Freno' : 'con Espacio'}.`,
        rod: touch ? 'Toca Pescar para sacar la caña.' : 'Pulsa F para sacar la caña.',
        cast: touch ? 'Mantén el dedo en el agua para cargar y suelta para lanzar.' : 'Mantén el clic para cargar y suelta para lanzar.',
        catch: `Espera a que pique. Luego mantén ${touch ? 'el dedo' : 'el clic'} para recoger, y suelta si la barra se pone roja.`,
        done: '¡Listo! Ya sabes navegar, trazar una ruta y pescar. En la bahía, Don Pelícano te dará misiones.',
      }[step];
    },
  };
}
