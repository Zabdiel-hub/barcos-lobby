// Monta la bahía de Golfito: relieve, árboles, objetos, bancos de pesca, aves y expansiones.
import * as THREE from '../three.js';
import { DRY } from '../visual/living.js';
import { createBuilder, rope } from '../visual/geometry.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';
import { PALETTE } from '../visual/settings.js';
import { SPECIES } from '../fishing/species.js';
import { BUOY } from '../buoys/job.js';
import { createPlane } from '../chart/plane.js';
import { createArea } from './area.js';
import { createBirds } from './birds.js';
import { createColony } from './colony.js';
import { createCanopyTexture } from './canopy.js';
import { createFoliage, plantTrees } from './foliage.js';
import { createGarden } from './garden.js';
import { rehearse } from './rehearse.js';
import { buildRocks } from './rocks.js';
import { createForest } from './forest.js';
import { propRegistry as catalogue } from './golfito_props.js';
import { createHabitat } from './habitat.js';
import { createMist } from './mist.js';
import { loadModel } from './models.js';
import { smooth } from './noise.js';
import { createRelief } from './relief.js';
import { createBayTexture, createTerrain } from './terrain.js';

const NEAR = 24;
const WET = 0.05; // altura a partir de la cual solidMaterial.js no dibuja nada bajo el agua
// Fuera de los bancos, lo que pica depende del agua (listas en waters, golfito_map.json).
const PIER = 3.2;     // hasta aquí de un muelle, sus peces: unos 70 m
const MANGROVE = 4.5; // de las raíces: unos 100 m
const BEACH = 4;      // de la orilla: unos 90 m

/** Descarga los datos del mapa. Se revisan siempre para no mezclar versiones. */
export async function loadGolfito() {
  const get = async (file) => {
    const response = await fetch(new URL(file, import.meta.url), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`mapa: ${file} ${response.status}`);
    return response;
  };
  const map = await (await get('golfito_map.json')).json();
  const relief = createRelief(map, await (await get(map.grid.file)).arrayBuffer());
  // La boya de la primera misión se coloca con sus coordenadas del plano: src/buoys/job.js.
  const [x, z] = createPlane(relief).toWorld(BUOY);
  map.expansions[0].props.push({ id: 'boya_averiada', type: 'nav_buoy', pos: relief.toReal(x, z), color: 'red', unlit: true });
  return { map, relief };
}

/** Reglas de la bahía sin dibujo: por dónde se navega, qué pica y qué está abierto. */
export function createRules(map, relief, propRegistry = catalogue) {
  const { toWorld, scale: S } = relief;
  const area = createArea(relief.shore);
  const start = [0, 0];
  for (const l of map.limits) area.addLine({ ...l, from: toWorld(l.from), to: toWorld(l.to), inside: start });
  const ctx = { toWorld, relief, M: map.prop_scale };
  const props = [];
  const zones = [];
  const landmarks = [];
  const open = new Set();
  for (const exp of map.expansions) {
    if (exp.unlocked_by_default) open.add(exp.id);
    if (exp.gate) {
      const text = `${exp.name}: pesca ${exp.unlock_species} especies para entrar`;
      area.addLine({ id: exp.id, from: toWorld(exp.gate.from), to: toWorld(exp.gate.to), inside: start, text });
      area.setLine(exp.id, !exp.unlocked_by_default);
    }
    for (const p of exp.props) {
      const make = propRegistry[p.type];
      if (!make) throw new Error(`tipo de objeto desconocido: ${p.type}`);
      const prop = { ...p, expansion: exp.id, ...make(p, ctx) };
      for (const o of prop.obstacles) {
        o.off = !open.has(exp.id);
        area.addObstacle(o);
      }
      props.push(prop);
    }
    const put = (list, out) => {
      for (const item of list) {
        const [x, z] = toWorld(item.pos);
        out.push({ ...item, x, z, r: item.radius * S, expansion: exp.id });
      }
    };
    put(exp.fishing_zones, zones);
    put(exp.landmarks, landmarks);
  }
  const people = props.flatMap((p) => [
    ...(p.spots ?? []).map((h) => [h.x, h.z]),
    ...(p.type.startsWith('pier') ? p.path.map(toWorld) : []),
  ]);
  const habitat = createHabitat({ shore: relief.shore, mud: relief.mud, people, bank: zones.find((z) => z.id === 'spot_boca') });
  const piers = props.filter((p) => p.type.startsWith('pier')).map((p) => ({ expansion: p.expansion, points: p.path.map(toWorld) }));
  const nearPier = (x, z) => piers.some(({ expansion, points }) => open.has(expansion) && points.some(([bx, bz], i) => {
    if (!i) return false;
    const [ax, az] = points[i - 1];
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    return Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < PIER;
  }));
  /** Tipo de agua en un punto: mangrove, pier, beach u open. */
  const waterAt = (x, z) => (habitat.mangrove(x, z, MANGROVE) ? 'mangrove' : nearPier(x, z) ? 'pier' : relief.shore(x, z) > -BEACH ? 'beach' : 'open');
  const lists = new Map([...zones.map((z) => [z.id, z.species]), ...Object.entries(map.waters).map(([id, w]) => [id, w.species])].map(([id, names]) => [id, names.map((name) => {
    const s = SPECIES.find((one) => one.id === name);
    if (!s) throw new Error(`especie desconocida: ${name}`);
    return s;
  })]));
  const inside = (list, x, z) => list.find((o) => open.has(o.expansion) && Math.hypot(x - o.x, z - o.z) < o.r) ?? null;
  return {
    relief, area, props, zones, landmarks, habitat, waterAt,
    /** Dónde vive una especie: { banks: bancos con su expansión, waters: tipos de agua }. */
    whereIs: (id) => ({
      banks: zones.filter((z) => z.species.includes(id)),
      waters: Object.values(map.waters).filter((w) => w.species.includes(id)).map((w) => w.name),
    }),
    isOpen: (id) => open.has(id),
    zoneAt: (x, z) => inside(zones, x, z),
    landmarkAt: (x, z) => inside(landmarks, x, z),
    speciesAt: (x, z) => lists.get(inside(zones, x, z)?.id ?? waterAt(x, z)),
    /** En los bancos se espera la mitad; entre raíces y pilotes, algo menos que en mar abierto. */
    patience: (x, z) => (inside(zones, x, z) ? 0.55 : ['mangrove', 'pier'].includes(waterAt(x, z)) ? 0.85 : 1.15),
    setExpansionUnlocked(id, on) {
      if (on) open.add(id); else open.delete(id);
      area.setLine(id, !on);
      for (const p of props) if (p.expansion === id) for (const o of p.obstacles) o.off = !on;
    },
  };
}

/**
 * options: { relief, shared, absorption, showLockedPreview }.
 * showLockedPreview: deja ver la selva y el relieve de una expansión cerrada (nunca sus objetos).
 */
export function buildGolfitoWorld(scene, map, propRegistry = catalogue, options = {}) {
  const { relief, shared, absorption, showLockedPreview = true } = options;
  const rules = createRules(map, relief, propRegistry);
  const root = new THREE.Group();
  root.name = 'GolfitoWorldRoot';
  scene.add(root);

  const canopy = createCanopyTexture();
  const terrain = createTerrain(relief, shared, canopy);
  root.add(terrain.group);

  const houses = rules.props.flatMap((p) => p.spots ?? []);
  const clear = [
    ...houses.map((h) => [h.x, h.z, 1.7]),
    ...rules.props.filter((p) => p.type.startsWith('pier')).flatMap((p) => p.path.map((q) => [...relief.toWorld(q), 1.6])),
  ];
  const keep = (x, z) => clear.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r);
  const perches = rules.props.flatMap((p) => p.perches ?? []);
  const trees = plantTrees(relief, keep) // las matas no se meten entre los pelícanos
    .filter((t) => !t.landmark || t.kind === 'broad' || perches.every((p) => Math.hypot(t.x - p.x, t.z - p.z) > 0.25 + 0.5 * t.size));
  // ¿A qué lado de la barrera queda cada árbol?
  for (const exp of map.expansions) {
    if (!exp.gate) continue;
    const [ax, az] = relief.toWorld(exp.gate.from);
    const [bx, bz] = relief.toWorld(exp.gate.to);
    const side = (x, z) => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
    for (const t of trees) if (side(t.x, t.z) !== side(0, 0)) t.expansion = exp.id;
  }
  const foliage = createFoliage(trees, shared, canopy);
  root.add(foliage.group);
  const garden = createGarden(relief, shared, canopy, rules.props.filter((p) => p.rocks && relief.groves.length).map((p) => ({ grove: relief.groves[0], rocks: p.rocks, expansion: p.expansion })));
  root.add(garden.group);
  const forest = createForest(relief, shared, terrain.tiles, (x, z) => clear.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 1.25));
  root.add(forest.group, createMist(relief, shared));

  const uniforms = { uAbsorption: absorption };
  const fixed = createSolidMaterial(shared, { defines: { TOWN: '' }, uniforms: { ...uniforms, uMap: { value: null } } });
  const shaded = createSolidMaterial(shared, { defines: { TOWN: '', SHADED: '', TALKER: '', OUTDOOR: '' }, uniforms: { ...uniforms, uMap: { value: null } } }); // recibe la sombra de los animales
  const floating = createSolidMaterial(shared, { defines: { TOWN: '', FLOATING: '' }, uniforms: { ...uniforms, uMap: { value: null } } });
  const ledge = rules.props.find((p) => p.rocks);
  if (ledge) root.add(rehearse(new THREE.Mesh(buildRocks(ledge.rocks.slice(0, 1), false), shaded)));
  const pieces = [];
  const matrix = new THREE.Matrix4();
  for (const prop of rules.props) {
    for (const piece of prop.pieces) {
      const material = prop.floating ? floating : piece.shaded ? shaded : fixed;
      const mesh = prop.floating ? new THREE.InstancedMesh(new THREE.BufferGeometry(), material, 1) : new THREE.Mesh(new THREE.BufferGeometry(), material);
      if (prop.floating) {
        const { x, z, turn } = prop.floating;
        mesh.setMatrixAt(0, matrix.makeRotationY(turn).setPosition(x, 0, z));
      }
      mesh.layers.enable(1);
      mesh.visible = false;
      mesh.userData = { propId: prop.id, propType: prop.type, expansionId: prop.expansion };
      root.add(mesh);
      pieces.push({ ...piece, prop, mesh, shapes: [], shown: null });
    }
    // Modelo propio: por id o por tipo. Si falla, se queda el hecho con código.
    const model = map.models?.[prop.id] ?? map.models?.[prop.type];
    if (model && (prop.pos || prop.floating)) useModel(prop, model);
  }

  async function useModel(prop, { url, scale = 1, rot_y = 0, y = 0 }) {
    try {
      const { geometry, map: picture } = await loadModel(new URL(url, new URL('./', import.meta.url)).href, map.prop_scale * scale);
      const [x, z] = relief.toWorld(prop.pos);
      geometry.rotateY(rot_y).translate(0, y, 0);
      if (!prop.floating) geometry.rotateY(prop.rot_y ?? 0).translate(x, 0, z);
      for (const piece of pieces) {
        if (piece.prop !== prop) continue;
        piece.shapes = [geometry, geometry];
        piece.shown = null;
        if (picture) {
          piece.mesh.material = piece.mesh.material.clone();
          Object.assign(piece.mesh.material.uniforms, shared, uniforms, { uMap: { value: picture } });
        }
      }
    } catch (error) {
      console.warn(`Modelo de ${prop.id} no cargado; se usa el del juego.`, error);
    }
  }

  // Líneas de boyas: la puerta de cada expansión y los límites del mapa.
  const fences = [];
  const buoy = createBuilder();
  buoy.add(new THREE.SphereGeometry(0.17, 16, 11), { color: PALETTE.buoy, kind: KIND.plastic, band: (x, y) => 0.03 - Math.abs(y - 0.06) });
  const buoyShape = buoy.build();
  function fence(id, from, to) {
    const [ax, az] = relief.toWorld(from);
    const [bx, bz] = relief.toWorld(to);
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 1.1);
    const spots = [];
    const cord = createBuilder();
    for (let i = 0; i <= count; i++) {
      const x = ax + ((bx - ax) * i) / count;
      const z = az + ((bz - az) * i) / count;
      if (relief.shore(x, z) < 0.3) spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(buoyShape, floating, spots.length);
    spots.forEach(([x, z], i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
      const next = spots[i + 1];
      if (next) cord.add(rope([[x, 0.02, z], [(x + next[0]) / 2, -0.03, (z + next[1]) / 2], [next[0], 0.02, next[1]]], 0.014, 5, 4), { color: PALETTE.pileRope, kind: KIND.rope });
    });
    mesh.layers.enable(1);
    const group = new THREE.Group();
    group.add(mesh, new THREE.Mesh(cord.build(), fixed));
    root.add(group);
    fences.push({ id, group });
  }
  for (const l of map.limits) fence(null, l.from, l.to);
  for (const exp of map.expansions) if (exp.gate) fence(exp.id, exp.gate.from, exp.gate.to);

  const birds = createBirds(shared, absorption, [
    ...rules.zones.map((z) => ({ x: z.x, z: z.z, radius: 4.5, height: 3.4, count: 7, expansion: z.expansion })),
    ...rules.props.filter((p) => p.type === 'bird_island_cluster').map((p) => {
      const [x, z] = relief.toWorld(p.pos);
      return { x, z, radius: 6, height: 5, count: 9, expansion: p.expansion };
    }),
    { x: 0, z: -8, radius: 9, height: 6.5, count: 6, expansion: map.expansions[0].id },
  ]);
  const colony = createColony(shared, absorption, rules.props.flatMap((p) => (p.perches ?? []).map((b) => ({ ...b, expansion: p.expansion }))));
  root.add(birds.group, colony.group);

  function refresh() {
    for (const f of fences) f.group.visible = !f.id || !rules.isOpen(f.id);
    birds.show(rules.isOpen);
    colony.show(rules.isOpen);
    garden.show(rules.isOpen);
    dirty = true;
  }
  let dirty = true;
  let turn = 0;
  let reach = { terrain: [16, 60], trees: [15, 75], forest: 1, props: 110 };
  const seen = (t) => showLockedPreview || !t.expansion || rules.isOpen(t.expansion);

  /** Elige el nivel de detalle de todo. all: crea de una vez lo que falte (durante la carga). */
  function detail(x, z, all) {
    terrain.update(x, z, reach.terrain, all);
    birds.update(x, z);
    colony.near(x, z);
    forest.update(x, z, reach.forest, all);
    foliage.update(x, z, reach.trees, seen, dirty);
    let built = false;
    for (const p of pieces) {
      const d = Math.hypot(p.x - x, p.z - z);
      const visible = rules.isOpen(p.prop.expansion) && d < reach.props;
      const near = d < (p.shown === 0 ? NEAR + 3 : NEAR) ? 0 : 1;
      if (visible && near !== p.shown) {
        if (p.shapes[near] || all || !built) {
          if (!p.shapes[near]) {
            p.shapes[near] = p.build(near === 0);
            built = true;
          }
          p.mesh.geometry = p.shapes[near];
          if (p.mesh.isInstancedMesh) p.mesh.boundingSphere = null;
          else { // lo que no llega al agua se refleja, pero no hay que dibujarlo también bajo ella
            const { geometry, layers } = p.mesh;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            const dry = geometry.boundingBox.min.y > WET;
            layers.set(0);
            layers.enable(dry ? DRY : 1);
          }
          p.shown = near;
        }
      }
      p.mesh.visible = visible && p.shown !== null;
    }
    dirty = false;
  }
  refresh();
  // Nada de esto cambia de sitio (las olas y el vuelo van en los shaders): no hace falta recalcularlo.
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });


  return {
    ...rules, root, relief, terrain, foliage, colony, bay: createBayTexture(relief),
    setQuality({ worldReach }) {
      reach = worldReach;
      dirty = true;
    },
    setExpansionUnlocked(id, on) {
      rules.setExpansionUnlocked(id, on);
      refresh();
    },
    detail,
    /** Un gesto de un pelícano de la isla: ask(cuál, gesto, s). */
    askBird: colony.ask,
    /** Con la cámara ya colocada: qué árboles y plantas se ven, y con cuánto detalle. */
    aim(camera) {
      foliage.aim(camera);
      garden.aim(camera);
    },
    /** idle: en el menú se adelantan las mallas lejanas, una por fotograma, para que luego no den tirones. */
    update(pose, idle) {
      detail(pose.x, pose.z, false);
      if (!idle || ++turn % 3) return;
      const next = pieces.find((p) => !p.shapes[1] && rules.isOpen(p.prop.expansion));
      if (next) next.shapes[1] = next.build(false);
    },
    /** Altura del terreno, para que la cámara no lo atraviese. */
    ground: (x, z) => relief.ground(x, z) + smooth(0.35, 0.6, relief.mud(x, z)) * smooth(-1.4, -0.4, relief.shore(x, z)) * smooth(4, 2.6, relief.shore(x, z)) * 0.9 + (relief.groveAt(x, z) ? smooth(-0.8, 0, relief.shore(x, z)) * 0.8 : 0), // y las copas del manglar
  };
}
