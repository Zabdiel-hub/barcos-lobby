// Fondo de la pantalla de inicio: mar azul rey con la luz de la superficie y la ballena nadando.
// Usa los mismos gráficos del juego (en iPhone solo puede haber unos abiertos). Las burbujas y la
// ballena quieta que se ve durante la carga son de index.html.
import * as THREE from '../three.js';
import { compilePass, createPass, runPass } from './pass.js';

const shader = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uWhaleOn;
uniform vec4 uRect;      // ballena: izquierda, abajo, ancho y alto, 0..1 de la pantalla
uniform sampler2D uWhale;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Dos mallas de crestas que derivan: suaves de lejos y afiladas de cerca.
float web(vec2 p, float t) {
  vec2 w = vec2(noise(p * 0.7 + t * 0.11), noise(p * 0.7 + 19.0 - t * 0.09)) - 0.5;
  p += w * 1.7;
  float a = 1.0 - abs(2.0 * noise(p + vec2(t * 0.16, t * 0.05)) - 1.0);
  float b = 1.0 - abs(2.0 * noise(p * 1.37 + vec2(-t * 0.13, t * 0.1) + 7.0) - 1.0);
  return a * b;
}

void main() {
  vec2 uv = vUv;
  float down = 1.0 - uv.y;
  float x = (uv.x - 0.5) * uAspect;
  float t = uTime;

  // Azul rey: claro junto a la superficie, profundo abajo.
  vec3 col = mix(vec3(0.150, 0.390, 0.930), vec3(0.075, 0.235, 0.760), smoothstep(0.0, 0.42, down));
  col = mix(col, vec3(0.030, 0.095, 0.420), smoothstep(0.35, 1.05, down));

  // La superficie vista desde abajo: un techo de luz que se aleja en perspectiva.
  float breath = 0.72 + 0.28 * noise(vec2(t * 0.16, 3.0));
  float roof = max(0.0, 1.0 - down / 0.34);
  if (roof > 0.0) {
    float far = 1.0 / (roof * 0.85 + 0.13);
    vec2 p = vec2(x * 2.0, 1.0) * far + vec2(0.0, t * 0.10);
    float near = smoothstep(0.0, 0.75, roof);
    float net = web(p * 1.05, t);
    float fine = web(p * 2.3 + 31.0, t * 1.2);
    float light = pow(net, 3.2) * 1.5 + pow(fine, 4.0) * 0.6 * near;
    float patches = 0.35 + 0.9 * noise(vec2(x * 1.1 - t * 0.05, t * 0.09));
    col += vec3(0.50, 0.78, 1.0) * light * near * near * patches * breath;
    col += vec3(0.16, 0.30, 0.42) * roof * roof * (0.6 + 0.4 * breath);
  }

  // Haces de luz que bajan y se cruzan despacio.
  vec2 from = vec2(x + 0.12 * uAspect, down + 0.42);
  float angle = from.x / from.y;
  float beams = smoothstep(0.42, 0.95, noise(vec2(angle * 5.5 + t * 0.045, t * 0.07)))
    + 0.6 * smoothstep(0.45, 1.0, noise(vec2(angle * 12.0 - t * 0.07, t * 0.10 + 9.0)));
  beams *= exp(-down * 2.1) * smoothstep(1.6, 0.2, abs(angle)) * breath;
  col += vec3(0.30, 0.52, 0.85) * beams * 0.62;

  // La ballena: la cola lleva la onda y la cabeza casi no se mueve.
  vec2 w = (uv - uRect.xy) / uRect.zw;
  if (uWhaleOn > 0.0 && w.x > 0.0 && w.x < 1.0 && w.y > -0.3 && w.y < 1.3) {
    float tail = w.x * w.x;
    float start = smoothstep(0.0, 1.0, uWhaleOn);
    w.y -= start * ((0.012 + 0.075 * tail * w.x) * sin(t * 0.85 - w.x * 2.4) + 0.014 * sin(t * 0.42));
    vec4 whale = texture2D(uWhale, w);
    if (whale.a > 0.004 && w.y > 0.0 && w.y < 1.0) {
      vec3 skin = whale.rgb;
      // Luz del agua sobre el lomo, y un poco de azul en la distancia.
      float above = smoothstep(0.15, 0.95, w.y + 0.35 * w.x);
      float ripple = pow(web(vec2(w.x * 6.0, w.y * 3.2) + 3.0, t * 1.1), 3.0);
      skin += vec3(0.30, 0.48, 0.66) * ripple * above * breath * start * 0.3; // apenas: es una silueta
      skin = mix(skin, col, 0.07) + vec3(0.30, 0.52, 0.85) * beams * 0.22;
      col = mix(col, skin, whale.a);
    }
  }

  col *= 1.0 - 0.22 * smoothstep(0.55, 1.25, length(vec2(uv.x - 0.5, uv.y - 0.6) * vec2(1.25, 1.0)));
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 170.0; // sin bandas en el degradado
  gl_FragColor = vec4(col, 1.0);
}`;

/** image: <img> de la ballena en la página; se dibuja encima, en el mismo sitio, y ella se retira. */
export function createBackdrop(renderer, image) {
  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uWhaleOn: { value: 0 },
    uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uWhale: { value: null },
  };
  const pass = createPass(shader, uniforms);
  let texture = null;
  return {
    compile: () => compilePass(renderer, pass, null),
    render(dt) {
      if (!texture && image.complete && image.naturalWidth) {
        texture = new THREE.Texture(image);
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        uniforms.uWhale.value = texture;
        document.body.classList.add('swims');
      }
      uniforms.uTime.value += dt;
      uniforms.uAspect.value = innerWidth / innerHeight;
      if (texture) uniforms.uWhaleOn.value = Math.min(1, uniforms.uWhaleOn.value + Math.max(dt, 0.001) / 3);
      const box = image.getBoundingClientRect();
      uniforms.uRect.value.set(box.left / innerWidth, 1 - box.bottom / innerHeight, box.width / innerWidth, box.height / innerHeight);
      runPass(renderer, pass, null);
    },
    /** Al empezar a jugar ya no hace falta: libera la imagen de la memoria gráfica. */
    dispose() {
      texture?.dispose();
      pass.dispose();
    },
  };
}
