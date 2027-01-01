// Fondo de la pantalla de inicio: tres escenas que se turnan. El mar azul rey con la ballena nadando
// bajo la luz de la superficie, el cielo del amanecer con el pelícano volando entre nubes y viento, y el
// agua turquesa con el pez vela y un cardumen que pasa.
// Usa los mismos gráficos del juego (en iPhone solo puede haber unos abiertos). Las burbujas y la
// ballena quieta que se ve durante la carga son de index.html.
import * as THREE from '../three.js';
import { compilePass, createPass, runPass } from './pass.js';

const STAY = 16; // s que se queda cada escena
const SWAP = 1;   // s en los que se retira la imagen de la carga (style.css)
const FADE = 3;   // s que tarda en pasar a la otra

const shader = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uWhaleOn;
uniform vec4 uRect;      // ballena: izquierda, abajo, ancho y alto, 0..1 de la pantalla
uniform sampler2D uWhale;
uniform float uFrom;      // escena que se va: 0 mar, 1 cielo, 2 turquesa
uniform float uTo;        // escena que llega
uniform float uMix;
uniform vec4 uFishRect;
uniform sampler2D uFish;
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

// Un cardumen de pececillos que nadan hacia la izquierda: 1 donde hay pez.
float school(vec2 p, float size, vec2 center, float spread, float seed) {
  vec2 q = p / size;
  q.y += 0.35 * sin(q.x * 0.35 + uTime * 0.9 + seed);
  vec2 cell = floor(q);
  float r = hash(cell + seed);
  vec2 mid = (cell + 0.5) * size - center;
  float inside = length(mid / vec2(spread * 1.7, spread * 0.62)) + 0.45 * noise(cell * 0.5 + seed);
  if (inside > 1.0 || r < 0.18) return 0.0;
  vec2 f = fract(q) - 0.5 - (vec2(r, hash(cell + seed + 3.7)) - 0.5) * vec2(0.24, 0.42);
  float wag = 0.05 * sin(uTime * 9.0 + r * 40.0) * smoothstep(-0.1, 0.3, f.x);
  f.y += wag;
  float body = length(vec2((f.x + 0.05) / 0.25, f.y / 0.075)) - 1.0;
  float tail = max(abs(f.y) - (f.x - 0.13) * 0.62, max(0.13 - f.x, f.x - 0.31)) * 9.0;
  return smoothstep(0.22, -0.12, min(body, tail)) * smoothstep(1.0, 0.8, inside);
}

vec3 shallows(vec2 uv) {
  float x = (uv.x - 0.5) * uAspect;
  float down = 1.0 - uv.y;
  float t = uTime;

  // Turquesa: casi menta junto a la superficie, más hondo abajo.
  vec3 col = mix(vec3(0.735, 0.965, 0.900), vec3(0.420, 0.850, 0.815), smoothstep(0.0, 0.50, down));
  col = mix(col, vec3(0.125, 0.600, 0.620), smoothstep(0.42, 1.12, down));

  // Red de luz de agua poco profunda, más marcada arriba, y haces anchos.
  float net = web(vec2(x * 2.1, uv.y * 3.4 / (0.45 + 0.75 * down)) + 5.0, t * 0.9);
  col += vec3(0.30, 0.26, 0.20) * pow(net, 3.6) * smoothstep(0.75, 0.0, down);
  float angle = (x - 0.25 * uAspect) / (down + 0.55);
  float beams = smoothstep(0.38, 0.95, noise(vec2(angle * 4.6 - t * 0.05, t * 0.08 + 21.0)));
  col += vec3(0.26, 0.23, 0.17) * beams * exp(-down * 1.5);

  // Dos cardúmenes: uno lejano y pálido, otro más cercano. Cruzan, salen y vuelven a pasar.
  float wide = uAspect + 1.7;
  float go = t * 0.026 * wide;
  float far = school(vec2(x + go, uv.y), 0.026, vec2(0.5 * wide - fract(t * 0.026 + 0.42) * wide + go, 0.60 + 0.02 * sin(t * 0.3)), 0.22, 2.0);
  col = mix(col, vec3(0.270, 0.690, 0.690), far * 0.55);
  go = t * 0.044 * wide;
  float near = school(vec2(x + go, uv.y), 0.044, vec2(0.5 * wide - fract(t * 0.044 + 0.30) * wide + go, 0.41 + 0.02 * sin(t * 0.4)), 0.27, 9.0);
  col = mix(col, vec3(0.060, 0.440, 0.460), near * 0.62);

  // Motas de luz que suben despacio.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 q = vec2(x + 0.02 * sin(t * 0.5 + uv.y * 9.0), uv.y - t * (0.016 + 0.012 * k)) * (9.0 - 3.0 * k) + k * 17.0;
    vec2 cell = floor(q);
    float r = hash(cell);
    vec2 f = fract(q) - 0.2 - 0.6 * vec2(r, hash(cell + 5.1));
    col += vec3(0.30, 0.24, 0.18) * smoothstep(0.045 + 0.035 * r, 0.0, length(f)) * step(0.45, r) * (0.55 + 0.45 * sin(t * 1.3 + r * 50.0));
  }

  // El pez vela: la cola abanica, la vela ondea y las aletas del vientre se mecen.
  vec2 w = (uv - uFishRect.xy) / uFishRect.zw;
  if (w.x > -0.1 && w.x < 1.1 && w.y > -0.3 && w.y < 1.3) {
    float shape = uFishRect.z * uAspect / uFishRect.w;
    vec2 c = w - vec2(0.42, 0.50);
    float tilt = 0.020 * sin(t * 0.55 + 1.0);
    w = vec2(0.42, 0.50) + vec2(c.x + c.y * tilt / shape, c.y - c.x * tilt * shape);
    w += vec2(0.008 * sin(t * 0.7), -0.016 * sin(t * 0.9));
    float tail = smoothstep(0.60, 1.0, w.x);
    w.y -= 0.030 * tail * sin(t * 2.1 - w.x * 3.0) + 0.006 * sin(t * 2.1 - w.x * 5.0);
    w.x = w.x + (w.x - 0.80) * 0.11 * smoothstep(0.80, 0.90, w.x) * (0.5 + 0.5 * sin(t * 2.1 + 0.6));
    float sail = smoothstep(0.70, 1.0, w.y) * smoothstep(0.26, 0.40, w.x) * smoothstep(0.86, 0.70, w.x);
    w.x += sail * 0.010 * sin(t * 1.7 + w.x * 14.0);
    w.y += sail * 0.014 * sin(t * 1.7 + w.x * 11.0);
    float fins = smoothstep(0.42, 0.02, w.y) * smoothstep(0.50, 0.44, w.x);
    w.x += fins * 0.022 * sin(t * 1.4 + w.y * 3.0);
    if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) {
      vec4 fish = texture2D(uFish, w);
      vec3 skin = fish.rgb + vec3(0.10, 0.20, 0.18) * pow(net, 3.6) * smoothstep(0.35, 1.0, w.y) * 0.5;
      col = mix(col, mix(skin, col, 0.04), fish.a);
    }
  }
  return col;
}

vec3 scene(float which) {
  if (which < 0.5) return sea(vUv);
  if (which < 1.5) return sky(vUv);
  return shallows(vUv);
}

void main() {
  vec3 col = scene(uTo);
  if (uMix < 1.0) col = mix(scene(uFrom), col, uMix);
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

/** images: los <img> de la ballena, el pelícano y el pez vela; se dibujan encima, en el mismo sitio, y ellos se retiran. */
export function createBackdrop(renderer, images) {
  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uWhaleOn: { value: 0 },
    uFrom: { value: 0 },
    uTo: { value: 0 },
    uMix: { value: 1 },
  };
  // look: clase de <body> que cambia los colores del texto (style.css)
  const scenes = [['Whale', ''], ['Bird', 'aloft'], ['Fish', 'shallows']].map(([name, look], i) => {
    const map = uniforms[`u${name}`] = { value: null };
    const rect = uniforms[name === 'Whale' ? 'uRect' : `u${name}Rect`] = { value: new THREE.Vector4(0, 0, 1, 1) };
    return { image: images[i], look, map, rect };
  });
  const pass = createPass(shader, uniforms);
  let clock = 0;
  let drawn = 0; // fotogramas con la ballena ya puesta
  let waited = 0; // s esperando su imagen
  let now = 0; // escena que toca

  /** Sube la imagen de una escena en cuanto llega, y entonces pide la siguiente: así no retrasan la carga. */
  function prepare() {
    const i = scenes.findIndex((s) => !s.map.value);
    if (i < 0) return;
    const { image, map } = scenes[i];
    if (!image.complete || !image.naturalWidth) return;
    map.value = load(image);
    renderer.initTexture(map.value);
    const next = scenes[i + 1]?.image;
    if (next) next.src = next.dataset.src;
  }

  function turn() {
    const next = (now + 1) % scenes.length;
    if (!scenes[next].map.value) return;
    clock = 0;
    uniforms.uFrom.value = now;
    uniforms.uTo.value = next;
    now = next;
    for (const { look } of scenes) if (look) document.body.classList.toggle(look, look === scenes[now].look);
  }

  return {
    compile: () => compilePass(renderer, pass, null),
    /** Devuelve true cuando el fondo ya se puede enseñar. */
    render(dt) {
      prepare();
      if (scenes[0].map.value) drawn++; else waited += dt;
      const shown = drawn > 2 || waited > 4; // si la imagen no llega, se abre sin ella
      clock += dt;
      if (clock > STAY) turn();
      const gone = Math.min(1, clock / FADE);
      uniforms.uMix.value = uniforms.uFrom.value === uniforms.uTo.value ? 1 : gone * gone * (3 - 2 * gone);
      uniforms.uTime.value += dt;
      uniforms.uAspect.value = innerWidth / innerHeight;
      // Quieta mientras se retira la imagen de la carga, que está encima; luego empieza a nadar poco a poco.
      if (scenes[0].map.value) uniforms.uWhaleOn.value = clock < SWAP && now === 0 && uniforms.uWhaleOn.value < 0.01 ? 0.001 : Math.min(1, uniforms.uWhaleOn.value + dt / 3);
      for (const { rect, image } of scenes) place(rect.value, image);
      runPass(renderer, pass, null);
      return shown;
    },
    /** Al empezar a jugar ya no hace falta: libera las imágenes de la memoria gráfica. */
    dispose() {
      for (const { map, look } of scenes) {
        map.value?.dispose();
        if (look) document.body.classList.remove(look);
      }
      pass.dispose();
    },
  };
}
