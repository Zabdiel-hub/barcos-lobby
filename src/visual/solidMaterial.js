// Material de los objetos sólidos: madera vista, madera pintada y gastada, lona,
// cabo y plástico. El desgaste es procedural; el brillo, por microfacetas (GGX).
import * as THREE from '../three.js';
import { CANOPY } from './canopy.js';
import { SIMPLE } from './mode.js';
import { MATERIAL } from './settings.js';
import { COMMON_GLSL, color } from './shared.js';

export const KIND = { paint: 0, wood: 1, cloth: 2, rope: 3, plastic: 4, skin: 5, shirt: 6, cork: 7, gloss: 8, fish: 9 };

/** Qué dibuja la pasada actual: 0 = todo, 1 = reflejo (sobre el agua), 2 = parte sumergida. */
export const passMode = { value: 0 };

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
flat varying vec2 vKind;
flat varying float vSeed;
#ifdef SWIM
  uniform vec2 uSwim; // fase, amplitud
#endif
${COMMON_GLSL}

void main() {
  vec3 p = position;
  #ifdef SWIM
    p.x += aSurface.w * sin(uSwim.x + p.z * 16.0) * uSwim.y * 2.6;
  #else
  p.x += aSurface.w * sin(uTime * 5.0 + p.z * 22.0) * 0.022; // bandera
  #endif
  vec4 local = vec4(p, 1.0);
  vec3 n = normal;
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
  vLocal = p;
  vNormalL = normal;
  vNormalW = mat3(modelMatrix) * n;
  vColor = color;
  vSurface = aSurface;
  vDecal = aDecal;
  vKind = aKind;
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
flat varying vec2 vKind;
flat varying float vSeed;
uniform int uPass;
uniform float uAbsorption;
#ifdef BOAT
  uniform sampler2D uDecals;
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

void main() {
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
  float detail = smoothstep(0.007, 0.002, pixel);

  vec3 albedo = vColor;
  float rough = 0.85;
  float height = 0.0;
  float wear = ${MATERIAL.wear.toFixed(3)};

  // Madera: veta, fibras y grietas. Es también lo que aparece bajo la pintura saltada.
  float crack = smoothstep(0.3, 0.16, fiber * 0.65 + grain * 0.35);
  float timber = (0.62 + 0.55 * grain + 0.22 * (fiber - 0.5)) * (1.0 - 0.6 * crack);
  float timberHeight = (fiber * 0.0011 + grain * 0.0012 - crack * 0.0018) * detail;

  if (kind == ${KIND.wood}) {
    albedo *= timber;
    albedo = mix(albedo, vec3(dot(albedo, vec3(0.33))) * vec3(1.06, 1.0, 0.92), 0.35 * broad.g); // gris de sol y sal
    height = timberHeight;
  } else if (kind == ${KIND.paint}) {
    albedo = mix(albedo, ${color('hullCream')}, smoothstep(-0.006, 0.006, vSurface.z + (mid.b - 0.5) * 0.012));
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
    albedo = mix(albedo, albedo * vec3(0.62, 0.52, 0.4), smoothstep(0.55, 0.85, streak) * smoothstep(0.75, 0.3, broad.b) * 0.5 * wear);
    // Desconchones: manchas pequeñas que siguen la veta.
    float chipField = mid.b * 0.5 + fiber * 0.32 + broad.g * 0.3;
    float chip = smoothstep(0.69, 0.71, chipField + (wear - 1.0) * 0.06);
    float edge = smoothstep(0.655, 0.69, chipField + (wear - 1.0) * 0.06) - chip;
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
    float stitched = vSurface.w == 0.0 ? smoothstep(0.004 + pixel, 0.001, seam) : 0.0;
    height += stitched * 0.0025 * detail;
    albedo *= (0.88 + 0.2 * broad.r) * (1.0 - 0.22 * stitched);
    float stain = smoothstep(0.52, 0.72, texture(uNoise, q.xz * 0.8 + q.y * 0.3).g);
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
    // Piel curtida: poros, pliegues finos y rubor en nudillos (vSurface.z).
    float pores = texture(uNoise, q.xy * 9.0 + q.z * 5.0).b;
    float lines = texture(uNoise, vec2(q.y * 11.0, (q.x + q.z) * 4.0)).a;
    float tan_ = texture(uNoise, q.yz * 2.3 + q.x).r;
    albedo *= 0.8 + 0.3 * tan_ + 0.14 * (pores - 0.5) - 0.12 * smoothstep(0.42, 0.25, lines);
    albedo = mix(albedo, albedo * vec3(1.16, 0.8, 0.74), clamp(vSurface.z, 0.0, 1.0) * 0.6);
    height = pores * 0.00028 + lines * 0.00022;
    rough = 0.52 + 0.12 * pores;
  } else if (kind == ${KIND.shirt}) {
    // Camisa de algodón: trama fina, descolorida por el sol.
    float weave = sin(q.y * 2600.0) * sin((q.x + q.z) * 2600.0);
    albedo *= 0.8 + 0.35 * texture(uNoise, q.xy * 1.7 + q.z).r + 0.07 * weave * smoothstep(0.0006, 0.0002, pixel);
    height = texture(uNoise, q.yx * 2.1 + q.z).r * 0.004;
    rough = 0.95;
  } else if (kind == ${KIND.cork}) {
    float pits = texture(uNoise, vec2(q.y * 5.0, atan(q.x, q.z) * 0.32)).b;
    albedo *= 0.75 + 0.5 * texture(uNoise, q.yx * 4.0).r;
    albedo *= 1.0 - 0.5 * smoothstep(0.42, 0.3, pits);
    height = smoothstep(0.3, 0.42, pits) * 0.0004;
    rough = 0.8;
  } else if (kind == ${KIND.gloss}) {
    rough = 0.24 + 0.2 * mid.r;
  } else if (kind == ${KIND.fish}) {
    // Escamas al tresbolillo, lomo oscuro y vientre claro.
    vec2 s = vec2(q.z, q.y) * 170.0;
    s.x += 0.5 * mod(floor(s.y), 2.0);
    vec2 cell = fract(s) - 0.5;
    float scale = smoothstep(0.62, 0.3, length(cell + vec2(0.18, 0.0)));
    float fine = smoothstep(0.004, 0.001, pixel);
    albedo = mix(albedo, albedo * vec3(0.45, 0.4, 0.42), smoothstep(0.016, 0.06, q.y));
    albedo = mix(albedo, vec3(0.62, 0.5, 0.44), smoothstep(0.004, -0.045, q.y) * 0.75);
    albedo *= mix(1.0, 0.72 + 0.4 * scale, fine) * (0.85 + 0.3 * mid.r);
    height = scale * 0.0004 * fine;
    rough = 0.3;
  } else {
    albedo = mix(albedo, ${color('hullCream')}, smoothstep(-0.004, 0.004, vSurface.z));
    albedo = mix(albedo, albedo * vec3(0.55, 0.47, 0.35), smoothstep(0.45, 0.75, mid.r) * 0.6 * wear);
    rough = 0.38 + 0.35 * mid.r;
    height = mid.b * 0.0006 * detail;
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
  float wet = smoothstep(0.09, 0.03, level) * outside;
  albedo = mix(albedo, ${color('algae')} * (0.35 + 0.5 * mid.b), smoothstep(0.045, -0.01, level) * 0.6 * outside);
  albedo *= 1.0 - 0.35 * wet;
  rough = mix(rough, 0.16, wet * 0.85);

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
      shade = mix(0.06, 1.0, smoothstep(-soft, soft, max(d.x, d.y)));
    }
  #endif

  vec3 v = normalize(cameraPosition - vWorld);
  float ndl = dot(n, uSun);
  float sun = max(ndl, 0.0) * shade;

  // Ambiente: cielo por arriba, agua verdosa por abajo.
  float up = n.y * 0.5 + 0.5;
  vec3 ambient = mix(${color('waterScatter')} * 0.45 + 0.03, vec3(0.42, 0.5, 0.58), up);
  vec3 lit = albedo * (SUN_COLOR * sun * 0.8 + ambient * ao);

  // Cáusticas: el sol rebota en las olas y baila sobre el casco y el envés del toldo.
  vec2 cuv = vWorld.xz * 0.9 + vec2(vWorld.y * 1.3, vWorld.y * 0.7);
  float ripple = texture(uNoise, cuv + uTime * vec2(0.05, 0.035)).b - texture(uNoise, cuv * 1.13 - uTime * vec2(0.045, 0.03)).b;
  float caustic = pow(max(1.0 - abs(ripple) * 4.5, 0.0), 3.0);
  lit += albedo * SUN_COLOR * caustic * max(0.35 - n.y, 0.0) * smoothstep(0.8, 0.0, vWorld.y) * ao * 0.19;

  // Luz que atraviesa la lona.
  lit += vSurface.y * ${MATERIAL.translucency.toFixed(3)} * max(-ndl, 0.0) * SUN_COLOR * albedo * vec3(1.0, 0.92, 0.7) * 0.45;

  // Brillo: sol por microfacetas y reflejo del cielo según el ángulo.
  vec3 h = normalize(v + uSun);
  float a2 = pow(rough, 4.0);
  float nh = max(dot(n, h), 0.0);
  float nv = max(dot(n, v), 0.05);
  float k = nh * nh * (a2 - 1.0) + 1.0;
  float spec = a2 / (3.14159 * k * k) * (0.04 + 0.96 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * 0.25 / max(nv, 0.25);
  lit += SUN_COLOR * min(spec, 4.0) * sun;
  float fresnel = (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * (1.0 - rough) * (1.0 - rough);
  vec3 r = reflect(-v, n);
  lit += fresnel * ao * (r.y > 0.0 ? skyColor(r) : ${color('waterDeep')});

  gl_FragColor = vec4(lit, uPass == 2 ? exp(min(vWorld.y, 0.0) * uAbsorption) : 1.0);
}`;

export function createSolidMaterial(shared, { uniforms = {}, defines = {} } = {}) {
  if (SIMPLE) return new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uPass: passMode, ...uniforms },
  });
}
