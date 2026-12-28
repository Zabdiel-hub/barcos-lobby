// Modo sencillo: gráficos básicos para equipos donde los efectos no arrancan.
// index.html lo activa solo si algo falla; ?modo=completo vuelve a intentarlo.
const KEY = 'barcos.modo';

function read() {
  const asked = new URLSearchParams(location.search).get('modo');
  try {
    if (asked === 'completo') localStorage.removeItem(KEY);
    return asked ?? localStorage.getItem(KEY);
  } catch {
    return asked;
  }
}

export const SIMPLE = read() === 'simple';
