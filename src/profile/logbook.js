// Panel de logros: una ficha por especie, en color cuando ya se ha pescado.
import { colones, kilos as formatKilos } from '../format.js';
import { typicalPrice } from '../economy/prices.js';
import { SPECIES } from '../fishing/species.js';
import { curve } from '../fishing/view/curve.js';
import { setIcon } from '../icons.js';
import { LOOKS } from '../fishing/view/fishLooks.js';

export const W = 220;
export const H = 104;

/** Silueta de costado a partir de las mismas medidas que la malla del pez. */
export function drawFish(canvas, look, known) {
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const top = curve(look.top);
  const bottom = curve(look.bottom);
  const end = look.top[look.top.length - 1][0];
  const { span, sweep, notch } = look.tail;
  const reach = Math.max(sweep, notch);
  const tallest = Math.max(span, ...look.fins.map((f) => Math.max(...f.shape.map((p) => p[1])) + 0.1), ...(look.comb ? look.comb.heights.map((h) => h + 0.1) : []));
  const k = Math.min((W - 16) / (end + reach), (H - 12) / (2 * tallest));
  const x = (s) => (W - (end + reach) * k) / 2 + s * k;
  const y = (v) => H / 2 - v * k;
  c.clearRect(0, 0, W, H);
  const shape = (points, fill) => {
    c.beginPath();
    points.forEach(([s, v], i) => (i ? c.lineTo(x(s), y(v)) : c.moveTo(x(s), y(v))));
    c.closePath();
    c.fillStyle = known ? fill : '#3c4d57';
    c.fill();
  };
  const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  for (const fin of look.fins) {
    const up = fin.on === 'top' ? 1 : -1;
    const base = up > 0 ? top : bottom;
    const height = curve(fin.shape);
    const at = (u) => fin.from + (fin.to - fin.from) * u;
    shape([
      ...range(24, (u) => [at(u) + height(u) * fin.lean, up * (base(at(u)) * 0.9 + height(u))]),
      ...range(6, (u) => [at(1 - u), up * base(at(1 - u)) * 0.8]),
    ], (up > 0 ? look.fin.dorsal : look.fin.anal)[1]);
  }
  look.comb?.heights.forEach((h, i) => {
    const s = look.comb.from + ((look.comb.to - look.comb.from) * i) / (look.comb.heights.length - 1);
    const tip = [s + h * 0.93, top(s) + h];
    shape([[s - 0.008, top(s) * 0.9], [s + h * 0.2, top(s) + h * 0.62], tip, [s + h * 0.3, top(s) + h * 0.55], [s + 0.012, top(s) * 0.9]], look.fin.dorsal[1]);
  });
  shape([
    ...range(14, (u) => { const v = 1 - 2 * u; return [end - 0.02 + sweep * Math.abs(v) ** 1.25, v * span]; }),
    ...range(14, (u) => { const v = 2 * u - 1; return [end - 0.02 + Math.max(sweep * Math.abs(v) ** 1.25 + 0.004, notch + (sweep - notch) * Math.abs(v) ** 1.5 + 0.02 * (1 - Math.abs(v))), v * span]; }),
  ], look.fin.tail[0]);

  const middle = Math.max(...look.top.map((p) => p[1]));
  const skin = c.createLinearGradient(0, y(middle), 0, y(-Math.max(...look.bottom.map((p) => p[1]))));
  for (const [t, color] of look.colors) skin.addColorStop(t, color);
  shape([...range(48, (u) => [end * u, top(end * u)]), ...range(48, (u) => [end * (1 - u), -bottom(end * (1 - u))])], skin);
  if (!known) return;
  const [s, v, r] = look.eye;
  for (const [size, color] of [[r * 1.15, '#d9cfae'], [r * 0.7, '#0c0f12']]) {
    c.beginPath();
    c.arc(x(s), y(v), Math.max(1.2, size * k), 0, 7);
    c.fillStyle = color;
    c.fill();
  }
}

/** panel: contenedor vacío · openers: botones que lo abren. */
export function createLogbook({ panel, openers, profile }) {
  let from = null;
  const make = (tag, className, text = '') => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const card = make('div', 'card');
  const title = make('h2', '', 'Logros');
  title.id = 'logbook-title';
  const summary = make('p', 'summary');
  const shut = make('button', 'close', 'Cerrar');
  shut.type = 'button';
  const list = make('ul', 'species');
  const head = make('div', 'head');
  head.append(title, shut, summary);
  card.append(head, list);
  panel.append(card);

  const entries = SPECIES.map((species) => {
    const item = make('li', '');
    const canvas = make('canvas', '');
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute('aria-hidden', 'true');
    const name = make('strong', '', species.name);
    const detail = make('span', '');
    item.append(canvas, name, detail);
    list.append(item);
    let drawn = null;
    return () => {
      const mine = profile.get(species.id);
      item.classList.toggle('known', Boolean(mine));
      const kilos = mine && formatKilos(mine.weight);
      detail.textContent = mine ? `${kilos} kg · ${Math.round(mine.length * 100)} cm · ${mine.count} ${mine.count === 1 ? 'pescado' : 'pescados'} · vale unos ${colones(typicalPrice(species))}` : 'Sin pescar';
      if (drawn === Boolean(mine)) return;
      drawn = Boolean(mine);
      drawFish(canvas, LOOKS[species.id], drawn);
    };
  });

  function refresh() {
    const label = `Logros ${profile.caught}/${profile.total}`;
    for (const button of openers) {
      const count = button.querySelector('[data-count]');
      if (!count) {
        button.textContent = label;
        continue;
      }
      setIcon(button, 'awards', label);
      count.textContent = profile.caught || ''; // el número, sobre el icono
    }
  }
  function open(button) {
    from = button;
    for (const update of entries) update();
    summary.textContent = profile.caught === profile.total
      ? `Leyenda de Golfito: tienes las ${profile.total} especies.`
      : `${profile.caught} de ${profile.total} especies · ${profile.fish} ${profile.fish === 1 ? 'captura' : 'capturas'} en total. Se guarda en este navegador.`;
    panel.hidden = false;
    list.scrollTop = 0;
    shut.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    if (from?.closest('#menu')) from.focus({ preventScroll: true });
    else document.activeElement?.blur(); // que Espacio siga siendo el freno
  }
  for (const button of openers) button.addEventListener('click', () => open(button));
  shut.addEventListener('click', close);
  panel.addEventListener('click', (e) => { if (e.target === panel) close(); });
  addEventListener('keydown', (e) => {
    if (panel.hidden) return;
    if (e.code === 'Escape') close();
    // Con el panel abierto las teclas del juego no hacen nada.
    if (e.code !== 'Tab' && !(document.activeElement === shut && (e.code === 'Enter' || e.code === 'Space'))) e.stopImmediatePropagation();
  }, true);
  refresh();
  return {
    refresh,
    get open() { return !panel.hidden; },
  };
}
