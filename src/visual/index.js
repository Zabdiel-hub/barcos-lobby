// Capa de presentación. Recibe el estado de la simulación en modo lectura y dibuja.
import * as THREE from '../three.js';
import { createBackdrop } from './backdrop.js';
import { createBolt } from './bolt.js';
import { updateLiving } from './detail.js';
import { createSoftShadow } from './living.js';
import { createLampLight } from './lamp.js';
import { createMirror } from './mirror.js';
import { createMotion } from './motion.js';
import { createNoiseTexture } from './noise.js';
import { createPanga } from './panga.js';
import { createPerimeter } from './perimeter.js';
import { createPlume } from './plume.js';
import { createPost } from './post.js';
import { createQualityControl } from './quality.js';
import { createRain } from './rain.js';
import { AIR, WATER } from './settings.js';
import { createSharedUniforms } from './shared.js';
import { createSky } from './sky.js';
import { createSpray } from './spray.js';
import { createStage } from './stage.js';
import { createWake } from './wake.js';
import { createWater } from './water.js';
import { setSwell } from './waves.js';

const MENU_PIXELS = 3.2e6; // el fondo del inicio va a toda resolución, sea cual sea la calidad

export function createPresentation({ cover, canvas, gl, qualityPanel, lobby, camera, buildWorld }) {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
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

  const noise = createNoiseTexture();
  const shared = createSharedUniforms(noise, lobby);
  const sky = createSky(shared);
  const absorption = { value: WATER.absorption };
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false; // se dibuja cuatro veces por fotograma: basta con colocarlo todo una
  const panga = createPanga(shared, absorption);
  const wake = createWake(renderer);
  const mirror = createMirror(renderer);
  // El mapa, o el lobby de prueba si no hay.
  const world = buildWorld?.(scene, { shared, absorption }) ?? null;
  if (world) shared.uAir.value = AIR;
  const water = createWater(shared, wake, mirror, world?.bay ?? null);
  const spray = createSpray(shared);
  const perimeter = world ? world.root : createPerimeter(shared, absorption, lobby);
  const post = createPost(renderer, shared);
  const shadow = createSoftShadow(renderer, shared);
  const move = createMotion();
  const lampLight = createLampLight(shared);
  const rain = createRain(shared);
  const plume = createPlume(shared);
  const bolt = createBolt(shared);
  rain.addObject(panga.group, panga.full.geometry, 230, { keep: panga.exposed });
  rain.addWorld(scene, perimeter.userData.instanced ?? []);
  const stage = createStage(renderer, noise);
  scene.add(panga.group, perimeter, water.mesh, spray.points);

  let preset = null;
  let scale = 1;
  let time = 0;
  let fov = 0;
  let backdrop = createBackdrop(renderer, cover);
  let started = false; // ya se dibuja
  let calm = false;    // hablando: barco y cámara quietos
  let beat = 0;
  let stale = false;   // hay que cambiar de tamaño en el próximo fotograma
  let menuSize = ''; // tamaño con el que se preparó el fondo del inicio

  function resize() {
    menuSize = '';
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
    shared.uShadeTune.value.w = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    rain.setSize(width, height, camera.fov);
    plume.setSize(width, height, camera.fov);
    bolt.setSize(width, height);
    fov = camera.fov;
  }

  /**
   * Cambiar el tamaño del lienzo lo borra. Si se hiciera después de dibujar, ese fotograma saldría en blanco:
   * un destello cada vez que se ajusta la resolución. Por eso se hace justo antes de dibujar el siguiente.
   */
  function refit() {
    if (started) stale = true; else resize();
  }

  /** Toda la resolución de la pantalla, para el inicio. */
  function fitMenu() {
    const size = `${innerWidth}x${innerHeight}`;
    if (menuSize === size) return;
    menuSize = size;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5, Math.sqrt(MENU_PIXELS / (innerWidth * innerHeight))));
    renderer.setSize(innerWidth, innerHeight, false);
  }

  const quality = createQualityControl(qualityPanel, {
    onScale(next) {
      scale = next;
      refit();
    },
    onQuality(next) {
      preset = next;
      post.setQuality(next);
      wake.setResolution(next.wakeResolution);
      water.setQuality(next);
      mirror.setLand(Boolean(world && next.mirrorLand));
      world?.setQuality(next);
      spray.setLimit(next.spray);
      rain.setLimit(next.rain);
      panga.setDetailed(next.detailedBoat);
      refit();
    },
  });
  addEventListener('resize', refit);

  return {
    /** Lo que necesita otra capa visual para añadir objetos a la escena. */
    scene, shared, absorption, rain, plume, world,
    /** Mientras se habla, sombra y reflejo se turnan: con todo quieto no se nota y queda tiempo para el personaje. */
    set calm(on) { calm = on; },
    /** El barco, para montar cosas en él. */
    boat: panga.group,
    /** Bancas a los lados y pasillo, para «Jugar en el mismo bote». */
    setSharedDeck: panga.setShared,
    /** Barco de otro jugador: src/party/fleet.js. */
    copyBoat: panga.copy,
    /** Ponerle un aspecto de src/skins, o null. Lo usa src/skins/wardrobe.js. */
    wearSkin: panga.wear,
    /** El barco para un retrato: src/inventory/portraits.js. */
    boatModel: panga.model,
    rudder: panga.rudder,
    lampLight,
    /** Pone la hora del ciclo, para que toda la sala vea el mismo cielo. */
    setTime: sky.setTime,
    /** Enfoca la sombra suave en otro ser vivo: { x, y, z, radius }, o null para el barco. */
    focusShadow: shadow.focus,
    /** Desenfoque de objetivo: distancia enfocada o null. */
    focusLens: post.setFocus,
    /** Hora del ciclo de día, 0..1. */
    get time() { return sky.time; },
    /** Lluvia, 0..1: para el sonido. */
    get raining() { return sky.rain; },

    /**
     * Compila los efectos de uno en uno: la página sigue viva, se ve el avance y, si la gráfica
     * se cae, se sabe con cuál. stage(texto) devuelve una promesa que deja pintar la pantalla.
     */
    async prepare(stage) {
      const checked = new Set();
      const run = async (name, compile) => {
        await stage(name);
        compile();
        // Preguntar por el enlace obliga a terminarlo aquí. No usar compileAsync: si la gráfica
        // no contesta, espera para siempre (en iPhone la carga se quedaba colgada).
        for (const { program } of renderer.info.programs) {
          if (!checked.has(program)) gl.getProgramParameter(program, gl.LINK_STATUS);
          checked.add(program);
        }
        if (gl.isContextLost()) throw new Error('gráficos cortados');
      };
      const compileScene = (object) => () => {
        renderer.setRenderTarget(post.target);
        renderer.compile(object, camera, scene);
      };
      await run('la estela', wake.compile);
      await run('el barco', compileScene(panga.group));
      await run(world ? 'la bahía' : 'el muelle', compileScene(perimeter));
      await run('el agua', compileScene(water.mesh));
      await run('la pesca', compileScene(scene));
      await run('la luz', () => {
        backdrop.compile();
        post.compile();
        renderer.setRenderTarget(post.mixed);
        rain.compile(renderer, camera);
        plume.compile(renderer, camera);
        bolt.compile(renderer, camera, post.mixed);
      });
      renderer.setRenderTarget(null);
      await stage('la primera imagen');
    },

    /** ¿Ha llegado imagen a la pantalla? Llamar justo después de render(). */
    visible() {
      const pixel = new Uint8Array(4);
      const { width, height } = renderer.domElement;
      gl.readPixels(width >> 1, height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel[3] > 0 && pixel[0] + pixel[1] + pixel[2] > 0;
    },

    /** Impacto en el agua: gotas, anillos y una onda en la estela. */
    splash(x, z, strength) {
      spray.burst(x, z, strength);
      water.ring(x, z, strength);
      wake.drop(x, z, -0.05 * strength, 0.75 * strength);
    },
    /** Golpe enorme y lejano: el oleaje entra por ese lado de la ventana de la estela. */
    shakeWater(x, z) {
      const { x: cx, y: cz } = wake.center.value;
      const k = 11.6 / Math.max(Math.abs(x - cx), Math.abs(z - cz), 11.6);
      wake.drop(cx + (x - cx) * k, cz + (z - cz) * k, -0.12, 0.4);
      water.ring(x, z, 1);
    },
    /** Cae un rayo en el mar. */
    strike({ x, z, distance }) {
      bolt.strike(x, z, distance);
      spray.burst(x, z, 1);
      water.ring(x, z, 1);
    },
    /** Una gota que cae desde la altura y. */
    drip(x, y, z) {
      spray.drip(x, y, z);
      wake.drop(x, z, -0.006, 0);
    },
    /** Algo nada a ras de agua: estela y espuma según la fuerza (0..1). */
    churn(x, z, strength) {
      wake.drop(x, z, 0.014 * strength, strength > 0.35 ? strength * 0.95 : 0);
    },

    /** Un fotograma de la pantalla de inicio; true si ya se puede enseñar. Mientras tanto se van preparando las mallas del mundo. */
    renderMenu(dt, pose) {
      fitMenu();
      world?.update(pose, true);
      return backdrop.render(dt);
    },
    /** Personajes y retratos de objetos: src/visual/stage.js. */
    stage,
    /** Solo los personajes, a pantalla completa. windows: como en stage.render. */
    renderStage(dt, windows) {
      if (backdrop) fitMenu();
      stage.render(dt, windows, true);
    },
    /** Se acabó el inicio: devuelve la resolución del juego. */
    leaveMenu() {
      backdrop.dispose();
      backdrop = null;
      refit();
    },

    /**
     * pose: posición interpolada · boat e input: solo lectura · elapsed: tiempo real del fotograma.
     * placeCamera(casco): se llama con el barco ya colocado y antes de dibujar.
     * idle: en el menú, hay tiempo para preparar mallas.
     */
    render(pose, boat, input, dt, elapsed, placeCamera, idle = false) {
      started = true;
      if (stale) {
        stale = false;
        resize();
      }
      time += dt;
      shared.uTime.value = time;
      sky.update(dt);
      setSwell(shared.uWeather.value.x);
      bolt.update(dt);
      rain.update();
      shared.uBoat.value.set(pose.x, pose.z, Math.sin(pose.heading), Math.cos(pose.heading));

      const motion = move(pose, boat, input, time, dt);
      panga.group.position.set(pose.x, motion.heave, pose.z);
      panga.group.rotation.set(motion.pitch, pose.heading, motion.roll);
      panga.rudder.rotation.y = -boat.rudder * 0.6;
      panga.sync();
      lampLight.update(dt);
      lampLight.hang(panga.lamp, motion, shared.uLampA);
      placeCamera(panga.group);
      if (camera.fov !== fov) {
        fov = camera.fov;
        post.setLens(renderer.domElement.height, fov);
        spray.setSize(renderer.domElement.height, fov);
        shared.uShadeTune.value.w = (2 * Math.tan((fov * Math.PI) / 360)) / renderer.domElement.height;
        rain.setSize(renderer.domElement.width, renderer.domElement.height, fov);
        plume.setSize(renderer.domElement.width, renderer.domElement.height, fov);
      }

      world?.update(pose, idle);
      water.follow(pose.x, pose.z);
      wake.update(pose, motion.foam, dt);
      spray.update(pose, motion, dt);
      plume.update(dt);
      camera.updateMatrixWorld();
      world?.aim(camera);
      scene.updateMatrixWorld();
      updateLiving(camera, 1 / shared.uShadeTune.value.w);
      beat ^= 1;
      if (!calm || beat) shadow.render(scene, camera, panga.group);
      if (!calm || !beat) mirror.render(scene, camera);
      post.render(scene, camera, (depth) => {
        plume.draw(renderer, camera, depth);
        rain.draw(renderer, camera, depth);
        bolt.draw(renderer, camera, depth);
      });
      quality.sample(elapsed);
    },
  };
}
