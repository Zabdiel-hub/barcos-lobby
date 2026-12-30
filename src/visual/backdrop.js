// Fondo de la pantalla de inicio: dos escenas que se turnan. El mar azul rey con la ballena nadando
// bajo la luz de la superficie, y el cielo del amanecer con el pelícano volando entre nubes y viento.
// Usa los mismos gráficos del juego (en iPhone solo puede haber unos abiertos). Las burbujas y la
// ballena quieta que se ve durante la carga son de index.html.
import * as THREE from '../three.js';
import { compilePass, createPass, runPass } from './pass.js';

const STAY = 16; // s que se queda cada escena
const FADE = 3;   // s que tarda en pasar a la otra

const shader = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uWhaleOn;
uniform vec4 uRect;      // ballena: izquierda, abajo, ancho y alto, 0..1 de la pantalla
uniform sampler2D uWhale;
uniform float uSky;       // 0 = mar, 1 = cielo
uniform vec4 uBirdRect;
uniform sampler2D uBird;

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

vec3 sea(vec2 uv) {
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

  return col * (1.0 - 0.22 * smoothstep(0.55, 1.25, length(vec2(uv.x - 0.5, uv.y - 0.6) * vec2(1.25, 1.0))));
}

float puffs(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += noise(p) * size;
    p = mat2(1.62, 1.18, -1.18, 1.62) * p + 5.3;
    size *= 0.5;
  }
  return sum;
}
// Una capa de nubes: cuánto tapa (x) y cuánta luz recibe (y).
vec2 clouds(vec2 p, float cover) {
  p += (noise(p * 0.8 + 11.0) - 0.5) * 0.7;
  float body = puffs(p);
  float lit = body - puffs(p + vec2(0.16, 0.24)); // el sol está arriba a la derecha
  return vec2(smoothstep(cover, cover + 0.26, body), clamp(0.55 + lit * 3.2, 0.0, 1.0));
}

vec3 sky(vec2 uv) {
  float x = (uv.x - 0.5) * uAspect;
  float t = uTime;

  // Amanecer: celeste suave arriba, crema en el centro y durazno abajo.
  vec3 col = mix(vec3(0.985, 0.700, 0.470), vec3(0.995, 0.890, 0.720), smoothstep(-0.05, 0.48, uv.y));
  col = mix(col, vec3(0.560, 0.800, 0.870), smoothstep(0.42, 1.12, uv.y));
  vec2 sun = vec2(x - 0.34 * uAspect, uv.y - 0.86);
  col += vec3(0.30, 0.20, 0.08) * exp(-dot(sun, sun) * 3.2) * (0.85 + 0.15 * sin(t * 0.25));

  // Nubes lejanas, y otras más cercanas que pasan más deprisa.
  vec2 far = clouds(vec2(x * 1.5 + t * 0.022, uv.y * 4.2 + 2.0), 0.50);
  col = mix(col, mix(vec3(0.960, 0.735, 0.590), vec3(1.0, 0.955, 0.870), far.y), far.x * 0.75);
  vec2 close = clouds(vec2(x * 1.05 + t * 0.055 + 40.0, uv.y * 2.5 - t * 0.006), 0.45 + 0.10 * uv.y);
  col = mix(col, mix(vec3(0.930, 0.640, 0.500), vec3(1.0, 0.975, 0.920), close.y), close.x * smoothstep(0.95, 0.20, uv.y));

  // Ráfagas de viento: trazos finos y curvos que cruzan hacia atrás y se deshacen.
  float wind = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float turn = t * (0.085 + 0.018 * fract(k * 0.37)) + k * 0.381;
    float seed = hash(vec2(k, floor(turn)));
    float go = fract(turn);
    float head = mix(-0.62, 0.95, go) * uAspect;
    float reach = (0.20 + 0.22 * seed) * max(uAspect, 0.9);
    float back = (head - x) / reach;
    if (back > 0.0 && back < 1.0) {
      float y = 0.10 + 0.82 * fract(seed * 7.3 + k * 0.29) + 0.020 * sin(x * 3.4 + k * 2.0 + t * 0.3) + 0.012 * sin(x * 7.0 - k);
      float thick = 0.0010 + 0.0014 * sin(back * 3.14159);
      wind += smoothstep(thick + 0.0016, thick, abs(uv.y - y)) * sin(back * 3.14159) * sin(go * 3.14159);
    }
  }
  col = mix(col, vec3(1.0, 0.995, 0.965), min(wind, 1.0) * 0.75);

  // El pelícano planea y mueve las alas: las puntas suben y bajan, el cuerpo apenas.
  vec2 w = (uv - uBirdRect.xy) / uBirdRect.zw;
  if (w.x > -0.1 && w.x < 1.1 && w.y > -0.3 && w.y < 1.3) {
    float beat = sin(t * 1.15) + 0.28 * sin(t * 2.3 + 0.7);
    vec2 c = w - vec2(0.45, 0.40);
    float tilt = 0.022 * sin(t * 0.47);
    float shape = uBirdRect.z * uAspect / uBirdRect.w;
    w = vec2(0.45, 0.40) + vec2(c.x + c.y * tilt / shape, c.y - c.x * tilt * shape);
    w.y -= 0.016 * sin(t * 0.62) - 0.007 * beat;
    float right = max(0.0, w.x - 0.50) / 0.5 * smoothstep(0.26, 0.50, w.y);
    float left = max(0.0, 0.42 - w.x) / 0.42 * smoothstep(0.44, 0.30, w.y);
    float wing = right * right + left * left;
    w.y -= 0.050 * beat * wing;
    w.x += 0.012 * beat * (right * right - left * left);
    if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) {
      vec4 bird = texture2D(uBird, w);
      col = mix(col, mix(bird.rgb, col, 0.03), bird.a);
    }
  }
  return col;
}

void main() {
  vec3 col = vec3(0.0);
  if (uSky < 1.0) col = sea(vUv);
  if (uSky > 0.0) col = mix(col, sky(vUv), uSky);
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 170.0; // sin bandas en el degradado
  gl_FragColor = vec4(col, 1.0);
}`;

function load(image) {
  const texture = new THREE.Texture(image);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function place(rect, image) {
  const box = image.getBoundingClientRect();
  rect.set(box.left / innerWidth, 1 - box.bottom / innerHeight, box.width / innerWidth, box.height / innerHeight);
}

/** image y bird: los <img> de la ballena y del pelícano; se dibujan encima, en el mismo sitio, y ellos se retiran. */
export function createBackdrop(renderer, image, bird) {
  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uWhaleOn: { value: 0 },
    uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uWhale: { value: null },
    uSky: { value: 0 },
    uBirdRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uBird: { value: null },
  };
  const pass = createPass(shader, uniforms);
  let texture = null;
  let birdTexture = null;
  let clock = 0;
  let aloft = false; // toca el cielo
  return {
    compile: () => compilePass(renderer, pass, null),
    render(dt) {
      if (!texture && image.complete && image.naturalWidth) {
        texture = load(image);
        uniforms.uWhale.value = texture;
        document.body.classList.add('swims');
        bird.src = bird.dataset.src; // el pelícano se pide después, para no retrasar la carga
      }
      if (!birdTexture && bird.complete && bird.naturalWidth) {
        birdTexture = load(bird);
        uniforms.uBird.value = birdTexture;
        renderer.initTexture(birdTexture);
      }
      clock += dt;
      if (birdTexture && clock > STAY) {
        clock = 0;
        aloft = !aloft;
        document.body.classList.toggle('aloft', aloft);
      }
      uniforms.uTime.value += dt;
      uniforms.uAspect.value = innerWidth / innerHeight;
      if (texture) uniforms.uWhaleOn.value = Math.min(1, uniforms.uWhaleOn.value + Math.max(dt, 0.001) / 3);
      const gone = Math.min(1, clock / FADE);
      const eased = gone * gone * (3 - 2 * gone);
      uniforms.uSky.value = aloft ? eased : birdTexture && uniforms.uSky.value > 0 ? 1 - eased : 0;
      place(uniforms.uRect.value, image);
      place(uniforms.uBirdRect.value, bird);
      runPass(renderer, pass, null);
    },
    /** Al empezar a jugar ya no hace falta: libera la imagen de la memoria gráfica. */
    dispose() {
      texture?.dispose();
      birdTexture?.dispose();
      document.body.classList.remove('aloft');
      pass.dispose();
    },
  };
}
