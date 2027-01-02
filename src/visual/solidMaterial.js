// Material de los objetos sólidos: madera vista, madera pintada y gastada, lona,
// cabo y plástico. El desgaste es procedural; el brillo, por microfacetas (GGX).
import * as THREE from '../three.js';
import { CANOPY } from './canopy.js';
import { MATERIAL } from './settings.js';
import { COMMON_GLSL, color } from './shared.js';

export const KIND = { paint: 0, wood: 1, cloth: 2, rope: 3, plastic: 4, skin: 5, shirt: 6, cork: 7, gloss: 8, fish: 9, metal: 10, hide: 11,
  // Solo con TOWN: los objetos del mapa.
  zinc: 12, window: 13, concrete: 14, asphalt: 15, lamp: 16, model: 17, board: 18, rock: 20, // la roca lleva en aDecal: guano, musgo
  feather: 19 }; // solo con BIRD: el pelícano

/** Qué dibuja la pasada actual: 0 = todo, 1 = reflejo (sobre el agua), 2 = parte sumergida. */
export const passMode = { value: 0 };

// vKind y vSeed son iguales en los tres vértices de cada triángulo. No usar «flat»: en iOS 17 y 18
// corta los gráficos de todo Safari en iPhone con chip A12-A14 (bugs.webkit.org 286297).
const vertexShader = /* glsl */ `
attribute vec3 color;
attribute vec4 aSurface; // x = oclusión, y = translucidez, z = franja crema, w = ondeo
attribute vec2 aKind;    // x = KIND, y = eje de la veta (0 x, 1 y, 2 z)
attribute vec2 aDecal;
varying vec3 vColor;
varying vec4 vSurface;
varying vec2 vDecal;
varying vec3 vNormalW;
varying vec3 vNormalL;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vKind;
varying float vSeed;
#ifdef BIRD
  uniform vec4 uHead;    // giro, cabeceo, pico abierto, párpado
  uniform float uBreath;
  vec2 turn(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }
#endif
#ifdef RIGGED
  #include <skinning_pars_vertex>
#endif
#ifdef FISH
  uniform vec4 uGasp; // comisura y altura de la boca, boca y agallas abiertas
#endif
#ifdef GULL
  attribute vec4 aFlight; // radio, altura, fase, velocidad
  vec2 hinge(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }
#endif
#ifdef OUTLINE
  uniform vec2 uOutline; // px, grosor máximo en el mundo
#endif
#ifdef OUTLINE
  uniform vec4 uShadeTune;
#endif
${COMMON_GLSL}

void main() {
  vec3 p = position;
  vec3 n = normal;
  #if defined(BIRD)
    if (aDecal.x < -1.5 && aDecal.x > -2.5) { // la mandíbula gira en la comisura
      p.yz = turn(p.yz - vec2(0.945, 0.24), -uHead.z * aSurface.z) + vec2(0.945, 0.24);
    } else {
      p.x *= 1.0 + 0.035 * uBreath * max(aSurface.z, 0.0);
      p.y += 0.012 * uBreath * max(aSurface.z, 0.0);
    }
    p.y += 0.008 * uBreath * aSurface.w;
    p.zy = turn(p.zy - vec2(0.14, 0.86), uHead.y * aSurface.w) + vec2(0.14, 0.86);
    n.zy = turn(n.zy, uHead.y * aSurface.w);
    p.zx = turn(p.zx - vec2(0.12, 0.0), uHead.x * aSurface.w) + vec2(0.12, 0.0); // cada altura del cuello, su parte
    n.zx = turn(n.zx, uHead.x * aSurface.w);
  #elif defined(RIGGED)
    float gape = 0.0;
    #ifdef FISH
      if (uGasp.z + uGasp.w > 0.0 && aDecal.y < 0.5) { // solo el cuerpo, no las aletas
        float s = 0.5 - position.z;
        float inside = ramp(uGasp.x, uGasp.x * 0.35, s);
        float low = -uGasp.y - position.y;
        p.y -= uGasp.z * 0.02 * inside * ramp(-0.004, 0.012, low);
        gape = uGasp.z * inside * exp(-low * low / 0.00006);
        float g = (s - uGasp.x - 0.1) / 0.04;
        p.x *= 1.0 + 0.16 * uGasp.w * exp(-g * g);
      }
    #endif
    #include <skinbase_vertex>
    #ifdef SUPPLE // caras que hablan: hasta cuatro huesos por punto
      mat4 bones = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix;
    #else
    mat4 bones = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY) * bindMatrix;
    #endif
    p = (bones * vec4(p, 1.0)).xyz;
    n = mat3(bones) * n;
  #elif defined(GULL)
    // Alas con hombro y muñeca: baten a ratos y planean el resto. El cuerpo sube cuando el ala baja.
    float beat = ramp(0.1, 0.5, sin(uTime * 0.5 + aFlight.z * 30.0));
    float swing = uTime * 7.5 + aFlight.z * 50.0;
    float side = p.x < 0.0 ? -1.0 : 1.0;
    float inner = 0.1 + beat * 0.62 * sin(swing);
    float outer = -0.2 + beat * (0.55 * sin(swing - 1.1) - 0.1);
    float hand = ramp(0.36, 0.5, abs(p.x)) * aSurface.w;
    vec2 q = vec2(abs(p.x), p.y);
    vec2 m = vec2(n.x * side, n.y);
    q = hinge(q - vec2(0.42, 0.03), outer * hand) + vec2(0.42, 0.03);
    m = hinge(m, outer * hand);
    q = hinge(q - vec2(0.05, 0.03), inner * aSurface.w) + vec2(0.05, 0.03);
    m = hinge(m, inner * aSurface.w);
    if (aSurface.w > 0.0) { p.xy = vec2(q.x * side, q.y); n.xy = vec2(m.x * side, m.y); }
    p.y -= 0.035 * beat * sin(swing);
    float t = uTime * aFlight.w + aFlight.z * 6.2832;
    float r = aFlight.x * (1.0 + 0.25 * sin(t * 0.37 + aFlight.z * 9.0));
    vec3 forward = vec3(-sin(t), 0.0, cos(t)) * sign(aFlight.w);
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - vec3(cos(t), 0.0, sin(t)) * 0.4); // se inclina en la curva
    mat3 frame = mat3(normalize(cross(up, forward)), up, forward);
    n = frame * n;
    p = frame * p * (0.34 + 0.1 * aFlight.z) + vec3(cos(t) * r, aFlight.y * (1.0 + 0.16 * sin(t * 0.61 + aFlight.z * 20.0)), sin(t) * r);
  #else
  p.x += aSurface.w * sin(uTime * 5.0 + p.z * 22.0) * 0.022; // bandera
  #endif
  vec4 local = vec4(p, 1.0);
  vSeed = 0.0;
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
    vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.371, 0.713)));
  #endif
  vec4 world = modelMatrix * local;
  #ifdef FLOATING
    vec3 w = waves(instanceMatrix[3].xz);
    world.y += w.x + dot(world.xz - instanceMatrix[3].xz, w.yz) * 2.0;
  #endif
  vWorld = world.xyz;
  #if defined(BIRD) || defined(RIGGED) || defined(GULL)
    vLocal = position; // la textura no resbala al doblar la muñeca
  #else
  vLocal = p;
  #endif
  vNormalL = normal;
  vNormalW = mat3(modelMatrix) * n;
  vColor = color;
  #if defined(FISH) && defined(RIGGED)
    vColor *= 1.0 - 0.8 * gape;
  #endif
  vSurface = aSurface;
  vDecal = aDecal;
  vKind = aKind;
  #ifdef OUTLINE
    vec3 eye = cameraPosition - world.xyz;
    world.xyz += normalize(vNormalW) * min(uOutline.x * uShadeTune.w * length(eye), uOutline.y)
      #ifdef PERSON
        * (1.0 - 1.4 * step(0.5, aSurface.w)) // el pelo, sin contorno: se lo comería
      #endif
    ;
    #ifdef INSET
      world.xyz -= normalize(eye) * INSET; // más atrás: en los pliegues poco hondos no asoma tinta suelta
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
varying vec3 vColor;
varying vec4 vSurface;
varying vec2 vDecal;
varying vec3 vNormalW;
varying vec3 vNormalL;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vKind;
varying float vSeed;
uniform int uPass;
uniform float uAbsorption;
#ifdef FISH
  uniform sampler2D uSkin; // atlas pintado en fishing/view/fish.js
  uniform vec2 uFish;      // plata, escamas por talla
#endif
#ifdef BIRD
  uniform vec4 uHead;
#endif
#ifdef SHADED
  uniform sampler2D uShade;
  uniform mat4 uShadeMatrix;
  uniform vec4 uShadeTune;
#endif
#ifdef PERSON
  uniform vec2 uCover; // sol que le llega (bajo el toldo, poco), escala
#endif
#ifdef TOWN
  uniform sampler2D uMap; // textura de un modelo .glb
#endif
#ifdef TACKLE
  uniform sampler2D uFinish; // pintura de la caña: src/rods/finish.js
  uniform float uShine;      // 0 pintura, 1 metalizado bajo el barniz
#endif
#ifdef BOAT
  uniform sampler2D uDecals;
  uniform float uSkinned; // 1: lleva una skin
  uniform mat3 uBoatRotation;
#endif
${COMMON_GLSL}

// Relieve a partir de una altura en metros, sin tangentes (Mikkelsen).
vec3 bump(vec3 n, float height) {
  vec3 dx = dFdx(vWorld);
  vec3 dy = dFdy(vWorld);
  vec3 r1 = cross(dy, n);
  vec3 r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(max(abs(det), 1e-9) * n - g);
}

#ifdef SHADED
#ifdef TALKER
// Sombra de estudio: nítida donde toca y más difusa cuanto más lejos está lo que la da. turn cambia en cada píxel.
float softShadow(vec3 p, vec3 n) {
  vec3 q = (uShadeMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (min(q.x, q.y) < 0.03 || max(q.x, q.y) > 0.97 || q.z > 1.0) return 1.0;
  // Inclinación de la propia superficie vista desde la luz: así no se da sombra a sí misma.
  mat3 m = mat3(uShadeMatrix);
  vec3 size2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  vec3 f = (m * n) / size2;
  vec2 slope = clamp(-f.xy / (abs(f.z) < 1e-3 ? 1e-3 : f.z), -1.6, 1.6);
  float texel = 1.0 / uShadeTune.x;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  vec2 d = vec2(cos(turn), sin(turn));
  const mat2 GOLDEN = mat2(-0.73737, 0.67549, -0.67549, -0.73737);
  float near = 0.0;
  float hits = 0.0;
  vec2 e = d;
  for (int i = 0; i < 6; i++) {
    vec2 o = e * sqrt((float(i) + 0.5) / 6.0) * 13.0 * texel;
    float z = textureLod(uShade, q.xy + o, 0.0).r;
    float ref = q.z + dot(slope, o) - 0.0012;
    if (z < ref) { near += ref - z; hits += 1.0; }
    e = GOLDEN * e;
  }
  if (hits < 0.5) return 1.0;
  float wide = clamp(near / hits * 190.0, 1.6, 15.0) * texel;
  float sum = 0.0;
  for (int i = 0; i < 14; i++) {
    vec2 o = d * sqrt((float(i) + 0.5) / 14.0) * wide;
    sum += clamp((textureLod(uShade, q.xy + o, 0.0).r - (q.z + dot(slope, o) - 0.0014)) * 1600.0 + 1.0, 0.0, 1.0);
    d = GOLDEN * d;
  }
  return mix(1.0, sum / 14.0, uShadeTune.y);
}
#else
// Sombra suave de los seres vivos: media de 16 lecturas con pesos, sin escalones.
float softShadow(vec3 p) {
  vec3 q = (uShadeMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (min(q.x, q.y) < 0.02 || max(q.x, q.y) > 0.98 || q.z > 1.0) return 1.0;
  vec2 t = q.xy * uShadeTune.x - 0.5;
  vec2 f = fract(t);
  ivec2 b = ivec2(floor(t));
  float sum = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    float w = (x < 0 ? 1.0 - f.x : x > 1 ? f.x : 1.0) * (y < 0 ? 1.0 - f.y : y > 1 ? f.y : 1.0);
    sum += w * step(q.z - 0.0012, texelFetch(uShade, b + ivec2(x, y), 0).r);
  }
  return mix(1.0, sum / 9.0, uShadeTune.y);
}
#endif
#endif

void main() {
  #ifdef OUTLINE
    // Contorno: tinta oscura del color de la pieza, nunca negro puro.
    gl_FragColor = vec4((vColor * 0.1 + 0.006) * (uAmbient + uSunColor * 0.12), 1.0);
    return;
  #else
  if (uPass == 3) { gl_FragColor = vec4(1.0); return; } // mapa de sombra: solo profundidad
  if (uPass == 1 && vWorld.y < -0.02) discard;
  if (uPass == 2 && vWorld.y > 0.05) discard;

  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 a = abs(vNormalL);
  vec3 q = vLocal;
  int kind = int(vKind.x + 0.5);
  // Coordenadas a lo largo y a través de la veta.
  vec2 g = vKind.y < 0.5 ? vec2(q.x, a.y > a.z ? q.z : q.y)
    : vKind.y < 1.5 ? vec2(q.y, a.x > a.z ? q.z : q.x)
    : vec2(q.z, a.y > a.x ? q.x : q.y);
  g += vSeed * 7.3;

  vec4 broad = texture(uNoise, g * vec2(0.9, 1.3) + 0.21);
  vec4 mid = texture(uNoise, g * 2.7 + 0.63);
  float grain = texture(uNoise, g * vec2(0.55, 2.1)).a;
  float fiber = texture(uNoise, g * vec2(1.6, 6.5) + 0.4).a;

  // El relieve más fino que un píxel solo daría puntitos: se apaga con la distancia.
  float pixel = length(fwidth(q));
  float detail = ramp(0.007, 0.002, pixel);

  vec3 albedo = vColor;
  float rough = 0.85;
  float height = 0.0;
  float f0 = 0.04; // reflejo de frente
  #ifdef TACKLE
    if (vDecal.x >= 0.0) albedo = texture(uFinish, vDecal).rgb;
  #endif
  float wear = ${MATERIAL.wear.toFixed(3)};
  #ifdef BOAT
    wear = mix(wear, 0.25, uSkinned); // pintura reciente: src/skins
  #endif

  // Madera: veta, fibras y grietas. Es también lo que aparece bajo la pintura saltada.
  float crack = ramp(0.3, 0.16, fiber * 0.65 + grain * 0.35);
  float timber = (0.62 + 0.55 * grain + 0.22 * (fiber - 0.5)) * (1.0 - 0.6 * crack);
  float timberHeight = (fiber * 0.0011 + grain * 0.0012 - crack * 0.0018) * detail;

  if (kind == ${KIND.wood}) {
    albedo *= timber;
    albedo = mix(albedo, vec3(dot(albedo, vec3(0.33))) * vec3(1.06, 1.0, 0.92), 0.35 * broad.g); // gris de sol y sal
    height = timberHeight;
  } else if (kind == ${KIND.paint}) {
    albedo = mix(albedo, ${color('hullCream')}, ramp(-0.006, 0.006, vSurface.z + (mid.b - 0.5) * 0.012));
    #ifdef BOAT
      if (vDecal.x >= 0.0) {
        vec4 decal = texture(uDecals, vDecal);
        if (decal.a < 0.5) discard;
        albedo = decal.rgb;
      }
    #endif
    // Brochazos leves, sol y chorretones que bajan de la borda.
    albedo *= 0.9 + 0.2 * broad.r;
    float streak = texture(uNoise, vec2(q.y * 0.6, (q.z + q.x) * 1.9)).a;
    albedo = mix(albedo, albedo * vec3(0.62, 0.52, 0.4), ramp(0.55, 0.85, streak) * ramp(0.75, 0.3, broad.b) * 0.5 * wear);
    // Desconchones: manchas pequeñas que siguen la veta.
    float chipField = mid.b * 0.5 + fiber * 0.32 + broad.g * 0.3;
    float chip = ramp(0.69, 0.71, chipField + (wear - 1.0) * 0.06);
    float edge = ramp(0.655, 0.69, chipField + (wear - 1.0) * 0.06) - chip;
    albedo = mix(albedo, ${color('bareWood')} * timber, chip);
    albedo *= 1.0 - 0.3 * edge;
    rough = mix(0.42 + 0.22 * broad.r, 0.9, chip);
    height = (-chip * 0.0016 + (1.0 - chip) * fiber * 0.0003) * detail + chip * timberHeight;
  } else if (kind == ${KIND.cloth}) {
    // Lona: arrugas tensas entre los postes, costuras y cercos de agua.
    float fold = texture(uNoise, vec2(q.x * 0.55, q.z * 1.5) + 0.1).r;
    float crease = texture(uNoise, vec2(q.x * 0.35 + q.z * 0.2, q.z * 1.2)).a;
    height = fold * 0.012 + crease * 0.0035 * detail;
    float seam = abs(fract(q.z / 0.27 + 0.33) - 0.5) * 0.27;
    float stitched = vSurface.w == 0.0 ? ramp(0.004 + pixel, 0.001, seam) : 0.0;
    height += stitched * 0.0025 * detail;
    albedo *= (0.88 + 0.2 * broad.r) * (1.0 - 0.22 * stitched);
    float stain = ramp(0.52, 0.72, texture(uNoise, q.xz * 0.8 + q.y * 0.3).g);
    albedo = mix(albedo, albedo * vec3(0.74, 0.66, 0.5), stain * 0.55 * wear);
    #ifdef BOAT
      if (vDecal.x >= 0.0) albedo = texture(uDecals, vDecal).rgb * (0.85 + 0.25 * broad.r);
    #endif
    rough = 0.92;
  } else if (kind == ${KIND.rope}) {
    float strand = sin((q.x + q.y * 1.7 + q.z) * 380.0) * detail;
    albedo *= 0.72 + 0.28 * strand + 0.35 * (mid.b - 0.5);
    height = strand * 0.0012;
    rough = 0.95;
  } else if (kind == ${KIND.skin}) {
    if (vDecal.y < -1.5) { // uña
      albedo *= 1.12 + 0.12 * mid.r;
      rough = 0.3;
      height = 0.0;
    } else {
      // Piel curtida: poros, retícula de pliegues finos, venas y rubor (vSurface.z).
      float grainA = texture(uNoise, vec2(q.y * 15.0, (q.x + q.z) * 15.0)).b;
      float grainB = texture(uNoise, vec2((q.x - q.z) * 21.0, q.y * 21.0) + 0.37).b;
      float pore = (grainA + grainB) * 0.5;
      vec4 patches = texture(uNoise, q.yz * 1.9 + q.x * 0.7);
      float vein = ramp(0.05, 0.0, abs(texture(uNoise, vec2(q.y * 1.3, (q.x + q.z) * 2.2) + 0.71).r - 0.5)) * ramp(0.25, 0.0, vSurface.z);
      float crease = 0.0;
      if (vDecal.y > 0.0) crease = ramp(0.15, 0.7, vDecal.y) * ramp(0.1, 1.0, 0.5 + 0.5 * cos(vDecal.x * 2900.0 + (grainA - 0.5) * 4.0));
      albedo *= (0.84 + 0.3 * patches.r) * (0.93 + 0.14 * pore) * (1.0 - 0.22 * crease);
      albedo = mix(albedo, albedo * vec3(1.13, 0.82, 0.76), clamp(vSurface.z, 0.0, 1.0) * 0.55);
      albedo = mix(albedo, albedo * vec3(0.82, 0.94, 1.0), vein * 0.5);
      float freckle = ramp(0.76, 0.83, texture(uNoise, q.xy * 3.1 + q.z * 2.0).b);
      albedo *= 1.0 - 0.14 * freckle;
      height = (pore * 0.00022 - crease * 0.00022) * ramp(0.0009, 0.0003, pixel) + vein * 0.0002;
      rough = 0.6 + 0.16 * patches.g;
      #ifdef TALKER // de cerca: poro más marcado, zonas grasas y rojeces
        vec4 blush = texture(uNoise, q.xy * 4.3 + q.z * 2.1);
        albedo *= mix(vec3(1.0), vec3(1.05, 0.95, 0.92), blush.r);
        height += (pore * 0.00022 + blush.a * 0.00016) * ramp(0.0016, 0.0005, pixel);
        rough = 0.43 + 0.2 * patches.g + 0.12 * (1.0 - pore);
      #endif
    }
  } else if (kind == ${KIND.shirt}) {
    // Camisa de algodón: trama fina, descolorida por el sol.
    float weave = sin(q.y * 2600.0) * sin((q.x + q.z) * 2600.0);
    albedo *= 0.8 + 0.35 * texture(uNoise, q.xy * 1.7 + q.z).r + 0.07 * weave * ramp(0.0006, 0.0002, pixel);
    height = texture(uNoise, q.yx * 2.1 + q.z).r * 0.004;
    rough = 0.95;
    #ifdef PERSON
      if (vSurface.w > 0.5) { // pelo: hebras finas con brillo
        float hair = texture(uNoise, vec2((q.x - q.z) * 26.0, q.y * 2.4)).a * 0.6 + texture(uNoise, vec2((q.x + q.z) * 47.0, q.y * 3.7)).a * 0.4;
        albedo = vColor * (0.55 + 0.95 * hair);
        height = hair * 0.0007;
        rough = 0.5;
      } else { // tela de verdad: hilo, sarga y desgaste suave, sin manchas
        vec4 worn = texture(uNoise, q.xy * 1.3 + q.z * 0.8);
        float thread = texture(uNoise, vec2(q.y * 21.0, (q.x + q.z) * 5.0)).b * 0.5 + texture(uNoise, vec2((q.x - q.z) * 21.0, q.y * 5.0) + 0.3).b * 0.5;
        albedo = vColor * (0.9 + 0.16 * worn.r) * (0.92 + 0.16 * thread) * (1.0 + 0.05 * weave * ramp(0.0006, 0.0002, pixel));
        if (vDecal.x > 0.5) albedo *= mix(vec3(1.0), vec3(0.42, 0.17, 0.13), ramp(0.62, 0.8, 0.5 + 0.5 * cos(vDecal.x * 6.2832)) * 0.85);
        height = texture(uNoise, q.yx * 2.4 + q.z * 1.3).r * 0.0045 + thread * 0.0005 * ramp(0.002, 0.0006, pixel);
        #ifdef TALKER // algodón lavado: arrugas finas, hilo irregular y tono gastado en lo que sobresale
          float crumple = texture(uNoise, vec2(q.x * 5.2 + q.z * 3.0, q.y * 2.6)).r * 0.6 + texture(uNoise, vec2(q.x * 3.0 - q.z * 5.0, q.y * 7.3) + 0.4).g * 0.4;
          float slub = texture(uNoise, vec2((q.x + q.z) * 2.2, q.y * 34.0)).a * 0.5 + texture(uNoise, vec2((q.x - q.z) * 34.0, q.y * 2.2) + 0.6).a * 0.5;
          albedo *= (0.9 + 0.2 * crumple) * (0.88 + 0.24 * slub);
          height += crumple * 0.0026 + slub * 0.00035 * ramp(0.0022, 0.0007, pixel);
        #endif
      }
    #endif
  } else if (kind == ${KIND.cork}) {
    // Corcho: anillos prensados de 2 cm, grano fino, poros pequeños y mugre donde se agarra.
    float ring = floor(q.y / 0.021);
    float turn = atan(q.x, q.z) * 0.95493; // vueltas enteras de ruido: sin costura
    vec2 cork = vec2(turn + ring * 0.37, q.y * 9.0);
    float pits = texture(uNoise, cork).b * 0.6 + texture(uNoise, cork * vec2(2.0, 2.3) + 0.4).b * 0.4;
    float joint = ramp(0.0009, 0.0002, abs(fract(q.y / 0.021 + 0.5) - 0.5) * 0.021);
    albedo *= 0.8 + 0.3 * texture(uNoise, vec2(turn, q.y * 5.0 + ring * 0.3)).r + 0.12 * (fract(ring * 0.618) - 0.5);
    albedo *= 1.0 - 0.4 * ramp(0.31, 0.22, pits) - 0.16 * joint;
    albedo = mix(albedo, albedo * vec3(0.62, 0.55, 0.5), ramp(0.09, 0.0, abs(q.y)) * 0.5);
    height = ramp(0.2, 0.31, pits) * 0.00016;
    rough = 0.78;
  } else if (kind == ${KIND.gloss}) {
    rough = 0.24 + 0.2 * mid.r;
    #ifdef TACKLE // barniz limpio
      rough = 0.17 + 0.07 * mid.r;
      f0 = mix(0.045, 0.42, uShine * step(0.0, vDecal.x) * step(vDecal.y, 0.25));
    #endif
  } else if (kind == ${KIND.metal}) {
    // Aluminio anodizado con roces: refleja el cielo en lugar de tener color propio.
    float scratch = texture(uNoise, vec2(q.y * 2.0, (q.x + q.z) * 26.0)).a;
    f0 = 0.62;
    albedo *= 0.32;
    rough = 0.2 + 0.16 * mid.r + 0.12 * ramp(0.6, 0.85, scratch);
  } else if (kind == ${KIND.hide}) {
    // Piel de animal grande, siempre mojada: manchas, rozaduras y surcos.
    albedo *= 0.72 + 0.4 * broad.r + 0.25 * (mid.g - 0.5);
    float scar = ramp(0.7, 0.85, texture(uNoise, g * vec2(1.3, 9.0) + 0.17).a);
    albedo = mix(albedo, albedo * 1.7 + 0.01, scar * 0.3 * step(-5.0, vDecal.x));
    // Cocodrilo: escamas en hileras, con la piel oscura entre ellas.
    if (vDecal.x < -5.0) {
      // Redondeadas, desiguales y algo torcidas: grandes en el lomo, menudas en patas y garganta.
      vec2 s = vec2(q.z, a.y > a.x ? q.x : q.y) * mix(210.0, 130.0, ramp(-0.01, 0.015, q.y));
      s += (vec2(mid.r, mid.g) - 0.5) * 1.6;
      s.x += 0.5 * mod(floor(s.y), 2.0);
      vec2 cell = fract(s) - 0.5;
      float clear = ramp(0.55, 0.15, pixel * 150.0);
      float seam = ramp(0.36, 0.56, length(cell * vec2(0.9, 1.0))) * clear;
      float own = fract(sin(dot(floor(s), vec2(12.99, 78.23))) * 437.58) - 0.5;
      albedo *= (1.0 - 0.38 * seam) * (1.0 + 0.22 * own * clear);
      height -= seam * 0.0006;
    }
    float groove = ramp(0.34, 0.06, abs(fract(vDecal.x) - 0.5)) * clamp(vDecal.y, 0.0, 1.0);
    albedo *= 1.0 - 0.62 * groove;
    height += mid.b * 0.004 * ramp(0.0012, 0.0004, pixel) - groove * 0.016 * ramp(0.006, 0.002, pixel);
    rough = 0.36 + 0.2 * mid.r + 0.2 * ramp(0.0008, 0.003, pixel); // de lejos, sin puntitos de brillo
  } else if (kind == ${KIND.fish}) {
    #ifdef FISH
      albedo = texture(uSkin, vDecal).rgb;
      albedo *= 0.35 + 0.42 * dot(albedo, vec3(0.33)); // más contraste: el sol aquí es fuerte
      float body = step(vDecal.y, 0.5);
      // Escamas al tresbolillo detrás de la cabeza, cada una con su propio brillo.
      vec2 s = vec2(q.z, q.y * 1.1) * uFish.y;
      s.x += 0.5 * mod(floor(s.y), 2.0);
      vec2 cell = fract(s) - 0.5;
      float scale = ramp(0.68, 0.25, length(cell + vec2(0.2, 0.0)));
      float fine = ramp(0.45, 0.12, pixel * uFish.y) * body * ramp(0.27, 0.2, q.z) * step(1.0, uFish.y);
      float glint = fract(sin(dot(floor(s), vec2(12.99, 78.23))) * 437.58);
      albedo *= mix(1.0, 0.84 + 0.2 * scale + 0.12 * (glint - 0.5), fine) * (0.9 + 0.2 * mid.r);
      height = (scale * 0.00025 * fine + mid.b * 0.0002) * body;
      // Plata e irisación: rosas y verdes que cambian con el ángulo.
      float facing = max(dot(n, normalize(cameraPosition - vWorld)), 0.0);
      float bright = ramp(0.04, 0.45, dot(albedo, vec3(0.33)));
      vec3 film = 0.5 + 0.5 * cos(6.2832 * (facing * 1.1 + q.y * 2.0 + vec3(0.0, 0.33, 0.67)));
      albedo *= mix(vec3(1.0), 0.78 + 0.44 * film, 0.5 * uFish.x * body);
      f0 = mix(0.05, 0.05 + 0.55 * uFish.x * (0.4 + 0.6 * bright), body);
      rough = mix(0.34, 0.26 + 0.12 * (glint - 0.5) * fine, body);
    #endif
  #if defined(BIRD) || defined(GULL) || defined(PLUMED)
  } else if (kind == ${KIND.feather}) {
    if (vDecal.x < -2.5) {
      // Ojo pálido con pupila; el párpado baja desde arriba.
      float r = length(vec2(vNormalL.y, vNormalL.z));
      albedo = mix(vec3(0.004), vec3(0.55, 0.42, 0.2), ramp(0.42, 0.5, r));
      albedo = mix(albedo, vColor * 0.8, ramp(0.8, 0.88, r));
      float shut = 0.0;
      #ifdef BIRD
        shut = step(1.0 - uHead.w * 1.02, vDecal.y);
      #endif
      albedo = mix(albedo, vColor * 1.25, shut);
      rough = mix(0.08, 0.6, shut);
    } else if (vDecal.x < -1.5) {
      // Pico y bolsa: queratina con estrías a lo largo, venas en la piel.
      float line = texture(uNoise, vec2(q.x * 9.0, (q.y - q.z) * 0.8)).a;
      albedo *= 0.75 + 0.4 * line + 0.2 * (mid.r - 0.5);
      height = line * 0.0006;
      rough = 0.4;
      #ifdef TALKER
        rough = 0.27 + 0.14 * line;
      #endif
    } else if (vDecal.x < -0.5) {
      // Plumón: hebras finas que bajan por el cuello.
      float down = texture(uNoise, vec2(q.x * 7.0 + q.z * 5.0, q.y * 1.6)).a;
      albedo *= 0.78 + 0.34 * down + 0.16 * (mid.r - 0.5);
      height = down * 0.0014;
      rough = 0.95;
    } else {
      // Plumas en tejado: raquis, barbas y borde claro; cada una con su tono.
      vec2 s = vDecal;
      float row = floor(s.y);
      s.x += 0.5 * mod(row, 2.0);
      vec2 cell = vec2(fract(s.x) - 0.5, fract(s.y));
      float own = fract(sin(dot(vec2(floor(s.x), row), vec2(12.99, 78.23))) * 437.58);
      float clear = ramp(0.5, 0.12, max(fwidth(vDecal.x), fwidth(vDecal.y)));
      #ifdef PLUMED
      // Pluma suelta: lámina plana, raquis claro con su surco y barbas finas en diagonal.
      float k = abs(cell.x) * 2.0;
      float slant = cell.y * 7.0 - k * 0.9;
      float strand = texture(uNoise, vec2(slant * 0.55 + own * 3.0, k * 0.04 + own)).a;
      float quill = ramp(0.075, 0.03, k) * ramp(1.0, 0.8, cell.y);
      float groove = ramp(0.26, 0.07, k) * (1.0 - quill);
      float comb = sin(slant * 34.0);
      albedo *= mix(1.0, (0.74 + 0.5 * strand) * (0.82 + 0.34 * own) * (1.0 + 0.09 * comb) * (1.0 - 0.3 * groove) * (1.0 + 0.95 * quill), clear);
      height = (strand * 0.0005 + comb * 0.00012 + quill * 0.0006) * clear;
      rough = 0.78;
      #ifdef TALKER // satinadas: el raquis y las barbas cogen luz
        rough = 0.5 + 0.16 * strand - 0.1 * quill * clear;
        f0 = 0.05;
        height += strand * 0.0003 * clear;
      #endif
      #else

      float edge = ramp(0.5, 0.95, length(vec2(cell.x * 1.5, cell.y * 0.95)));
      float shaft = ramp(0.07, 0.0, abs(cell.x)) * (1.0 - cell.y);
      float barb = sin((cell.y * 2.0 + abs(cell.x) * 3.0) * 26.0);
      albedo *= mix(1.0, (0.62 + 0.75 * edge - 0.2 * shaft) * (0.84 + 0.32 * own) * (1.0 + 0.07 * barb), clear);
      albedo *= 0.88 + 0.24 * broad.r;
      height = (edge * -0.0022 + cell.y * 0.0028) * clear;
      rough = 0.82;
      #endif
    }
  #endif
  #ifdef TOWN
  } else if (kind == ${KIND.zinc}) {
    // Zinc acanalado: óxido que baja desde la cumbrera y chapas de distinto tono.
    float sheet = floor(vDecal.x / 0.9);
    float rust = texture(uNoise, vec2(vDecal.x * 0.16 + vDecal.y * 0.37, q.y * 0.8 + sheet * 0.21)).b * 0.6 + broad.r * 0.5;
    float wavy = 0.5 + 0.5 * cos(vDecal.x * 40.0);
    albedo *= 0.75 + 0.3 * fract(sin(sheet * 12.9 + vDecal.y) * 43.7) + 0.16 * (wavy - 0.5) * ramp(0.05, 0.01, pixel);
    albedo = mix(albedo, vec3(0.16, 0.065, 0.028) * (0.6 + 0.8 * mid.r), ramp(0.52, 0.74, rust) * 0.85);
    height = wavy * 0.012 * ramp(0.03, 0.006, pixel);
    rough = 0.5 + 0.3 * rust;
    f0 = 0.12;
  } else if (kind == ${KIND.board}) {
    // Tablas horizontales pintadas, con sombra en cada solape.
    float row = q.y / 0.075;
    float lap = fract(row);
    albedo *= (0.82 + 0.22 * texture(uNoise, vec2(q.x + q.z, floor(row) * 0.37)).r) * (0.92 + 0.12 * broad.g);
    albedo *= 1.0 - 0.38 * ramp(0.2, 0.0, lap) * ramp(0.05, 0.012, pixel);
    float peel = ramp(0.6, 0.66, mid.b * 0.6 + broad.r * 0.45);
    albedo = mix(albedo, ${color('bareWood')} * timber, peel * 0.8);
    albedo = mix(albedo, albedo * vec3(0.55, 0.5, 0.4), ramp(0.5, 0.8, texture(uNoise, vec2((q.x + q.z) * 0.9, q.y * 0.4)).a) * 0.5);
    rough = 0.75;
  } else if (kind == ${KIND.window}) {
    rough = 0.12;
    f0 = 0.08;
  } else if (kind == ${KIND.concrete}) {
    albedo *= 0.7 + 0.35 * broad.r + 0.25 * mid.b;
    float drip = texture(uNoise, vec2((q.x + q.z) * 0.8, q.y * 0.35)).a;
    albedo = mix(albedo, albedo * vec3(0.5, 0.44, 0.36), ramp(0.5, 0.8, drip) * 0.6);
    height = mid.b * 0.003 * detail;
    rough = 0.9;
  } else if (kind == ${KIND.rock}) {
    // Roca de la costa: capas, grietas, líquenes, musgo arriba, guano que chorrea y percebes junto al agua.
    vec2 side = vec2(q.x + q.z * 0.6, q.y * 2.2 + q.z * 0.5);
    vec4 big = texture(uNoise, side * 1.1);
    vec4 fine = texture(uNoise, side * 4.3 + 0.37);
    vec4 dust = texture(uNoise, vec2(q.x - q.z * 0.7, q.z + q.y * 1.7) * 9.0);
    float cleft = ramp(0.035, 0.0, abs(big.r - 0.5)) * 0.8 + ramp(0.05, 0.0, abs(fine.g - 0.47)) * 0.6;
    albedo *= (0.55 + 0.6 * big.b + 0.35 * fine.r) * (0.78 + 0.44 * dust.b);
    albedo = mix(albedo, albedo * vec3(1.25, 0.98, 0.72), ramp(0.5, 0.7, fine.b) * 0.5); // óxido
    float lichen = ramp(0.6, 0.66, texture(uNoise, q.xz * 3.1 + q.y * 2.0).b * 0.7 + dust.g * 0.3);
    albedo = mix(albedo, vec3(0.3, 0.32, 0.22) * (0.7 + 0.5 * dust.r), lichen * 0.6);
    float moss = ramp(0.45, 0.62, vDecal.y * 0.75 + (fine.g - 0.5) * 0.9 + (dust.b - 0.5) * 0.3);
    albedo = mix(albedo, mix(vec3(0.045, 0.065, 0.018), vec3(0.12, 0.15, 0.04), dust.g), moss);
    float drip = texture(uNoise, vec2((q.x + q.z) * 3.3, q.y * 0.5)).a * 0.6 + fine.r * 0.25 + dust.r * 0.15;
    float guano = ramp(0.36, 0.5, vDecal.x * 0.62 + (drip - 0.5) * 0.75) * (1.0 - 0.6 * moss);
    albedo = mix(albedo, vec3(0.56, 0.54, 0.47) * (0.72 + 0.4 * dust.b), guano * 0.85);
    vec2 cellAt = vec2(q.x + q.z, q.y * 1.5 + q.x * 0.3) * 62.0 + (fine.rg - 0.5) * 2.0;
    vec2 shell = fract(cellAt) - 0.5;
    float own = fract(sin(dot(floor(cellAt), vec2(12.99, 78.23))) * 437.58);
    float barnacle = ramp(0.42, 0.3, length(shell)) * step(0.45, own) * ramp(0.075, 0.03, vWorld.y + 0.03 * (fine.b - 0.5)) * ramp(0.006, 0.002, pixel);
    albedo = mix(albedo, vec3(0.36, 0.34, 0.29) * (0.55 + 1.1 * ramp(0.05, 0.16, length(shell))), barnacle * 0.85);
    cleft *= 1.0 - 0.7 * max(guano, moss);
    albedo *= 1.0 - 0.6 * min(cleft, 1.0);
    height = (big.b * 0.02 + fine.r * 0.007 - min(cleft, 1.0) * 0.006 + guano * 0.0012 + barnacle * 0.002) + (dust.b * 0.0016 + moss * dust.g * 0.003) * ramp(0.006, 0.0015, pixel);
    rough = mix(0.82 + 0.1 * dust.r, 0.62, guano);
  } else if (kind == ${KIND.asphalt}) {

    albedo *= 0.75 + 0.35 * broad.r + 0.3 * (mid.b - 0.5);
    float worn = 0.35 + 0.65 * ramp(0.3, 0.5, broad.g);
    float across = abs(vDecal.x);
    float width = 0.035 + fwidth(vDecal.x);
    albedo = mix(albedo, vec3(0.45, 0.3, 0.05), ramp(width, width * 0.4, across) * step(0.45, fract(vDecal.y * 0.7)) * worn);
    albedo = mix(albedo, vec3(0.42, 0.41, 0.38), ramp(width, width * 0.4, abs(across - 0.86)) * worn);
    albedo = mix(albedo, vec3(0.16, 0.13, 0.08), ramp(0.9, 1.0, across + 0.12 * (mid.r - 0.5)));
    rough = 0.88;
  } else if (kind == ${KIND.lamp}) {
    rough = 0.4;
  } else if (kind == ${KIND.model}) {
    if (vDecal.x > -8.0) albedo *= texture(uMap, vDecal).rgb;
    rough = 0.7;
  #endif
  } else {
    albedo = mix(albedo, ${color('hullCream')}, ramp(-0.004, 0.004, vSurface.z));
    albedo = mix(albedo, albedo * vec3(0.55, 0.47, 0.35), ramp(0.45, 0.75, mid.r) * 0.6 * wear);
    rough = 0.38 + 0.35 * mid.r;
    height = mid.b * 0.0006 * detail;
    #ifdef PERSON // hule limpio: brillo suave y pliegues, sin cercos
      albedo = vColor * (0.92 + 0.14 * broad.r);
      rough = 0.46 + 0.14 * mid.r;
      height = texture(uNoise, q.yx * 2.2 + q.z).r * 0.0035;
    #endif
  }

  // Línea de flotación: algas y superficie mojada, más oscura y brillante.
  float level = vWorld.y + (mid.r - 0.5) * 0.05;
  float outside = 1.0;
  #ifdef BOAT
    outside = step(-0.99, vSurface.z); // solo el casco por fuera, no el interior seco
  #endif
  #ifdef DRY
    outside = 0.0; // manos, caña y pez no crían algas
  #endif
  float wet = ramp(0.09, 0.03, level) * outside;
  albedo = mix(albedo, ${color('algae')} * (0.35 + 0.5 * mid.b), ramp(0.045, -0.01, level) * 0.6 * outside);
  albedo *= 1.0 - 0.35 * wet;
  rough = mix(rough, 0.16, wet * 0.85);

  // Lluvia: lo que mira al cielo y no está a cubierto se oscurece y brilla.
  if (uWeather.y > 0.01) {
    float open = ramp(-0.15, 0.45, n.y);
    #ifdef BOAT
      vec2 roof = abs(vLocal.xz - vec2(0.0, ${((CANOPY.back + CANOPY.front) / 2).toFixed(3)}))
        - vec2(${CANOPY.halfWidth.toFixed(3)}, ${((CANOPY.back - CANOPY.front) / 2).toFixed(3)});
      if (vLocal.y < ${(CANOPY.height - 0.03).toFixed(3)}) open *= ramp(-0.05, 0.03, max(roof.x, roof.y));
    #endif
    float soaked = uWeather.y * open;
    float absorbent = kind == ${KIND.skin} || kind == ${KIND.fish} || kind == ${KIND.metal} ? 0.08 : 0.36;
    albedo *= 1.0 - absorbent * soaked;
    rough = mix(rough, 0.2 + 0.18 * mid.b, soaked * 0.8);
  }

  #ifdef PERSON
    height *= uCover.y;
  #endif
  n = bump(n, height * ${MATERIAL.relief.toFixed(3)});

  float ao = vSurface.x * (1.0 - 0.25 * crack * float(kind == ${KIND.wood}));
  float shade = 1.0;
  #ifdef BOAT
    // Sombra analítica del toldo: se sigue el rayo al sol hasta su altura.
    vec3 sunLocal = uSun * uBoatRotation; // = transpuesta * sol
    float rise = ${CANOPY.height.toFixed(3)} - 0.03 - vLocal.y;
    if (rise > 0.0) {
      vec2 hit = vLocal.xz + sunLocal.xz / max(sunLocal.y, 0.1) * rise;
      vec2 d = abs(hit - vec2(0.0, ${((CANOPY.back + CANOPY.front) / 2).toFixed(3)}))
        - vec2(${CANOPY.halfWidth.toFixed(3)}, ${((CANOPY.back - CANOPY.front) / 2).toFixed(3)});
      float soft = 0.012 + rise * 0.05;
      shade = mix(0.06, 1.0, ramp(-soft, soft, max(d.x, d.y)));
    }
  #endif

  #ifdef PERSON
    shade = uCover.x;
  #endif

  #ifdef SHADED
    #ifdef TALKER
      vec3 flatN = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
      shade *= softShadow(vWorld + flatN * 0.0035, flatN);
    #else
      shade *= softShadow(vWorld + normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0) * uShadeTune.z);
    #endif
  #endif

  vec3 v = normalize(cameraPosition - vWorld);
  float ndl = dot(n, uSun);
  float sun = max(ndl, 0.0) * shade;
  vec3 direct = vec3(sun);
  if (kind == ${KIND.skin}) direct = clamp((ndl + vec3(0.2, 0.1, 0.07)) / (1.0 + vec3(0.2, 0.1, 0.07)), 0.0, 1.0) * shade * mix(1.0, vSurface.x, 0.6);

  // Ambiente: cielo por arriba, agua verdosa por abajo.
  float up = n.y * 0.5 + 0.5;
  vec3 ambient = mix((${color('waterScatter')} * 0.45 + 0.03) * uWaterLight, uAmbient, up);
  vec3 lit = albedo * (SUN_COLOR * direct * 0.8 + ambient * ao);

  #ifndef DRY
  // Cáusticas: el sol rebota en las olas y baila sobre el casco y el envés del toldo.
  vec2 cuv = vWorld.xz * 0.9 + vec2(vWorld.y * 1.3, vWorld.y * 0.7);
  float ripple = texture(uNoise, cuv + uTime * vec2(0.05, 0.035)).b - texture(uNoise, cuv * 1.13 - uTime * vec2(0.045, 0.03)).b;
  float caustic = pow(max(1.0 - abs(ripple) * 4.5, 0.0), 3.0);
  lit += albedo * SUN_COLOR * caustic * max(0.35 - n.y, 0.0) * ramp(0.8, 0.0, vWorld.y) * ao * 0.19;
  #endif

  #if defined(TALKER) && !defined(OUTDOOR)
    // Relleno frío desde la derecha, y la luz que se cuela por la piel en el borde de las sombras.
    const vec3 FILL = vec3(0.77, 0.12, 0.63);
    lit += albedo * vec3(0.30, 0.40, 0.52) * 0.62 * clamp((dot(n, FILL) + 0.25) / 1.25, 0.0, 1.0) * ao;
    if (kind == ${KIND.skin}) lit += albedo * vec3(0.55, 0.13, 0.06) * SUN_COLOR * (shade * (1.0 - shade) * 0.9 * ramp(-0.1, 0.35, ndl) + 0.16 * ramp(-0.35, 0.05, ndl) * ramp(0.4, 0.05, ndl)) * ao;
    if (kind == ${KIND.shirt}) lit += albedo * (SUN_COLOR * 0.16 * shade + uAmbient * 0.2) * pow(1.0 - max(dot(n, v), 0.0), 3.0) * ao; // pelusa del algodón
  #endif

  // Luz que atraviesa la lona.
  lit += vSurface.y * ${MATERIAL.translucency.toFixed(3)} * max(-ndl, 0.0) * SUN_COLOR * albedo * vec3(1.0, 0.92, 0.7) * 0.45;

  // Brillo: sol por microfacetas y reflejo del cielo según el ángulo.
  vec3 h = normalize(v + uSun);
  float a2 = pow(rough, 4.0);
  float nh = max(dot(n, h), 0.0);
  float nv = max(dot(n, v), 0.05);
  float k = nh * nh * (a2 - 1.0) + 1.0;
  float spec = a2 / (3.14159 * k * k) * (f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * 0.25 / max(nv, 0.25);
  vec3 sheen = vec3(1.0);
  #ifdef TACKLE // el metal tiñe lo que refleja
    sheen = mix(sheen, albedo / max(max(albedo.r, max(albedo.g, albedo.b)), 0.02), ramp(0.05, 0.4, f0));
    if (kind == ${KIND.metal}) sheen *= 0.35 + 0.65 * dot(vColor, vec3(0.33)) / 0.6;
  #endif
  lit += SUN_COLOR * min(spec, 4.0) * sun * sheen;
  float fresnel = (f0 + (1.0 - f0) * pow(1.0 - nv, 5.0)) * (1.0 - rough) * (1.0 - rough);
  vec3 r = reflect(-v, n);
  vec3 around = mix(${color('waterDeep')} * uWaterLight, skyColor(vec3(r.x, max(r.y, 0.0), r.z)), ramp(-0.12, 0.12, r.y));
  #if defined(TACKLE) && defined(STUDIO)
    around = vec3(0.86, 0.95, 1.0) * mix(0.05, 0.95, ramp(-0.15, 0.55, r.y + 0.25 * r.x)); // paredes oscuras, techo claro
  #endif
  #if defined(TALKER) && !defined(OUTDOOR)
    // Dos ventanas de luz reflejadas: nítidas en cristal y cuero, difusas en lo mate.
    float blur = 0.03 + rough * 0.3;
    float panel = 1.7 * ramp(0.9 - blur, 0.9 + blur * 0.35, dot(r, normalize(vec3(-0.5, 0.6, 0.62)))) + 0.75 * ramp(0.93 - blur, 0.93 + blur * 0.3, dot(r, normalize(vec3(0.86, 0.25, 0.45))));
    float smoothness = (1.0 - rough) * (1.0 - rough);
    lit += sheen * vec3(1.0, 0.96, 0.9) * panel * (f0 * 1.2 + (1.0 - f0) * pow(1.0 - nv, 5.0)) * smoothness * ao * mix(0.35, 1.0, shade);
  #endif
  lit += sheen * fresnel * ao * around;
  #ifdef TACKLE
    lit += albedo * vSurface.y * 1.6; // pintura que brilla sola
    #ifdef STUDIO // dos ventanas de luz de estudio, que perfilan metal y barniz
      float window = 1.5 * ramp(0.78, 0.9, dot(r, normalize(vec3(-0.45, 0.75, 0.5)))) + 0.8 * ramp(0.88, 0.95, dot(r, normalize(vec3(0.85, 0.2, 0.45)))) + 0.35 * ramp(0.75, 0.95, -r.y);
      lit += sheen * window * (0.03 + 1.7 * fresnel) * ao * mix(0.45, 1.0, shade);
    #endif
  #endif

  #ifdef LIVE
    // Luz de borde: separa la silueta del fondo; más fuerte a contraluz y por arriba.
    float rim = pow(1.0 - nv, 3.5) * ao * ramp(-0.5, 0.5, n.y + 0.35 * max(ndl, 0.0));
    float behind = 0.35 + 0.65 * ramp(-0.6, 0.8, dot(-v, uSun));
    lit += rim * LIVE * (SUN_COLOR * 0.2 * behind * mix(0.35, 1.0, shade) + uAmbient * 0.3) * (0.35 + albedo);
  #endif

  #ifdef TOWN
    // De noche se encienden ventanas (unas sí y otras no), farolas y balizas.
    if (kind == ${KIND.window} && vDecal.x < 0.62) lit += mix(vec3(1.0, 0.5, 0.16), vec3(0.8, 0.75, 0.6), step(0.5, vDecal.x)) * uSkyTune.y * 0.42;
    if (kind == ${KIND.lamp}) {
      float blink = vDecal.y > 0.5 ? step(0.72, fract(uTime * 0.36 + vDecal.y)) : 1.0;
      lit += vColor * uSkyTune.y * 2.6 * blink;
    }
  #endif

  lit += albedo * ao * (lampLight(vWorld, n, uLampA, uTintA) + lampLight(vWorld, n, uLampB, uTintB) + lampLight(vWorld, n, uLampC, uTintC));
  #ifdef BOAT
    // El cristal del farol: todos se encienden a la vez. El de color, menos fuerte: se vería blanco.
    if (kind == ${KIND.lamp}) lit = mix(lit + vColor * uLampA.w * 5.0, vColor * (0.12 + uLampA.w * 1.5), uSkinned);
  #endif

  // Los ojos del cocodrilo devuelven la poca luz de la noche.
  if (kind == ${KIND.hide} && vDecal.y < -1.5) lit += vec3(0.55, 0.2, 0.05) * uSkyTune.y;

  gl_FragColor = vec4(lit, uPass == 2 ? exp(min(vWorld.y, 0.0) * uAbsorption) : 1.0);
  #endif
}`;

export function createSolidMaterial(shared, { uniforms = {}, defines = {} } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uPass: passMode, ...uniforms },
  });
}
