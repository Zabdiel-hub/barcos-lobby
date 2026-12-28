// Atlas pintado a mano con Canvas 2D: matrícula, cangrejo y bandera de Costa Rica.
import * as THREE from '../three.js';

// Regiones [u0, u1] del atlas (v ocupa todo el alto).
export const DECAL = { plate: [0, 0.5], crab: [0.5, 0.75], flag: [0.75, 1] };

export function createDecalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.lineCap = c.lineJoin = 'round';

  // "PG" a brochazos.
  c.strokeStyle = '#22384c';
  c.lineWidth = 17;
  c.stroke(new Path2D('M52 108 L56 24 C112 6 124 66 58 68'));
  c.stroke(new Path2D('M212 36 C176 8 140 34 142 70 C144 112 204 118 210 74 L180 73'));

  // Cangrejo.
  c.translate(256, 0);
  c.fillStyle = c.strokeStyle = '#9a3a2b';
  c.beginPath();
  c.ellipse(64, 74, 27, 19, 0, 0, 7);
  c.fill();
  c.lineWidth = 7;
  for (const s of [-1, 1]) {
    for (const y of [66, 80, 92]) c.stroke(new Path2D(`M${64 + s * 22} ${y - 4} L${64 + s * 46} ${y + 10}`));
    c.stroke(new Path2D(`M${64 + s * 22} 62 L${64 + s * 40} 42`));
    c.beginPath();
    c.ellipse(64 + s * 40, 32, 12, 9, s, 0, 7);
    c.fill();
  }

  // Bandera: azul, blanco, rojo (doble), blanco, azul; tonos envejecidos.
  c.translate(128, 0);
  const stripes = [['#36588a', 1], ['#d8cdb0', 1], ['#9a3a30', 2], ['#d8cdb0', 1], ['#36588a', 1]];
  let y = 0;
  for (const [fill, rows] of stripes) {
    const h = (rows * 128) / 6;
    c.fillStyle = fill;
    c.fillRect(0, y, 128, h + 1);
    y += h;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
