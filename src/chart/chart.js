// Mapa de la bahía en 2D: a escala, con zoom, zonas, neblina en lo no descubierto, ejes de coordenadas y segmentos.
// Mientras está abierto la partida se detiene (src/main.js). Todo se dibuja en unidades del juego
// y se rotula en kilómetros reales con el plano cartesiano de plane.js.
import { number } from '../format.js';
import { setIcon } from '../icons.js';
import { createDiscovery } from './discovery.js';
import { createPlane, division } from './plane.js';
import { STEP, clearFog, survey } from './survey.js';

const FONT = "Georgia, 'Times New Roman', serif";
const MAX_ZOOM = 140;     // px por unidad: unos 6 px por metro real, para leer centésimas de km
const AXIS = { left: 46, bottom: 26, gap: 58 }; // px: ancho de cada eje y separación mínima entre números
const TAP = 7;            // px que puede moverse el dedo y seguir siendo un toque
const GOLD = '#e0bd78';
const CREAM = '#f1e6cb';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 640 m · 1.24 km */
export const formatMetres = (m) => (m < 1000
  ? `${number(m, 0)} m`
  : `${number(m / 1000, 2, 2)} km`);

/** world: de buildGolfitoWorld · map: golfito_map.json · boat: { x, z, heading } · canOpen: ¿se puede abrir ahora? · trail: ¿el segmento deja estela de color? · unit: la del plano, km salvo en el recinto del tutorial */
export function createChart({ panel, opener, world, map, boat, storage, target, canOpen, others = () => [], trail = () => false, unit = 'km', name = 'Bahía de Golfito' }) {
  const { relief } = world;
  const { bounds, toWorld } = relief;
  const S = relief.scale;
  const plane = createPlane(relief);
  const limits = map.limits.map((l) => [toWorld(l.from), toWorld(l.to)]);
  const discovery = createDiscovery(relief, limits, storage);
  const houses = world.props.flatMap((p) => (p.spots ?? []).map((h) => ({ x: h.x, z: h.z, face: h.face, seed: h.seed, expansion: p.expansion })));
  const piers = world.props.filter((p) => p.path && p.type.startsWith('pier'));

  const make = (tag, className, parent = panel) => {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  };
  const canvas = make('canvas', 'sheet');
  const c = canvas.getContext('2d');
  const corner = make('i', 'corner'); // esquina inferior izquierda libre de muescas
  const head = make('div', 'head');
  const title = make('h2', '', head);
  title.id = 'chart-title';
  title.textContent = name;
  const share = make('p', 'share', head);
  const readout = make('p', 'readout');
  readout.setAttribute('role', 'status');
  const shut = setIcon(make('button', 'icon close'), 'close', 'Cerrar el mapa');
  const tools = make('div', 'tools');
  const zoomIn = setIcon(make('button', 'icon', tools), 'plus', 'Acercar');
  const zoomOut = setIcon(make('button', 'icon', tools), 'minus', 'Alejar');
  const locate = setIcon(make('button', 'icon', tools), 'locate', 'Marcar un punto en mi barco');
  const ruler = setIcon(make('button', 'icon', tools), 'ruler', 'Trazar un segmento');
  ruler.setAttribute('aria-pressed', 'false');

  let sheet = null;       // el plano ya levantado
  const work = survey(relief);
  let fog = null;
  let fogShare = -1;
  let dirty = true;
  let width = 1;
  let height = 1;
  let ratio = 1;
  let left = AXIS.left;     // px que ocupan los ejes; el mapa se encuadra en el resto
  let bottom = AXIS.bottom;
  let midX = 0;
  let midY = 0;
  const view = { x: 0, z: 0, k: 1 };
  let measuring = false;
  let marks = [];         // puntos marcados, en coordenadas del plano (km)

  /** Avanza el plano como mucho `ms`. Se llama en el menú y, si hace falta, al abrir. */
  function prepare(ms) {
    if (sheet) return;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      const { done, value } = work.next();
      if (!done) continue;
      sheet = value;
      dirty = true;
      return;
    }
  }

  const minZoom = () => Math.min((width - left) / bounds.width, (height - bottom) / bounds.depth) * 0.96;
  const toScreen = (x, z) => [midX + (x - view.x) * view.k, midY + (z - view.z) * view.k];
  const toMap = (px, py) => [view.x + (px - midX) / view.k, view.z + (py - midY) / view.k];
  function settle() {
    view.k = clamp(view.k, minZoom(), MAX_ZOOM);
    const hold = (v, start, size, screen) => {
      const half = screen / 2 / view.k;
      return size <= half * 2 ? start + size / 2 : clamp(v, start + half * 0.8, start + size - half * 0.8);
    };
    view.x = hold(view.x, bounds.x, bounds.width, width - left);
    view.z = hold(view.z, bounds.z, bounds.depth, height - bottom);
    dirty = true;
  }
  /** Cambia el zoom sin mover el punto (px, py) de la pantalla. */
  function zoomAt(factor, px = midX, py = midY) {
    const [x, z] = toMap(px, py);
    view.k = clamp(view.k * factor, minZoom(), MAX_ZOOM);
    view.x = x - (px - midX) / view.k;
    view.z = z - (py - midY) / view.k;
    settle();
  }
  function resize() {
    if (panel.hidden) return;
    ratio = Math.min(2, devicePixelRatio || 1);
    width = panel.clientWidth;
    height = panel.clientHeight;
    left = AXIS.left + corner.offsetLeft;
    bottom = AXIS.bottom + height - corner.offsetTop;
    midX = (left + width) / 2;
    midY = (height - bottom) / 2;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    settle();
  }

  // ---------- Dibujo ----------
  const known = (o) => discovery.isSeen(o.x, o.z);
  const nice = (goal) => { // 1, 2 o 5 por una potencia de diez
    const p = 10 ** Math.floor(Math.log10(goal));
    return [5, 2, 1].find((n) => n * p <= goal) * p;
  };

  function drawLand() {
    const px = 1 / view.k; // un píxel de pantalla, en unidades
    const picture = (image) => c.drawImage(image, bounds.x - STEP / 2, bounds.z - STEP / 2, sheet.width, sheet.depth);
    c.imageSmoothingQuality = 'high';
    picture(sheet.sea);
    c.lineJoin = 'round';
    c.save();
    c.clip(sheet.coast);
    picture(sheet.land);
    const all = view.k > 5; // de lejos, solo una curva cada 100 m
    for (const { level, path } of sheet.hills) {
      if (level % 100 && !all) continue;
      c.lineWidth = (level % 100 ? 0.7 : 1.3) * px;
      c.strokeStyle = 'rgb(214 226 190 / .3)';
      c.stroke(path);
    }
    c.restore();
    c.lineWidth = Math.max(1.4 * px, 0.06);
    c.strokeStyle = 'rgb(20 42 48 / .85)';
    c.stroke(sheet.coast);

    // Ruta 14
    c.lineCap = 'round';
    for (const [w, color] of [[4.2, 'rgb(38 52 66 / .8)'], [2.4, '#c5cbe2']]) {
      c.beginPath();
      relief.roadLine.forEach((q, i) => (i ? c.lineTo(q.x, q.z) : c.moveTo(q.x, q.z)));
      c.lineWidth = Math.max(w * px, w * 0.12);
      c.strokeStyle = color;
      c.stroke();
    }
    c.lineCap = 'butt';
    for (const p of piers) {
      if (!world.isOpen(p.expansion)) continue;
      c.beginPath();
      p.path.map(toWorld).forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
      c.lineWidth = Math.max(2 * px, 0.45);
      c.strokeStyle = '#d9c49a';
      c.stroke();
    }
    const size = Math.max(3.2 * px, 0.85);
    for (const h of houses) {
      c.save();
      c.translate(h.x, h.z);
      c.rotate(-h.face);
      c.fillStyle = 'rgb(20 34 40 / .6)';
      c.fillRect(-size / 2 - px * 0.6, -size / 2 - px * 0.6, size + px * 1.2, size + px * 1.2);
      c.fillStyle = ['#c96f52', '#e2d3ae', '#8fb0a4', '#d9a45c'][h.seed % 4];
      c.fillRect(-size / 2, -size / 2, size, size);
      c.restore();
    }
  }

  function drawZones() {
    const px = 1 / view.k;
    for (const z of world.zones) {
      if (!known(z)) continue;
      c.beginPath();
      c.arc(z.x, z.z, z.r, 0, 7);
      c.fillStyle = 'rgb(224 189 120 / .15)';
      c.fill();
      c.setLineDash([7 * px, 5 * px]);
      c.lineWidth = 1.8 * px;
      c.strokeStyle = GOLD;
      c.stroke();
    }
    c.setLineDash([1.5 * px, 6 * px]);
    c.lineCap = 'round';
    c.lineWidth = 4 * px;
    c.strokeStyle = '#ee8c4a';
    const gates = map.expansions.filter((e) => e.gate && !world.isOpen(e.id)).map((e) => [toWorld(e.gate.from), toWorld(e.gate.to)]);
    for (const [a, b] of [...limits, ...gates]) {
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...b);
      c.stroke();
    }
    c.setLineDash([]);
    c.lineCap = 'butt';
  }

  /** Cuadrícula y números de los ejes. Los números van pegados al borde y siguen a la zona visible. */
  function eachLine(step, from, to, size, visit) {
    const last = Math.floor(Math.min(to, size) / step + 1e-9);
    for (let i = Math.max(0, Math.ceil(from / step - 1e-9)); i <= last; i++) visit(i * step, i);
  }
  const visible = () => {
    const [x1, y1] = plane.fromWorld(...toMap(left, height - bottom));
    const [x2, y2] = plane.fromWorld(...toMap(width, 0));
    return { x1, y1, x2, y2 };
  };
  const spotX = (x) => toScreen(plane.toWorld([x, 0])[0], 0)[0];
  const spotY = (y) => toScreen(0, plane.toWorld([0, y])[1])[1];
  const divisions = () => division(view.k * plane.unit, AXIS.gap);

  function drawGrid() {
    const { step, minor } = divisions();
    const { x1, y1, x2, y2 } = visible();
    const [west, south] = [spotX(0), spotY(0)];
    const [east, north] = [Math.min(width, spotX(plane.width)), Math.max(0, spotY(plane.height))];
    c.lineWidth = 1;
    for (const [every, color] of [[step / minor, 'rgb(232 238 236 / .09)'], [step, 'rgb(232 238 236 / .24)']]) {
      c.strokeStyle = color;
      c.beginPath();
      eachLine(every, x1, x2, plane.width, (x) => {
        c.moveTo(spotX(x), north);
        c.lineTo(spotX(x), Math.min(height, south));
      });
      eachLine(every, y1, y2, plane.height, (y) => {
        c.moveTo(Math.max(0, west), spotY(y));
        c.lineTo(east, spotY(y));
      });
      c.stroke();
    }
  }
  function drawAxes() {
    const { step, minor, decimals } = divisions();
    const { x1, y1, x2, y2 } = visible();
    const base = height - bottom;
    const label = (v) => number(v, decimals, decimals);
    c.fillStyle = '#0f1f2a';
    c.fillRect(0, 0, left, height);
    c.fillRect(left, base, width - left, bottom);
    c.strokeStyle = CREAM;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(left, 0);
    c.lineTo(left, base);
    c.lineTo(width, base);
    for (const [every, long] of [[step / minor, 3], [step, 7]]) {
      eachLine(every, x1, x2, plane.width, (x) => {
        c.moveTo(spotX(x), base);
        c.lineTo(spotX(x), base + long);
      });
      eachLine(every, y1, y2, plane.height, (y) => {
        c.moveTo(left, spotY(y));
        c.lineTo(left - long, spotY(y));
      });
    }
    c.stroke();
    c.font = '13px system-ui, sans-serif'; // cifras todas a la misma altura: se leen mejor
    c.fillStyle = CREAM;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    eachLine(step, x1, x2, plane.width, (x) => { if (spotX(x) < width - 62) c.fillText(label(x), spotX(x), base + 16); });
    c.textAlign = 'right';
    eachLine(step, y1, y2, plane.height, (y) => { if (spotY(y) > 30) c.fillText(label(y), left - 10, spotY(y)); });
    c.fillStyle = GOLD;
    c.fillText(`Y (${unit})`, left - 4, 14);
    c.fillText(`X (${unit})`, width - 8, base + 16);
  }

  let boxes = [];
  /** Rótulo con contorno; no se pinta si pisa otro ya puesto. */
  function text(label, x, y, { size = 14, color = CREAM, italic = false, force = false } = {}) {
    c.font = `${italic ? 'italic ' : ''}${size}px ${FONT}`;
    const w = c.measureText(label).width / 2 + 4;
    const box = [x - w, y - size * 0.75, x + w, y + size * 0.75];
    if (!force && boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return false;
    boxes.push(box);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 3.5;
    c.strokeStyle = 'rgb(12 30 40 / .85)';
    c.strokeText(label, x, y);
    c.fillStyle = color;
    c.fillText(label, x, y);
    return true;
  }
  /** Nombre del agua, siguiendo el canal. */
  function waterName(label, real, angle, size) {
    const [x, z] = toWorld(real);
    if (!discovery.isSeen(x, z)) return;
    const [sx, sy] = toScreen(x, z);
    c.save();
    c.translate(sx, sy);
    c.rotate(angle);
    c.font = `italic ${clamp(size * view.k, 13, 30)}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgb(158 200 226 / .85)';
    c.fillText(label, 0, 0);
    c.restore();
  }

  function drawBoat() {
    const [x, y] = toScreen(boat.x, boat.z);
    c.save();
    c.translate(x, y);
    c.rotate(-boat.heading);
    c.beginPath();
    c.moveTo(0, -15);
    c.quadraticCurveTo(8, -4, 6, 11);
    c.lineTo(-6, 11);
    c.quadraticCurveTo(-8, -4, 0, -15);
    c.fillStyle = '#fbf3dd';
    c.strokeStyle = '#143a5c';
    c.lineWidth = 3;
    c.stroke();
    c.fill();
    c.fillStyle = '#c0503a';
    c.fillRect(-3.4, -2, 6.8, 9);
    c.restore();
  }

  function drawMarks() {
    if (!marks.length) return;
    const points = marks.map((m) => toScreen(...plane.toWorld(m)));
    if (points.length === 2) {
      const [[ax, ay], [bx, by]] = points;
      if (trail()) {
        c.lineCap = 'round';
        for (const [w, alpha] of [[26, 0.1], [18, 0.16], [11, 0.3]]) { // difuminada por capas
          c.beginPath();
          c.moveTo(ax, ay);
          c.lineTo(bx, by);
          c.lineWidth = w;
          c.strokeStyle = `rgb(255 60 170 / ${alpha})`;
          c.stroke();
        }
        c.lineCap = 'butt';
      }
      for (const [w, color] of [[5, 'rgb(12 30 40 / .8)'], [2.4, GOLD]]) {
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(bx, by);
        c.lineWidth = w;
        c.strokeStyle = color;
        c.stroke();
      }
    }
    points.forEach(([x, y], i) => {
      c.beginPath();
      c.arc(x, y, 6, 0, 7);
      c.fillStyle = GOLD;
      c.strokeStyle = '#0c1a24';
      c.lineWidth = 2.5;
      c.fill();
      c.stroke();
      if (measuring) text('AB'[i], x, y - 18, { size: 16, force: true });
    });
  }

  const short = (m) => `${number(m / 1000)} ${unit}`;
  function drawScale() {
    const metres = nice(Math.min(170, width * 0.3) / view.k / S);
    const long = metres * S * view.k;
    const x = left + 18;
    const y = height - bottom - 16;
    c.fillStyle = 'rgb(12 26 36 / .72)';
    c.beginPath();
    c.rect(x - 10, y - 27, long + 46, 37);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? CREAM : GOLD;
      c.fillRect(x + (long * i) / 4, y - 2, long / 4, 6);
    }
    c.font = '13px system-ui, sans-serif';
    c.textBaseline = 'alphabetic';
    c.fillStyle = CREAM;
    c.textAlign = 'left';
    c.fillText('0', x, y - 9);
    c.textAlign = 'center';
    c.fillText(short(metres), x + long, y - 9);
  }
  /** Rosa de los vientos. El plano está orientado al norte real, así que no gira. */
  function drawCompass() {
    const r = width < 600 ? 40 : 52;
    const x = width - r - 16;
    const y = height - bottom - r - 12;
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.arc(0, 0, r, 0, 7);
    c.fillStyle = 'rgb(12 26 36 / .82)';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = GOLD;
    c.stroke();
    for (let i = 0; i < 72; i++) { // una marca cada 5 grados
      const a = (i * Math.PI) / 36;
      const inner = r - (i % 18 === 0 ? 0 : i % 6 === 0 ? 7 : 4);
      c.beginPath();
      c.moveTo(Math.sin(a) * (r - 2), -Math.cos(a) * (r - 2));
      c.lineTo(Math.sin(a) * inner, -Math.cos(a) * inner);
      c.lineWidth = i % 6 === 0 ? 1.3 : 0.7;
      c.strokeStyle = 'rgb(241 230 203 / .75)';
      c.stroke();
    }
    const point = (turn, long, wide, light, dark) => {
      c.save();
      c.rotate(turn);
      for (const [side, color] of [[-1, light], [1, dark]]) {
        c.beginPath();
        c.moveTo(0, -long);
        c.lineTo(side * wide, -wide);
        c.lineTo(0, 0);
        c.fillStyle = color;
        c.fill();
      }
      c.restore();
    };
    for (let i = 0; i < 4; i++) point(Math.PI / 4 + (i * Math.PI) / 2, r * 0.4, r * 0.09, '#9aa69f', '#6b7a78');
    for (let i = 3; i >= 0; i--) point((i * Math.PI) / 2, r * 0.6, r * 0.12, i ? '#f1e6cb' : '#e2694c', i ? '#a99f86' : '#a83c28');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `bold ${Math.round(r * 0.3)}px ${FONT}`;
    for (const [name, dx, dy] of [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['O', -1, 0]]) {
      c.fillStyle = name === 'N' ? '#ff9a7c' : CREAM;
      c.fillText(name, dx * r * 0.76, dy * r * 0.76 + 1);
    }
    c.restore();
  }

  function draw() {
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.fillStyle = '#7f98a4';
    c.fillRect(0, 0, width, height);
    if (!sheet) {
      text('Dibujando el mapa…', width / 2, height / 2, { size: 18, force: true });
      return;
    }
    const k = view.k * ratio;
    c.save();
    c.setTransform(k, 0, 0, k, midX * ratio - view.x * k, midY * ratio - view.z * k);
    c.save();
    c.beginPath();
    c.rect(bounds.x, bounds.z, bounds.width, bounds.depth);
    c.clip();
    drawLand();
    drawZones();
    c.restore();
    c.drawImage(fog, bounds.x - 0.4, bounds.z - 0.4, bounds.width + 0.8, bounds.depth + 0.8);
    c.restore();
    drawGrid();

    boxes = [];
    const [bx, by] = toScreen(boat.x, boat.z);
    boxes.push([bx - 14, by - 16, bx + 14, by + 16]);
    waterName('Bahía de Golfito', [620, 400], 0.76, 5.2);
    waterName('Golfo Dulce', [-2350, 300], 1.1, 5.2);
    const near = view.k > minZoom() * 1.5;
    // Primero los lugares; si un nombre choca con otro, se prueba más arriba y más abajo.
    const place = (o, style) => {
      const [x, y] = toScreen(o.x, o.z);
      if (known(o)) [...(o.small ? [] : [0]), -1.5, 1.5, -2.8, 2.8].some((d) => text(o.name, x, y + d * style.size, style));
    };
    for (const l of world.landmarks) place(l, { size: near ? 18 : 14 });
    for (const z of world.zones) place(z, { size: near ? 16 : 13, color: '#f6d692', italic: true });
    for (const l of map.labels ?? []) {
      const [x, z] = toWorld(l.pos);
      if (discovery.isSeen(x, z)) text(l.name, ...toScreen(x, z), { size: near ? 14 : 11.5, color: '#d5e4dc' });
    }
    for (const o of [...world.zones, ...world.landmarks]) { // hay algo por descubrir
      if (known(o)) continue;
      text('?', ...toScreen(o.x, o.z), { size: 22, color: 'rgb(241 230 203 / .8)' });
    }
    const goal = target?.();
    if (goal) { // adónde pide ir la misión
      const [x, y] = toScreen(goal.x, goal.z);
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x - 4, y - 11, x - 12, y - 15, x - 12, y - 24);
      c.arc(x, y - 24, 12, Math.PI, 0);
      c.bezierCurveTo(x + 12, y - 15, x + 4, y - 11, x, y);
      c.fillStyle = '#d2543a';
      c.strokeStyle = '#fbf3dd';
      c.lineWidth = 2.5;
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(x, y - 24, 4.5, 0, 7);
      c.fillStyle = '#fbf3dd';
      c.fill();
      text(goal.name, x, y - 48, { size: 17, color: '#ffd9a0', force: true });
    }
    for (const o of others()) { // los demás jugadores
      const [x, y] = toScreen(o.x, o.z);
      c.beginPath();
      c.arc(x, y, 7, 0, 7);
      c.fillStyle = o.color;
      c.strokeStyle = '#0c1a24';
      c.lineWidth = 2;
      c.fill();
      c.stroke();
      text(o.name, x, y - 16, { size: 13, force: true });
    }
    drawBoat();
    drawMarks();
    drawScale();
    drawCompass();
    drawAxes();
  }

  // ---------- Uso ----------
  function tell() {
    if (measuring) {
      readout.textContent = marks.length === 2 ? '' : marks.length ? 'Toca el punto B' : 'Toca el punto A';
      return;
    }
    if (!marks.length) {
      readout.textContent = '';
      return;
    }
    const [x, z] = plane.toWorld(marks[0]);
    if (!discovery.isSeen(x, z)) {
      readout.textContent = 'Sin descubrir';
      return;
    }
    const inside = (list) => list.find((o) => known(o) && Math.hypot(o.x - x, o.z - z) < o.r);
    const zone = inside(world.zones);
    const place = zone ? `${zone.name} · radio ${formatMetres(zone.r / S)}` : inside(world.landmarks)?.name;
    const land = relief.shore(x, z) > 0;
    const ground = land ? `Tierra, ${Math.round(relief.metres(x, z))} m de altura` : 'Agua';
    readout.textContent = place ?? ground;
  }
  function tap(px, py) {
    if (px < left || py > height - bottom) return; // sobre los números no hay mapa
    const point = plane.fromWorld(...toMap(px, py));
    if (measuring) marks = marks.length === 1 ? [marks[0], point] : [point];
    else marks = [point];
    tell();
    dirty = true;
  }

  const fingers = new Map();
  let moved = 0;
  const local = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (fingers.size >= 2) return;
    if (!fingers.size) moved = 0;
    fingers.set(e.pointerId, local(e));
    try { canvas.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    const from = fingers.get(e.pointerId);
    if (!from) return;
    const to = local(e);
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(from[0] - other[0], from[1] - other[1]) || 1;
      const after = Math.hypot(to[0] - other[0], to[1] - other[1]);
      view.x -= (to[0] - from[0]) / 2 / view.k;
      view.z -= (to[1] - from[1]) / 2 / view.k;
      zoomAt(after / before, (to[0] + other[0]) / 2, (to[1] + other[1]) / 2);
      moved = 99;
    } else {
      moved += Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (moved > TAP) {
        view.x -= (to[0] - from[0]) / view.k;
        view.z -= (to[1] - from[1]) / view.k;
        settle();
      }
    }
    fingers.set(e.pointerId, to);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (fingers.delete(e.pointerId) && !fingers.size && moved <= TAP) tap(...local(e));
  });
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => fingers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 30 : 1;
    zoomAt(Math.exp(-clamp(e.deltaY * lines, -240, 240) * 0.0022), ...local(e));
  }, { passive: false });

  const center = () => {
    view.x = boat.x;
    view.z = boat.z;
    settle();
  };
  zoomIn.addEventListener('click', () => zoomAt(1.6));
  zoomOut.addEventListener('click', () => zoomAt(1 / 1.6));
  function measure(on, points) {
    measuring = on;
    marks = points;
    ruler.setAttribute('aria-pressed', String(measuring));
    tell();
    dirty = true;
  }
  // El primer punto, en el barco; el segundo lo pone el jugador con un clic. La vista no se mueve.
  locate.addEventListener('click', () => measure(true, [plane.fromWorld(boat.x, boat.z)]));
  ruler.addEventListener('click', () => measure(!measuring, []));

  function open() {
    if (!panel.hidden || !canOpen()) return;
    discovery.look(boat.x, boat.z);
    discovery.save();
    panel.hidden = false;
    if (!measuring) marks = []; // una medición empezada sigue donde estaba, aunque el barco se haya movido
    fingers.clear();
    fogShare = -1;
    share.textContent = `${Math.round(discovery.share * 100)} % descubierto`;
    tell();
    resize();
    view.k = Math.max(minZoom(), Math.min(width, height) / 130); // de entrada, unos 3 km alrededor del barco
    center();
    shut.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    document.activeElement?.blur(); // que Espacio siga siendo el freno
  }
  opener.addEventListener('click', () => {
    opener.blur();
    open();
  });
  shut.addEventListener('click', close);
  addEventListener('resize', resize);
  addEventListener('pagehide', discovery.save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) discovery.save(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (panel.hidden) {
      if (e.code === 'KeyG' && !e.repeat) open();
      return;
    }
    const pan = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
    if (e.code === 'Escape' || (e.code === 'KeyG' && !e.repeat)) close();
    else if (e.key === '+' || e.key === '=') zoomAt(1.25);
    else if (e.key === '-') zoomAt(1 / 1.25);
    else if (pan) {
      e.preventDefault();
      view.x += (pan[0] * 60) / view.k;
      view.z += (pan[1] * 60) / view.k;
      settle();
    }
    // Con el mapa abierto las teclas del juego no hacen nada.
    if (e.code !== 'Tab' && !(document.activeElement?.closest('#chart button') && (e.code === 'Enter' || e.code === 'Space'))) e.stopImmediatePropagation();
  }, true);

  return {
    prepare, open, close, discovery, plane,
    /** Puntos marcados, en coordenadas del plano. */
    get marks() { return measuring ? marks : []; },
    /** Segmento trazado, sin redondear: { a, b, length } en km, o null. No se enseña al jugador. */
    get segment() { return marks.length === 2 ? { a: marks[0], b: marks[1], length: plane.distance(...marks) } : null; },
    get isOpen() { return !panel.hidden; },
    /** Un fotograma con el mapa abierto. Solo repinta si algo ha cambiado. */
    frame() {
      prepare(40); // nada más se mueve: puede ir deprisa
      if (sheet && fogShare !== discovery.share) {
        fog = clearFog(sheet.fog, discovery);
        fogShare = discovery.share;
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      draw();
    },
  };
}
