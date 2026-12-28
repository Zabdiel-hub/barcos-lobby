// Capa de presentación. Recibe el estado de la simulación en modo lectura y dibuja.
import * as THREE from '../three.js';
import { createMirror } from './mirror.js';
import { createMotion } from './motion.js';
import { createNoiseTexture } from './noise.js';
import { createPanga } from './panga.js';
import { createPerimeter } from './perimeter.js';
import { createPost } from './post.js';
import { createQualityControl } from './quality.js';
import { WATER } from './settings.js';
import { createSharedUniforms } from './shared.js';
import { createSpray } from './spray.js';
import { createWake } from './wake.js';
import { createWater } from './water.js';

/** true si no ha habido otro corte de gráficos en el último minuto. */
function firstLoss() {
  try {
    const last = Number(sessionStorage.getItem('barcos.corte') ?? 0);
    sessionStorage.setItem('barcos.corte', Date.now());
    return Date.now() - last > 60000;
  } catch {
    return false;
  }
}

export function createPresentation({ canvas, qualityPanel, lobby, camera }) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const { extensions } = renderer;
  if (!extensions.has('EXT_color_buffer_float') && !extensions.has('EXT_color_buffer_half_float')) {
    throw new Error('sin texturas flotantes');
  }
  // Un shader que no compila no lanza excepción: sin esto la pantalla quedaría en negro sin más.
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = [vertex, fragment].map((s) => gl.getShaderInfoLog(s)).join(' ').trim() || gl.getProgramInfoLog(program);
    console.error(log);
    window.gameFailed?.('efecto: ' + String(log).slice(0, 220));
  };
  canvas.addEventListener('webglcontextlost', () => {
    // iOS también cierra los gráficos de las pestañas en segundo plano: ahí basta con recargar.
    if (document.hidden) document.addEventListener('visibilitychange', () => location.reload(), { once: true });
    else if (firstLoss()) location.reload(); // un corte suelto se resuelve empezando de nuevo
    else window.gameFailed?.('gráficos cerrados por el navegador');
  });

  const shared = createSharedUniforms(createNoiseTexture(), lobby);
  const absorption = { value: WATER.absorption };
  const scene = new THREE.Scene();
  const panga = createPanga(shared, absorption);
  const wake = createWake(renderer);
  const mirror = createMirror(renderer);
  const water = createWater(shared, wake, mirror);
  const spray = createSpray(shared);
  const perimeter = createPerimeter(shared, absorption, lobby);
  const post = createPost(renderer, shared);
  const move = createMotion();
  scene.add(panga.group, perimeter, water.mesh, spray.points);

  let preset = null;
  let scale = 1;
  let time = 0;
  let fov = 0;

  function resize() {
    if (!preset) return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const budget = Math.sqrt((preset.megapixels * 1e6) / (innerWidth * innerHeight));
    renderer.setPixelRatio(Math.min(devicePixelRatio, budget) * scale);
    renderer.setSize(innerWidth, innerHeight, false);
    const { width, height } = renderer.domElement;
    mirror.setSize(width, height, preset.mirrorScale);
    post.setSize(width, height, camera);
    spray.setSize(height, camera.fov);
    fov = camera.fov;
  }

  const quality = createQualityControl(qualityPanel, {
    onScale(next) {
      scale = next;
      resize();
    },
    onQuality(next) {
      preset = next;
      post.setQuality(next);
      wake.setResolution(next.wakeResolution);
      water.setQuality(next);
      spray.setLimit(next.spray);
      panga.setDetailed(next.detailedBoat);
      resize();
    },
  });
  addEventListener('resize', resize);

  return {
    /** Lo que necesita otra capa visual para añadir objetos a la escena. */
    scene, shared, absorption,

    /** Impacto en el agua: gotas, anillos y una onda en la estela. */
    splash(x, z, strength) {
      spray.burst(x, z, strength);
      water.ring(x, z, strength);
      wake.drop(x, z, -0.05 * strength, 0.75 * strength);
    },
    /** Algo nada a ras de agua: estela y espuma según la fuerza (0..1). */
    churn(x, z, strength) {
      wake.drop(x, z, 0.014 * strength, strength > 0.35 ? strength * 0.95 : 0);
    },

    /**
     * pose: posición interpolada · boat e input: solo lectura · elapsed: tiempo real del fotograma.
     * placeCamera(casco): se llama con el barco ya colocado y antes de dibujar.
     */
    render(pose, boat, input, dt, elapsed, placeCamera) {
      time += dt;
      shared.uTime.value = time;
      shared.uBoat.value.set(pose.x, pose.z, Math.sin(pose.heading), Math.cos(pose.heading));

      const motion = move(pose, boat, input, time, dt);
      panga.group.position.set(pose.x, motion.heave, pose.z);
      panga.group.rotation.set(motion.pitch, pose.heading, motion.roll);
      panga.rudder.rotation.y = -boat.rudder * 0.6;
      panga.sync();
      placeCamera(panga.group);
      if (camera.fov !== fov) {
        fov = camera.fov;
        post.setLens(renderer.domElement.height, fov);
        spray.setSize(renderer.domElement.height, fov);
      }

      wake.update(pose, motion.foam, dt);
      spray.update(pose, motion, dt);
      mirror.render(scene, camera);
      post.render(scene, camera);
      quality.sample(elapsed);
    },
  };
}
