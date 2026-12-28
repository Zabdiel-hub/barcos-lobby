// Ajustes de la capa visual. Nada de aquí afecta a la física (eso está en ../config.js).
import { CAMERA } from '../config.js';

export const CAMERA_VIEW = {
  ...CAMERA,
  fov: 52,
  distance: 4.6, // más cerca y más baja que en la beta para que se lea la silueta de la panga
  height: 2.7,
};

export const SUN = { direction: [0.5, 0.52, -0.7], color: 0xffcf8a, intensity: 3.2 };

// Colores en sRGB, envejecidos a propósito.
export const PALETTE = {
  waterDeep: 0x0b2c38,    // agua profunda
  waterScatter: 0x2f7f78, // luz verde azulada que devuelve el agua
  algae: 0x5a5c22,
  gold: 0xe0b768,

  skyHigh: 0x426488,
  skyHaze: 0x7b9099,
  skyGlow: 0xdcb27a,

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
  spool: 0xa9b3a8,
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

export const FOG = { inside: 0.012, outside: 0.2, height: 1.1, variation: 0.75 };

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
    mirrorScale: 0, aoSamples: 0, fogSteps: 3, spray: 50, detailedBoat: false,
  },
  medio: {
    megapixels: 1.5, msaa: 0, waterSegments: 144, wakeResolution: 192,
    mirrorScale: 0.35, aoSamples: 6, fogSteps: 4, spray: 110, detailedBoat: true,
  },
  alto: {
    megapixels: 2.2, msaa: 2, waterSegments: 200, wakeResolution: 256,
    mirrorScale: 0.6, aoSamples: 12, fogSteps: 9, spray: 180, detailedBoat: true,
  },
};
