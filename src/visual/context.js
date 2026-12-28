// Abre los gráficos (WebGL 2) comprobando que están vivos. En iPhone, Safari puede entregar
// un contexto ya perdido: Three.js fallaría al arrancar con «getShaderPrecisionFormat null».
import { isTouchDevice } from '../touch.js';

// Intentos: espera previa (ms) y opciones. Se varían porque el corte puede depender de ellas;
// ninguna cambia el aspecto, ya que la escena se pinta aparte y aquí solo llega la imagen final.
const LEAN = { alpha: true, antialias: false, depth: false, stencil: false };
const TRIES = [
  [0, () => ({ ...LEAN, powerPreference: isTouchDevice() ? 'default' : 'high-performance' })],
  [250, () => ({})],
  [700, () => ({ antialias: false })],
  [1500, () => ({ ...LEAN, alpha: false })],
  [2500, () => ({ antialias: false, powerPreference: 'low-power' })],
];
const HIGHP = { precision: 23, rangeMin: 127, rangeMax: 127 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** true si no ha habido otro corte de gráficos en el último minuto. */
function firstLoss() {
  try {
    const last = Number(sessionStorage.getItem('barcos.corte') ?? 0);
    sessionStorage.setItem('barcos.corte', Date.now());
    return Date.now() - last > 60000;
  } catch {
    return false;
  }
}

/** Pinta un color y lo lee: un contexto puede parecer vivo y cortarse al primer uso. */
function works(gl) {
  if (!gl || gl.isContextLost()) return false;
  const pixel = new Uint8Array(4);
  gl.clearColor(0, 1, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  gl.clearColor(0, 0, 0, 0);
  return !gl.isContextLost() && pixel[1] === 255;
}

function watch(canvas, gl) {
  window.gameLost = () => gl.isContextLost(); // index.html: el error lo explica este corte
  canvas.addEventListener('webglcontextlost', () => {
    window.gameNote?.(); // recuerda en qué paso fue, para el aviso tras recargar
    // iOS también cierra los gráficos de las pestañas en segundo plano: ahí basta con recargar.
    if (document.hidden) document.addEventListener('visibilitychange', () => location.reload(), { once: true });
    else if (firstLoss()) location.reload();
    else window.gameFailed?.('gráficos cortados en marcha');
  });
}

/** Devuelve { canvas, gl }. El lienzo puede ser otro: uno perdido no se puede reutilizar. */
export async function openContext(first) {
  let canvas = first;
  let created = false;
  for (const [wait, options] of TRIES) {
    if (wait) {
      await sleep(wait);
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
    const allowRestore = (e) => e.preventDefault(); // sin esto el navegador no intenta recuperarlo
    canvas.addEventListener('webglcontextlost', allowRestore);
    const gl = canvas.getContext('webgl2', options());
    if (!gl) continue;
    created = true;
    await sleep(0); // un corte inmediato se notifica después de crear el contexto
    if (!works(gl)) {
      await sleep(400);
      if (!works(gl)) continue;
    }
    canvas.removeEventListener('webglcontextlost', allowRestore);

    // Vivo pero sin datos de precisión: WebGL 2 garantiza highp, así que se responde eso.
    const ask = gl.getShaderPrecisionFormat.bind(gl);
    gl.getShaderPrecisionFormat = (shader, type) => ask(shader, type) ?? HIGHP;
    watch(canvas, gl);
    return { canvas, gl };
  }
  // Última pregunta: ¿funciona al menos lo más básico, lo que usaría cualquier otra web?
  const basic = works(document.createElement('canvas').getContext('webgl'));
  throw new Error(`${created ? 'gráficos cortados al abrir' : 'sin WebGL 2'}, básico ${basic ? 'sí' : 'no'}`);

}
