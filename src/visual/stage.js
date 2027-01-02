// Estudio: personajes y objetos en 3D dentro de una ventana (elegir personaje e inventario), con luz fija.
// Usa los gráficos del juego porque en iPhone solo puede haber unos abiertos. No conoce la partida.
import * as THREE from '../three.js';
import { createSkeleton } from '../biologist/body.js';
import { captainBody } from '../captain/body.js';
import { CAPTAINS } from '../captain/looks.js';
import { createBuilder, surface } from './geometry.js';
import { addOutline, castsShadow, createSoftShadow } from './living.js';
import { createPass, createTarget, runPass } from './pass.js';
import { ACES_GLSL } from './post.js';
import { createSharedUniforms } from './shared.js';
import { KIND, createSolidMaterial, passMode } from './solidMaterial.js';

const TALL = 1.98;     // m que se ven de alto con un personaje de pie
const SHARP = 1.5;     // se dibuja más grande y se reduce: bordes limpios sin depender de la gráfica
const MAX_SIDE = 2048;

/** Tarima redonda de tablas. */
function buildDais() {
  const { add, build } = createBuilder();
  const planks = 9;
  const R = 0.47;
  for (let i = 0; i < planks; i++) {
    const x = ((i + 0.5) / planks) * 2 - 1;
    const half = R / planks - 0.004;
    const reach = (at) => Math.sqrt(Math.max(0, R * R - at * at));
    add(surface(2, 1, (u, v) => {
      const at = x * R + (2 * u - 1) * half;
      return [at, 0, (2 * v - 1) * reach(at)];
    }), { color: ['#8a7355', '#7c6749', '#93805f'][i % 3], kind: KIND.wood, grain: 2 });
  }
  add(surface(64, 1, (u, v) => [Math.sin(u * Math.PI * 2) * R, -0.07 * v, Math.cos(u * Math.PI * 2) * R]), { color: '#5d4c37', kind: KIND.wood, grain: 0, ao: 0.8 });
  return build();
}

export function createStage(renderer, noise) {
  const shared = createSharedUniforms(noise, { size: 1e4, shape: 'square' });
  // Luz de estudio: principal cálida desde arriba a la izquierda y relleno azulado.
  shared.uSun.value.set(-0.55, 0.6, 1).normalize();
  shared.uSunPos.value.copy(shared.uSun.value);
  shared.uSunColor.value.set('#ffe9cd').multiplyScalar(1.9);
  shared.uAmbient.value.set('#c3cfda').multiplyScalar(1.05);
  shared.uSkyHigh.value.set('#7f9fbd');
  shared.uSkyHaze.value.set('#c4d2d8');
  shared.uSkyGlow.value.set('#ffe4bd');
  shared.uWaterLight.value.set('#d8d2c4');
  const absorption = { value: 6 };

  const target = createTarget({ hdr: true, depth: true });
  target.texture.minFilter = target.texture.magFilter = THREE.LinearFilter;
  const camera = new THREE.PerspectiveCamera(20, 1, 0.5, 30);
  const scene = new THREE.Scene();
  const shadow = createSoftShadow(renderer, shared, 1024);
  const place = new THREE.Group(); // centro de la sombra
  const dais = new THREE.Mesh(buildDais(), createSolidMaterial(shared, { defines: { DRY: '', SHADED: '' }, uniforms: { uAbsorption: absorption } }));
  scene.add(place, dais);
  const extra = new THREE.Group(); // objetos sueltos, para sus retratos
  scene.add(extra);

  const show = createPass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uImage;
    ${ACES_GLSL}
    void main() {
      vec4 c = texture2D(uImage, vUv);
      vec3 col = c.a > 0.001 ? pow(aces(c.rgb / c.a * 1.15), vec3(1.0 / 2.2)) : vec3(0.0);
      gl_FragColor = vec4(col * c.a, c.a);
    }`, { uImage: { value: target.texture } });
  show.transparent = true;
  show.blending = THREE.CustomBlending;
  show.blendSrc = THREE.OneFactor;
  show.blendDst = THREE.OneMinusSrcAlphaFactor;
  const backdrop = createPass(/* glsl */ `
    varying vec2 vUv;
    uniform float uAspect;
    void main() {
      vec2 p = (vUv - vec2(0.5, 0.52)) * vec2(min(uAspect, 1.6), 1.0);
      float glow = exp(-dot(p, p) * 3.2);
      vec3 col = mix(vec3(0.028, 0.075, 0.105), vec3(0.17, 0.34, 0.40), glow);
      col += fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0; // sin bandas
      gl_FragColor = vec4(col, 1.0);
    }`, { uAspect: { value: 1 } });

  const figures = new Map();
  function figure(id) {
    if (figures.has(id)) return figures.get(id);
    const { bones, skeleton } = createSkeleton();
    const material = createSolidMaterial(shared, {
      defines: { PERSON: '', RIGGED: '', DRY: '', LIVE: '0.6', SHADED: '' },
      uniforms: { uAbsorption: absorption, uCover: { value: new THREE.Vector2(0.88, 1) } },
    });
    const root = new THREE.Group();
    root.add(bones.hips);
    const mesh = new THREE.SkinnedMesh(captainBody(id, true, true), material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    castsShadow(mesh);
    addOutline(mesh, 0.01);
    root.add(mesh);
    root.scale.setScalar(CAPTAINS[id].height);
    scene.add(root);
    const f = { root, bones, hipsY: bones.hips.position.y, phase: figures.size * 2.3, picked: 0 };
    figures.set(id, f);
    return f;
  }

  /** Reposo: respira, cambia el peso de pie, mueve las manos y mira alrededor. */
  function pose(f, time, dt, picked) {
    f.picked += ((picked ? 1 : 0) - f.picked) * (1 - Math.exp(-dt * 5));
    const t = time + f.phase;
    const set = (name, x, y = 0, z = 0) => f.bones[name].rotation.set(x, y, z);
    const breath = Math.sin(t * 1.65);
    const sway = Math.sin(t * 0.52);          // peso a un lado y a otro
    const look = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
    const lean = 0.024 * sway;
    f.bones.hips.position.set(0.95 * lean, f.hipsY - 0.004 - 0.003 * Math.abs(sway), 0);
    set('hips', 0, 0.05 * sway, 0.012 * sway);
    // Las piernas deshacen el vaivén: los pies no se mueven de la tarima.
    set('legL', -0.02, -0.05 * sway + 0.07, lean * 1.03 - 0.012 * sway + 0.025);
    set('legR', -0.02, -0.05 * sway - 0.07, lean * 1.03 - 0.012 * sway - 0.025);
    set('shinL', 0.04);
    set('shinR', 0.04);
    set('footL', -0.02, 0.06, -lean - 0.025);
    set('footR', -0.02, -0.06, -lean + 0.025);
    set('spine', 0.01 * breath, -0.03 * sway, -0.02 * sway);
    set('chest', -0.03 + 0.016 * breath - 0.03 * f.picked, 0.02 * look, -0.012 * sway);
    const arm = 0.02 * Math.sin(t * 0.83);
    set('armL', 0.05 + arm, 0.05, 0.1 + 0.014 * breath);
    set('armR', 0.05 - arm, -0.05, -0.1 - 0.014 * breath);
    set('foreL', -0.24 - 0.02 * breath - arm, 0.1);
    set('foreR', -0.24 - 0.02 * breath + arm, -0.1);
    set('handL', -0.05 + 0.05 * Math.sin(t * 0.7), 0, 0.05);
    set('handR', -0.05 + 0.05 * Math.sin(t * 0.61 + 2), 0, -0.05);
    // Quien está elegido mira de frente.
    set('neck', 0.01, 0.16 * look * (1 - f.picked));
    set('head', 0.01 + 0.012 * breath, 0.26 * look * (1 - f.picked) - 0.05 * f.picked, 0.02 * Math.sin(t * 0.44));
  }

  /** Solo profundidad: después, cada píxel se pinta una vez aunque haya diez plumas una encima de otra. */
  function carveDepth(mesh) {
    const clear = renderer.autoClear;
    mesh.material.colorWrite = false;
    for (const c of mesh.children) c.visible = false;
    passMode.value = 3;
    renderer.render(scene, camera);
    passMode.value = 0;
    for (const c of mesh.children) c.visible = true;
    mesh.material.colorWrite = true;
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = clear;
  }

  function draw(width, height, layered = null, shade = true) {
    target.setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
    shared.uShadeTune.value.w = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    if (shade) shadow.render(scene, camera, place);
    renderer.setRenderTarget(target);
    if (layered) carveDepth(layered);
    else renderer.render(scene, camera);
  }

  /** Pasa lo dibujado a su ventana, sobre lo que ya haya en pantalla. */
  function paste(box, ratio) {
    const canvas = renderer.domElement;
    const k = ratio / renderer.getPixelRatio();
    renderer.setRenderTarget(null);
    renderer.setViewport(box.left * k, (innerHeight - box.bottom) * k, box.width * k, box.height * k);
    runPass(renderer, show, null);
    renderer.setViewport(0, 0, canvas.width / renderer.getPixelRatio(), canvas.height / renderer.getPixelRatio());
  }

  // Oscurece la escena hacia abajo, detrás del que habla. Debe coincidir con #talkbox en style.css.
  const veil = createPass(/* glsl */ `
    varying vec2 vUv;
    void main() {
      float a = 0.72 * clamp((0.75 - vUv.y) / 0.75, 0.0, 1.0);
      gl_FragColor = vec4(vec3(8.0, 18.0, 25.0) / 255.0 * a, a);
    }`, {});
  veil.transparent = true;
  veil.blending = THREE.CustomBlending;
  veil.blendSrc = THREE.OneFactor;
  veil.blendDst = THREE.OneMinusSrcAlphaFactor;

  /** Lo dibujado, reducido a un lienzo 2D. */
  function readInto(canvas) {
    const { width, height } = canvas;
    const small = createTarget();
    small.setSize(width, height);
    renderer.setRenderTarget(small);
    renderer.clear();
    runPass(renderer, show, small);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(small, 0, 0, width, height, pixels);
    const context = canvas.getContext('2d');
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = ((height - 1 - y) * width + x) * 4;
      const i = (y * width + x) * 4;
      const a = pixels[o + 3] / 255 || 1;
      for (let k = 0; k < 3; k++) image.data[i + k] = pixels[o + k] / a;
      image.data[i + 3] = pixels[o + 3];
    }
    context.putImageData(image, 0, 0);
    small.dispose();
    renderer.setRenderTarget(null);
  }

  const actors = new Set();
  let shaded = null; // de quién es la sombra calculada
  let turnOf = 0;
  /** Coloca cámara y luz para un personaje y deja solo a él en escena. */
  function face(actor, { from, at, fov }) {
    for (const f of figures.values()) f.root.visible = false;
    for (const a of actors) a.root.visible = a === actor;
    dais.visible = extra.visible = false;
    camera.fov = fov;
    camera.position.set(...from);
    camera.lookAt(...at);
    shadow.focus({ x: 0, y: 1.42, z: 0.05, radius: 0.62 });
  }
  let time = 0;
  return {
    /** Personaje de los diálogos (src/talk/actor.js): make(material(defines, uniforms)) -> actor. */
    addActor(make) {
      const actor = make((defines, uniforms) => createSolidMaterial(shared, { defines, uniforms: { uAbsorption: absorption, ...uniforms } }));
      actor.root.visible = false;
      scene.add(actor.root);
      actors.add(actor);
      // Los efectos se compilan ya: la primera frase no espera.
      actor.root.visible = true;
      renderer.setRenderTarget(target);
      renderer.compile(actor.root, camera, scene);
      renderer.setRenderTarget(null);
      actor.root.visible = false;
      return actor;

    },
    /** Lo dibuja en su ventana, encima de la escena. dim: oscurece antes la escena. */
    renderActor(dt, actor, element, dim = false) {
      const box = element.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return;
      time += dt;
      shared.uTime.value = time;
      const clear = renderer.autoClear;
      const ratio = renderer.domElement.width / innerWidth;
      actor.update(dt);
      const before = camera.fov;
      face(actor, actor.shot);
      const scale = Math.min(ratio * SHARP, MAX_SIDE / Math.max(box.width, box.height));
      // La sombra se rehace un fotograma sí y otro no: se mueve despacio y no se nota.
      turnOf ^= 1;
      draw(box.width * scale, box.height * scale, actor.mesh, shaded !== actor || turnOf === 1);
      shaded = actor;
      renderer.autoClear = false;
      if (dim) {
        renderer.setRenderTarget(null);
        runPass(renderer, veil, null);
      }
      paste(box, ratio);
      renderer.autoClear = clear;
      actor.root.visible = false;
      camera.fov = before;
    },
    /** Retrato de un personaje en un lienzo 2D. shot: { from, at, fov }. */
    actorPortrait(canvas, actor, shot) {
      const before = camera.fov;
      actor.update(0);
      face(actor, shot);
      draw(canvas.width * 2, canvas.height * 2, actor.mesh);
      readInto(canvas);
      actor.root.visible = false;
      shaded = null;
      camera.fov = before;
    },
    /** Crea los cuerpos antes de que hagan falta. Devuelve false cuando ya no queda nada. */
    warm() {
      const next = Object.keys(CAPTAINS).find((id) => !figures.has(id));
      if (next) figure(next);
      return Boolean(next);
    },
    /**
     * Dibuja en el lienzo cada personaje en su ventana. windows: [{ id, element, picked }].
     * fill: pinta también el fondo a pantalla completa.
     */
    render(dt, windows, fill) {
      shaded = null;
      time += dt;
      shared.uTime.value = time;
      const ratio = renderer.domElement.width / innerWidth;
      const clear = renderer.autoClear;
      if (fill) {
        backdrop.uniforms.uAspect.value = innerWidth / innerHeight;
        runPass(renderer, backdrop, null);
      }
      for (const { id, element, picked } of windows) {
        const box = element.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) continue;
        const current = figure(id);
        for (const f of figures.values()) f.root.visible = f === current;
        dais.visible = true;
        extra.visible = false;
        pose(current, time, dt, picked);
        // Si la ventana es estrecha, la cámara se aleja hasta que quepan los brazos.
        const aspect = box.width / box.height;
        const tall = Math.max(TALL, 1.0 / aspect);
        const far = tall / (2 * Math.tan((camera.fov * Math.PI) / 360));
        camera.position.set(0, 1.1, far + 0.3);
        camera.lookAt(0, 0.91, 0);
        shadow.focus({ x: 0, y: 0.95, z: 0, radius: 1.15 });
        const scale = Math.min(ratio * SHARP, MAX_SIDE / Math.max(box.width, box.height));
        draw(box.width * scale, box.height * scale);
        renderer.autoClear = false;
        paste(box, ratio);
        renderer.autoClear = clear;
      }
    },
    /**
     * Retrato de un objeto en un lienzo 2D. make(material(defines, uniforms)) -> Object3D
     * view: { from: [x, y, z], at: [x, y, z], fov, radius: m que abarca la sombra, lamps: luz cálida de relleno en el centro }
     */
    portrait(canvas, make, { from, at, fov = 20, radius = 1.3, lamps = true }) {
      shaded = null;
      for (const lamp of [shared.uLampA, shared.uLampB, shared.uLampC]) lamp.value.w = lamps ? 1 : 0;
      const object = make((defines, uniforms) => createSolidMaterial(shared, { defines, uniforms: { uAbsorption: absorption, ...uniforms } }));
      for (const f of figures.values()) f.root.visible = false;
      dais.visible = false;
      extra.visible = true;
      extra.add(object);
      const before = camera.fov;
      camera.fov = fov;
      camera.position.set(...from);
      camera.lookAt(...at);
      shadow.focus({ x: at[0], y: at[1], z: at[2], radius });
      const { width, height } = canvas;
      draw(width * 2, height * 2);
      readInto(canvas);
      extra.remove(object);
      for (const lamp of [shared.uLampA, shared.uLampB, shared.uLampC]) lamp.value.w = 1;
      camera.fov = before;
    },
  };
}
