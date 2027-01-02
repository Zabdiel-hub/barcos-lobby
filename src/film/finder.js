// El visor de las cámaras sobre la pantalla: marco, piloto de grabación, tiempo que queda y las fotos que van saliendo.
const KEPT = 3;    // fotos que se ven a la vez
const SIZE = [720, 480];

export function createFinder(source) {
  const make = (className, parent) => {
    const node = document.createElement('div');
    node.className = className;
    parent.append(node);
    return node;
  };
  const root = make('', document.body);
  root.id = 'finder';
  root.hidden = true;
  const view = make('view', root);
  const rec = make('rec', view);
  const time = make('time', root);
  const prints = make('prints', root);
  prints.setAttribute('aria-hidden', 'true');
  const flash = make('flash', root);
  let last = '';
  let passed = 0;

  return {
    open() {
      root.hidden = false;
      last = '';
      prints.replaceChildren();
    },
    close() {
      root.hidden = true;
      root.className = '';
      prints.replaceChildren();
    },
    /** kind: 'video', 'photo' o nada: se ve la escena. */
    look(kind) {
      root.className = kind ? `looking ${kind}` : '';
    },
    time(left) {
      const s = Math.ceil(left);
      passed = 60 - s;
      const text = `Tomando fotos · ${s} s`;
      if (text === last) return;
      last = text;
      time.textContent = text;
      rec.textContent = `REC 00:${String(Math.max(0, passed)).padStart(2, '0')}`;
    },
    /** Hace la foto: copia lo que se acaba de dibujar. Llamar justo después de dibujar. */
    snap() {
      const print = Object.assign(document.createElement('canvas'), { width: SIZE[0], height: SIZE[1] });
      const ink = print.getContext('2d');
      ink.imageSmoothingQuality = 'high';
      const ratio = SIZE[0] / SIZE[1];
      const w = Math.min(source.width * 0.7, source.height * 0.7 * ratio);
      const h = w / ratio;
      ink.drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, ...SIZE);
      prints.append(print);
      if (prints.children.length > KEPT) prints.firstChild.remove();
      flash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 170 });
    },
  };
}
