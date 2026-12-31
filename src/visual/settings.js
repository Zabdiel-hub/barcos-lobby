// Ajustes de la capa visual. Nada de aquí afecta a la física (eso está en ../config.js).
import { CAMERA } from '../config.js';

export const CAMERA_VIEW = {
  ...CAMERA,
  fov: 52,
  distance: 4.6, // más cerca y más baja que en la beta para que se lea la silueta de la panga
  height: 2.7,
};

/**
 * Ciclo de día y noche. Las horas van de 0 a 1 (0 = justo antes del amanecer).
 * keys: high y haze = cielo alto y horizonte · glow = resplandor junto al sol · light = sol o luna
 * ambient = luz que llena las sombras · water = luz que devuelve el agua
 * power = fuerza de la luz · warmth = cuánto se extiende el resplandor.
 */
export const DAY = {
  length: 300,       // s que dura un día entero
  start: 0.05,       // hora a la que empieza la partida: amaneciendo
  sun: [0.03, 0.6],  // sale y se pone
  moon: [0.64, 1.02],
  sunHeight: 0.86,   // rad en lo más alto
  moonHeight: 0.62,
  rise: 0.62,        // rad: por dónde salen (0 = de frente, + = derecha)
  set: -0.5,
  afternoon: 0.32,   // hora a la que se decide si hoy llueve
  rainChance: 0.7,   // de 0 a 1, por tarde
  keys: [
    { at: 0.0, high: 0x141d3d, haze: 0x4a4468, glow: 0xa04f74, light: 0x9fb6e6, ambient: 0x4a5684, water: 0x4d5a80, power: 0.5, warmth: 0.6, exposure: 1.75 },
    { at: 0.035, high: 0x2f4272, haze: 0xa3728c, glow: 0xff8f8c, light: 0xff7f66, ambient: 0x7d6f92, water: 0x84788c, power: 1.6, warmth: 1, exposure: 1.4 },
    { at: 0.075, high: 0x4a6c98, haze: 0xcf9d8c, glow: 0xffb070, light: 0xffa05e, ambient: 0x9d9098, water: 0xb3a59c, power: 2.8, warmth: 1, exposure: 1.15 },
    { at: 0.14, high: 0x44719f, haze: 0x9cabb0, glow: 0xf2c38a, light: 0xffc682, ambient: 0xacb4bb, water: 0xf0ece0, power: 3.2, warmth: 0.6, exposure: 1 },
    { at: 0.28, high: 0x2f69a8, haze: 0x86aec8, glow: 0xe6dcc2, light: 0xffe9c4, ambient: 0xb2c0cb, water: 0xffffff, power: 3.4, warmth: 0.35, exposure: 1 },
    { at: 0.43, high: 0x3d6b9a, haze: 0x98a8ac, glow: 0xf0c288, light: 0xffc77c, ambient: 0xadb3b8, water: 0xf6efe0, power: 3.2, warmth: 0.6, exposure: 1 },
    { at: 0.505, high: 0x4a6490, haze: 0xd09a70, glow: 0xffa648, light: 0xff9c4a, ambient: 0xa3908f, water: 0xc0a48f, power: 2.9, warmth: 1, exposure: 1.1 },
    { at: 0.555, high: 0x434a80, haze: 0xc86f5c, glow: 0xff7038, light: 0xff6a30, ambient: 0x8f7488, water: 0x957680, power: 2.3, warmth: 1.15, exposure: 1.2 },
    { at: 0.6, high: 0x2a3166, haze: 0x7d4c74, glow: 0xe0607c, light: 0xff5a48, ambient: 0x665f8c, water: 0x5f5a80, power: 1.2, warmth: 1, exposure: 1.38 },
    { at: 0.655, high: 0x131f47, haze: 0x37426f, glow: 0x6a4a82, light: 0x9fb6e6, ambient: 0x49598c, water: 0x475a80, power: 0.5, warmth: 0.8, exposure: 1.75 },
    { at: 0.72, high: 0x080f22, haze: 0x1a2a44, glow: 0x22304e, light: 0xa9c0ee, ambient: 0x3f5078, water: 0x3c5070, power: 0.75, warmth: 0.4, exposure: 1.9 },
    { at: 0.93, high: 0x080f22, haze: 0x1c2a46, glow: 0x2a3050, light: 0xa9c0ee, ambient: 0x3f5078, water: 0x3c5070, power: 0.75, warmth: 0.4, exposure: 1.9 },
  ],
};

// Colores en sRGB, envejecidos a propósito.
export const PALETTE = {
  waterDeep: 0x0b2c38,    // agua profunda
  waterScatter: 0x2f7f78, // luz verde azulada que devuelve el agua
  algae: 0x5a5c22,
  gold: 0xe0b768,

  hullBlue: 0x24435f,
  hullCream: 0xcfc4a6,
  interior: 0x33424a,
  bench: 0x5f5140,
  gunwale: 0x3b5a70,
  canopy: 0xbfb28f,
  valance: 0x2f5272,
  tarp: 0x27402f,
  post: 0x6a3a31,
  rope: 0x4d6b3c,
  buoy: 0xc4722f,
  wood: 0x6b5a45,
  bareWood: 0x7a6a55, // madera bajo la pintura saltada
  pileRope: 0x8f7c58,
  lily: 0x4a5a34,
  leaf: 0xa8562c,

  // Pesca
  skin: 0x7c6152,
  nail: 0x94756a,
  sleeve: 0x6d8088,
  cork: 0xb08a5c,
  blank: 0x1d2224,
  wrap: 0x5c2620,
  reel: 0x2a2e31,
  reelTrim: 0xa8a59c,
  spool: 0x5f8468,
  fish: 0xb5564a,
  fishFin: 0x9c4038,
  lure: 0xa8382a,
};

export const WATER = {
  ripple: 0.6,      // altura del rizado fino
  speed: 1,          // velocidad del rizado
  roughness: 0.17,   // más alto = brillo del sol más ancho y apagado
  sunGlints: 1,      // intensidad del brillo del sol
  scatter: 1,        // luz verde azulada en olas y agua removida
  foam: 1,           // cantidad de espuma visible
  wakeHeight: 0.06,  // m, altura con la que el casco empuja el agua
  absorption: 6,     // 1/m, rapidez con la que lo sumergido se pierde en la oscuridad
};

// Olas largas: { ángulo (rad), longitud (m), amplitud (m), velocidad (rad/s) }.
export const WAVES = [
  { angle: 0.4, length: 7.5, amplitude: 0.03, speed: 0.9 },
  { angle: 1.7, length: 4.6, amplitude: 0.018, speed: 1.25 },
  { angle: -0.9, length: 3.1, amplitude: 0.011, speed: 1.6 },
  { angle: 2.8, length: 2.1, amplitude: 0.006, speed: 2.1 },
];

/** Cuánto crecen con la lluvia más fuerte: 0.4 = un 40 % más altas. */
export const SWELL = 0.4;

export const FOG = { inside: 0.012, outside: 0.2, height: 1.1, variation: 0.75 };

/** Calima del mapa abierto, por unidad: azulea los cerros lejanos. */
export const AIR = 0.0042;

export const MATERIAL = {
  wear: 1,         // desconchones, chorretones y manchas (0 = recién pintado)
  relief: 1,       // relieve de veta, arrugas y cabos
  translucency: 1, // luz a través de la lona
};

export const POST = {
  exposure: 1.25,
  aoStrength: 1.1,
  aoRadius: 0.35,    // m
  vignette: 0.42,
};

export const DEFAULT_QUALITY = 'medio';
export const TOUCH_QUALITY = 'bajo'; // calidad inicial en móviles y tabletas

// megapixels: tope de píxeles dibujados, sea cual sea la pantalla (es lo que más pesa).
// 0 desactiva msaa, mirrorScale y aoSamples. fogSteps debe ser al menos 1.
export const QUALITY = {
  bajo: {
    megapixels: 0.8, msaa: 0, waterSegments: 96, wakeResolution: 128,
    mirrorScale: 0, aoSamples: 0, fogSteps: 3, spray: 50, rain: 0.45, detailedBoat: false,
    worldReach: { terrain: [14, 50], trees: [11, 60], forest: 0.8, props: 90 },
  },
  medio: {
    megapixels: 1.5, msaa: 0, waterSegments: 144, wakeResolution: 192,
    mirrorScale: 0.35, aoSamples: 6, fogSteps: 4, spray: 110, rain: 0.7, detailedBoat: true,
    worldReach: { terrain: [18, 70], trees: [15, 85], forest: 1, props: 130 },
  },
  alto: {
    megapixels: 2.2, msaa: 2, waterSegments: 200, wakeResolution: 256,
    mirrorScale: 0.6, aoSamples: 12, fogSteps: 9, spray: 180, rain: 1, detailedBoat: true, mirrorLand: true,
    worldReach: { terrain: [26, 95], trees: [20, 120], forest: 1.3, props: 180 },
  },
};
