// Pantalla principal: aparece ya durante la carga (index.html) y aquí se activa «Jugar».
// Mientras está abierta se dibuja el fondo con la ballena (src/visual/backdrop.js) y el juego espera.
const FADE = 700; // ms, igual que en style.css

/** onChoose(): se pulsó «Jugar»; quien lo recibe pregunta el personaje y llama a start(). */
export function createMenu({ panel, play, onChoose, onPlay }) {
  let open = true;
  let ready = false;

  function start() {
    if (!ready || !open) return;
    open = false;
    play.blur();
    panel.inert = true;
    document.body.classList.remove('menu');
    setTimeout(() => { panel.hidden = true; }, FADE);
    onPlay();
  }
  play.addEventListener('click', () => { if (ready && open) onChoose(); });
  document.getElementById('menu-tutorial').addEventListener('click', () => location.assign('?tutorial'));

  return {
    start,
    get open() { return open; },
    /** La escena ya se ve: descubre el fondo y permite jugar. */
    ready() {
      ready = true;
      window.gameLoaded?.();
      document.body.classList.add('ready');
      play.disabled = false;
      play.focus({ preventScroll: true }); // Intro empieza la partida
    },
  };
}
