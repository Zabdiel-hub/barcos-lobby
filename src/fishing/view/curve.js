/** Curva suave por puntos [x, y] (Hermite monótona: no se pasa de largo entre puntos). */
export function curve(points) {
  const n = points.length;
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i]);
  });
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = x1 - x0;
    const t = Math.min(1, Math.max(0, (x - x0) / h));
    const u = 1 - t;
    return y0 * (1 + 2 * t) * u * u + tangent[i] * h * t * u * u + y1 * t * t * (3 - 2 * t) - tangent[i + 1] * h * t * t * u;
  };
}
