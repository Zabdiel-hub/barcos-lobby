// Medidas de la caña y el carrete que necesitan las manos. Metros reales; +Y hacia la punta, +Z arriba, +X derecha.
export const REEL_Z = -0.075;
export const CRANK = { x: -0.034, y: 0.004, arm: 0.036, knob: -0.027 };
export const HANDLE = { radius: 0.0133, foot: -0.0015 };  // portacarretes, y altura a la que cuelga el pie del carrete
export const KNOB = { radius: 0.0101, length: 0.035 };

// Codos en reposo, en ejes de cámara, y la pose de la caña con la que se modelan las muñecas.
export const ELBOW = { right: [0.235, -0.27, -0.2], left: [-0.3, -0.33, -0.3] };
export const REST = { position: [0.135, -0.2, -0.5], lift: 0.6, yaw: 0.1 };
