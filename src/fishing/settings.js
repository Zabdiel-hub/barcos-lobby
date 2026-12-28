// Ajustes del modo pesca. Unidades: metros del mundo, segundos, radianes. Tensión: 0..1.
export const CAMERA_FP = {
  eye: [0.075, 0.63, -0.57],  // en ejes del barco: sentado en la proa, delante del toldo
  fov: 62,
  basePitch: -0.3,
  transition: 1.5,          // s entre tercera y primera persona
  boatSway: 0.55,           // cuánto del cabeceo del barco siente la cabeza
};

export const CAST = {
  chargeTime: 1.1,
  minDistance: 1.8,
  maxDistance: 4.9,
  swingTime: 0.17,   // s entre soltar el clic y que el señuelo salga de la punta
  gravity: 5.5,
  overshoot: 4.5,    // m más allá del borde donde se puede pescar (el barco no sale; el señuelo sí)
};

export const BITE = { minWait: 2.5, maxWait: 7, hookTime: 0.5 };

export const LINE = {
  nodes: 30,
  reelSpeed: 1.15,      // m/s con el pez quieto
  lureReelSpeed: 1.7,   // m/s sin pez
  tensionReel: 0.1,     // subida por segundo solo por recoger
  tensionPull: 0.62,    // subida extra por segundo con el pez tirando al máximo
  relax: 2.6,           // rapidez con la que cede al soltar
  dangle: 0.11,         // m de sedal colgando de la punta
  landDistance: 1.15,   // m a los que se captura el pez
};

/** Al capturar el pez. Segundos de cada parte. */
export const LANDING = {
  draw: 0.9,      // llega a la superficie
  drawBig: 1.6,   // lo mismo, los que no se izan
  lift: 2.1,      // sale del agua (más si es largo)
  hold: 4.5,      // se enseña; un clic lo acorta
  lower: 1.4,     // vuelve al agua
  away: 1.5,      // se va nadando
  gravity: 5.5,   // m/s², para el balanceo
};

export const FISH = {
  sprintSpeed: [2.6, 4.2],
  cruiseSpeed: 1.0,
  gravity: 5.5,        // m/s², en los saltos
  acceleration: 16,
  sector: 1.05,        // rad a cada lado de la dirección del lance
  maxDistance: 5,
  tireRate: 0.035,     // cansancio por segundo de pelea
};

export const LOOK = { yaw: 0.75, pitch: 0.28, lag: 7, followFish: 0.5 }; // rad que gira la vista con el ratón

// Manos y caña se modelan a tamaño real y se escalan a la panga, que es una maqueta.
export const ROD = {
  scale: 0.42,
  length: 1.75,
  maxBend: 1.35,     // rad en la punta con la tensión al 100 %
  stiffness: 330,
  damping: 11,       // bajo a propósito: la punta vibra al lanzar y al romperse el sedal
};

/** Vista de la pantalla principal: vuelta lenta alrededor del barco. */
export const CAMERA_MENU = {
  radius: 4.6,      // m
  height: 1.7,      // m
  speed: 0.05,      // rad/s
  start: 2.3,       // rad: de entrada se ve la proa
  transition: 1.8,  // s hasta la vista de manejo
};

/** Talla real (m) desde la que el pez no se iza: se queda tumbado junto al barco. */
export const TOO_BIG = 1.3;
