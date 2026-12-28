// Todos los valores ajustables del juego. Unidades: metros, segundos, radianes.

export const LOBBY = {
  shape: 'square', // 'square' = 20x20 m · 'circle' = 20 m de diámetro
  size: 20,
};

export const BOAT = {
  length: 1.8,
  beam: 0.8,

  // Empuje (m/s²). La velocidad punta sale del equilibrio empuje/arrastre: ~4.5 y ~2.4 m/s.
  forwardAccel: 4.0,
  reverseAccel: 1.6,

  // Arrastre del agua
  linearDrag: 0.35,    // 1/s, domina a baja velocidad
  quadraticDrag: 0.12, // 1/m, domina a alta velocidad
  lateralDrag: 4.0,    // 1/s, resistencia de la quilla: más bajo = más derrape

  // Timón
  rudderRate: 5.0,     // rapidez con la que el timón llega a su posición (1/s)
  maxTurnRate: 1.6,    // rad/s con timón a fondo
  fullRudderSpeed: 2,  // m/s a partir de los que el timón rinde al 100 %
  propWash: 0.3,       // giro disponible al acelerar casi parado (0 = ninguno)
  angularDrag: 3.0,    // 1/s

  // Freno / ancla: arrastre añadido
  brakeLinear: 3.5,
  brakeAngular: 5.0,
};

export const WALL = {
  cushion: 0.5,     // m antes del borde donde empieza la zona blanda
  stiffness: 24,    // muelle de la zona blanda
  damping: 4,       // amortiguación al acercarse
  restitution: 0.2, // rebote contra el límite duro
};

export const CAMERA = {
  fov: 60,
  distance: 6.5,
  height: 5,
  lookAhead: 1.5,
  positionLag: 7, // mayor = más pegada al barco
  yawLag: 2.8,
};

export const FIXED_DT = 1 / 120;
