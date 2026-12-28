// Interfaz de la pesca: ayuda según el momento, avisos breves y tensión del sedal.
const DRIVE = 'W/S acelerar · A/D timón · Espacio freno · arrastra con el ratón para mirar · F pescar · R reiniciar · M música · 1/2/3 calidad';
const HELP = {
  ready: 'Mantén clic para cargar · suelta para lanzar · mueve el ratón para apuntar · F manejar',
  charge: 'Suelta para lanzar',
  wait: 'Espera la picada · mantén clic para recoger · F manejar',
  bite: '¡Ha picado!',
  landed: '',
  hold: 'Clic para devolverlo al mar',
  broken: 'F manejar',
  hooked: 'Mantén clic para recoger · suelta para ceder · F manejar',
};
const TOUCH_DRIVE = 'Palanca para navegar · arrastra para mirar';
const TOUCH_HELP = {
  ready: 'Mantén el dedo para cargar, desliza para apuntar y suelta',
  charge: 'Suelta para lanzar',
  wait: 'Espera la picada · mantén el dedo para recoger',
  bite: '¡Ha picado!',
  landed: '',
  hold: 'Toca para devolverlo al mar',
  broken: '',
  hooked: 'Mantén el dedo para recoger · suelta para ceder',
};
const NOTICE_TIME = 1.8;

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const GREEN = [122, 163, 98];
const AMBER = [222, 168, 72];
const RED = [208, 70, 52];
const tint = (t) => `rgb(${t < 0.55 ? mix(GREEN, AMBER, t / 0.55) : mix(AMBER, RED, Math.min(1, (t - 0.55) / 0.35))})`;

export function createHud({ help, tension, notice }) {
  const bar = document.createElement('i');
  tension.append(bar);
  let noticeTime = 0;
  let touch = false;
  let current = 'off';
  function setPhase(phase) {
    current = phase;
    if (phase === 'off') help.textContent = touch ? TOUCH_DRIVE : DRIVE;
    else help.textContent = (touch ? TOUCH_HELP : HELP)[phase] ?? help.textContent;
  }
  setPhase('off');

  return {
    setPhase,
    useTouch() {
      touch = true;
      setPhase(current);
    },
    /** big: ficha de la captura, arriba para no tapar pez ni manos. */
    say(text, time = NOTICE_TIME, big = false) {
      notice.classList.toggle('catch', big);
      notice.textContent = text;
      notice.classList.add('on');
      noticeTime = time;
    },
    clear() { noticeTime = Math.min(noticeTime, 0.01); },
    update(dt, active, value) {
      tension.classList.toggle('on', active);
      tension.classList.toggle('danger', active && value > 0.85);
      if (active) {
        bar.style.transform = `scaleX(${value.toFixed(3)})`;
        bar.style.background = tint(value);
      }
      if (noticeTime > 0 && (noticeTime -= dt) <= 0) notice.classList.remove('on');
    },
  };
}
