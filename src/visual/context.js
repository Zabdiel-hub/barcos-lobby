// Abre los gráficos (WebGL 2) comprobando que están vivos. En iPhone, Safari puede entregar
// un contexto ya perdido: Three.js fallaría al arrancar con «getShaderPrecisionFormat null».
import { isTouchDevice } from '../touch.js';

const WAITS = [0, 250, 700, 1500, 2500]; // ms antes de cada intento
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
  for (const wait of WAITS) {
    if (wait) {
      await sleep(wait);
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
    const gl = canvas.getContext('webgl2', {
      alpha: true, antialias: false, depth: false, stencil: false,
      powerPreference: isTouchDevice() ? 'default' : 'high-performance',
    });
    if (!gl) continue;
    created = true;
    await sleep(0); // un corte inmediato se notifica después de crear el contexto
    if (gl.isContextLost()) continue;

    // Vivo pero sin datos de precisión: WebGL 2 garantiza highp, así que se responde eso.
    const ask = gl.getShaderPrecisionFormat.bind(gl);
    gl.getShaderPrecisionFormat = (shader, type) => ask(shader, type) ?? HIGHP;
    watch(canvas, gl);
    return { canvas, gl };
  }
  throw new Error(created ? 'gráficos cortados al abrir' : 'sin WebGL 2');
}
