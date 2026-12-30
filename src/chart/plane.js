// Plano cartesiano de la bahía. Única conversión entre el mundo del juego y las coordenadas del mapa.
// Origen (0, 0) en la esquina suroeste del mapa · X al este · Y al norte · unidad: kilómetro real.
// En el mundo, x crece al este y z al sur. Aquí nada se redondea: se redondea solo al mostrar.

/** Unidades del juego → kilómetros. scale: unidades del juego por metro real (golfito_map.json). */
export const kilometres = (units, scale) => units / (scale * 1000);

/** relief: { bounds: { x, z, width, depth }, scale } */
export function createPlane({ bounds, scale }) {
  const west = bounds.x;
  const south = bounds.z + bounds.depth;
  return {
    unit: scale * 1000, // unidades del juego que mide 1 km
    width: kilometres(bounds.width, scale),
    height: kilometres(bounds.depth, scale),
    fromWorld: (x, z) => [kilometres(x - west, scale), kilometres(south - z, scale)],
    toWorld: ([x, y]) => [west + x * scale * 1000, south - y * scale * 1000],
    /** Distancia entre dos puntos del plano, en km. */
    distance: ([x1, y1], [x2, y2]) => Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2),
  };
}

/** División redonda (1, 2 o 5 por una potencia de diez) que ocupa al menos `gap` px. perKm: px por km. */
export function division(perKm, gap) {
  const goal = gap / perKm;
  const power = Math.floor(Math.log10(goal) + 1e-9);
  const n = [1, 2, 5, 10].find((v) => v * 10 ** power >= goal * (1 - 1e-9));
  const step = Number((n * 10 ** power).toPrecision(1));
  return { step, decimals: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)), minor: n === 2 ? 4 : 5 };
}
