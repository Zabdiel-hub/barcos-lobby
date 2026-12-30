// Tutorial en el recinto cuadrado (?tutorial): una tarjeta con el paso actual, el control que toca
// resaltado, y la estela morada y el círculo verde de las misiones. Los pasos están en steps.js.
import { createSteps } from './steps.js';

const QUIET = 7; // s con la ficha del pez a la vista antes de despedirse

/** chart: el mapa del recinto · boat: solo lectura · touch(): ¿se juega con los dedos? */
export function createTutorial({ panel, view, boat, chart, rig, fishing, sound, touch }) {
  const steps = createSteps();
  const { plane } = chart;
  const make = (tag, className, text = '') => panel.appendChild(Object.assign(document.createElement(tag), { className, textContent: text }));
  const count = make('p', 'count');
  const text = make('p', 'text');
  text.setAttribute('role', 'status');
  const again = make('button', 'again', 'Repetir');
  const leave = make('button', 'leave', 'Salir');
  again.type = leave.type = 'button';
  again.hidden = true;
  again.addEventListener('click', () => location.reload());
  leave.addEventListener('click', () => location.assign(location.pathname));
  // El tutorial empieza solo, y el navegador no deja sonar nada hasta el primer toque.
  for (const type of ['pointerup', 'keydown']) addEventListener(type, sound.unlock, true);

  const hints = {
    sail: '#touch .stick', map: '#map', mark: '#chart [data-icon="locate"]', follow: '#chart .close', rod: '#touch .fish',
  };
  let sailed = 0;
  let last = null;
  let caught = false;
  let quiet = 0;
  let shown = '';
  let lit = null;

  function show() {
    const line = steps.text(touch(), { mapOpen: chart.isOpen, firstPerson: rig.firstPerson });
    if (line === shown) return;
    shown = line;
    const done = steps.step === 'done';
    text.textContent = line;
    count.textContent = done ? 'Tutorial completado' : `Tutorial · paso ${steps.number} de ${steps.total}`;
    again.hidden = !done;
    leave.textContent = done ? 'Ir a la bahía' : 'Salir';
    panel.classList.toggle('done', done);
    lit?.classList.remove('hint');
    lit = document.querySelector(hints[steps.step] ?? 'none');
    lit?.classList.add('hint');
  }

  return {
    caught() { caught = steps.step === 'catch'; }, // uno sacado antes de tiempo no cuenta
    update(dt) {
      if (last) sailed += Math.hypot(boat.x - last[0], boat.z - last[1]);
      last = [boat.x, boat.z];
      if (caught && quiet < QUIET) quiet += dt;
      const moved = steps.update({
        at: plane.fromWorld(boat.x, boat.z),
        sailed,
        stopped: Math.hypot(boat.vx, boat.vz) < 0.6,
        mapOpen: chart.isOpen,
        marks: chart.marks,
        firstPerson: rig.firstPerson,
        phase: fishing.phase,
        caught: caught && quiet >= QUIET,
      });
      if (moved && ['follow', 'rod', 'done'].includes(steps.step)) sound.award();
      panel.hidden = caught && steps.step !== 'done'; // la ficha del pez ocupa ese sitio
      show();

      const { uSpot, uTrail, uTrailGlow } = view.shared;
      const [gx, gz] = plane.toWorld(steps.goal);
      uSpot.value.set(gx, gz, 1.2, steps.step === 'follow' ? 1 : 0);
      const { segment } = chart;
      const sailing = segment && steps.step === 'follow';
      uTrailGlow.value = sailing ? 1 : 0;
      if (sailing) uTrail.value.set(...plane.toWorld(segment.a), ...plane.toWorld(segment.b));
    },
  };
}
