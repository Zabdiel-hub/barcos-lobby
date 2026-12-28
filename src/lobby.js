// Geometría lógica del lobby. Sin dependencias de render.

/**
 * Llama a visit(distancia, nx, nz) por cada pared relevante para el punto (x, z).
 * distancia: metros hasta la pared (negativa = fuera). (nx, nz): normal hacia dentro.
 */
export function forEachWall(lobby, x, z, visit) {
  const half = lobby.size / 2;
  if (lobby.shape === 'circle') {
    const r = Math.hypot(x, z);
    if (r > 1e-6) visit(half - r, -x / r, -z / r);
    return;
  }
  visit(half - Math.abs(x), x > 0 ? -1 : 1, 0);
  visit(half - Math.abs(z), 0, z > 0 ? -1 : 1);
}

/** Puntos [x, z] repartidos por el perímetro, para colocar marcadores. */
export function perimeterPoints(lobby, spacing) {
  const half = lobby.size / 2;
  const points = [];
  if (lobby.shape === 'circle') {
    const n = Math.round((2 * Math.PI * half) / spacing);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      points.push([Math.cos(a) * half, Math.sin(a) * half]);
    }
    return points;
  }
  const n = Math.round(lobby.size / spacing);
  for (let i = 0; i < n; i++) {
    const t = -half + (i / n) * lobby.size;
    points.push([t, -half], [half, t], [-t, half], [-half, -t]);
  }
  return points;
}
