// manos-pescador.js — manos realistas para pesca en primera persona (Three.js)
// Sin archivos externos: la piel es UNA sola malla continua por mano, generada a
// partir de un campo de distancias (huesos + carne) y luego "skinned" a 17 huesos.
// Unidades: centimetros. Si tu juego usa metros, escala el grupo por 0.01.
// Espacio de la mano: origen = muneca, +Y = hacia los dedos, +Z = dorso, +X = lado del pulgar
// (esa es la mano IZQUIERDA; la derecha se genera reflejando X).
import * as THREE from '../../three.js'; // la copia del juego (0.170)

/* ---------- vectores ligeros ---------- */
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => mul(a, 1 / (len(a) || 1));
const mix = (a, b, t) => add(mul(a, 1 - t), b, t);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const RAD = Math.PI / 180;

/* ---------- anatomia (mano adulta, ~19 cm) ---------- */
export const ANATOMIA = {
  // base = articulacion con la muneca, mcp = nudillo, L = falanges, r = radios nudillo/PIP/DIP/yema
  dedos: [
    { n: 'indice',  base: [1.5, 2.4, 0.0],  mcp: [2.75, 9.0, 0.2],  L: [4.3, 2.55, 1.75], r: [0.98, 0.87, 0.76, 0.66] },
    { n: 'medio',   base: [0.45, 2.5, 0.2], mcp: [0.75, 9.35, 0.5], L: [4.7, 2.95, 1.85], r: [1.0, 0.89, 0.78, 0.68] },
    { n: 'anular',  base: [-0.65, 2.4, 0.1], mcp: [-1.2, 8.9, 0.3], L: [4.35, 2.75, 1.85], r: [0.95, 0.84, 0.74, 0.64] },
    { n: 'menique', base: [-1.6, 2.2, -0.15], mcp: [-2.95, 8.05, -0.1], L: [3.45, 2.0, 1.6], r: [0.86, 0.73, 0.64, 0.55] },
  ],
  pulgar: { cmc: [2.0, 1.7, -0.9], L: [4.5, 3.3, 2.1], r: [1.35, 1.12, 0.98, 0.78] },
};

/* ---------- cinematica directa ---------- */
// flexion: la direccion d gira hacia la yema n
function cadena(p, d, n, L, ang, primero) {
  const s = [];
  for (let i = 0; i < 3; i++) {
    const a = (i === 0 && primero) ? 0 : ang[i] * RAD, c = Math.cos(a), k = Math.sin(a);
    const d2 = add(mul(d, c), n, k), n2 = add(mul(n, c), d, -k);
    d = d2; n = n2;
    const q = add(p, d, L[i]);
    s.push({ a: p, b: q, d, n, flex: ang[i] });
    p = q;
  }
  return s;
}
export function cinematica(pose) {
  const out = [];
  ANATOMIA.dedos.forEach((f, i) => {
    const q = pose.dedos[i], sp = q.sep * RAD;
    out.push(cadena(f.mcp, [Math.sin(sp), Math.cos(sp), 0], [0, 0, -1], f.L, q.flex));
  });
  const t = ANATOMIA.pulgar, q = pose.pulgar, az = q.az * RAD, el = q.el * RAD;
  const m = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), -Math.sin(el)];
  let n0 = [-1, 0, -0.35]; n0 = norm(add(n0, m, -dot(n0, m)));
  const w = cross(m, n0), ro = q.giro * RAD;
  const n = add(mul(n0, Math.cos(ro)), w, Math.sin(ro));
  out.push(cadena(t.cmc, m, n, t.L, [0, q.flex[0], q.flex[1]], true));
  return out;
}

/* ---------- campos de distancia ---------- */
function cono(a, b, r1, r2) {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az;
  const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il = 1 / l2, srr = Math.sign(rr) * rr * rr;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, u = px * bx + py * by + pz * bz, v = u - l2;
    const qx = px * l2 - bx * u, qy = py * l2 - by * u, qz = pz * l2 - bz * u;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = u * u * l2, z2 = v * v * l2, k = srr * x2;
    if (Math.sign(v) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il - r2;
    if (Math.sign(u) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il - r1;
    return (Math.sqrt(x2 * a2 * il) + u * rr) * il - r1;
  };
}
function elipsoide(c, X, Y, Z, rx, ry, rz) {
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const u = px * X[0] + py * X[1] + pz * X[2], v = px * Y[0] + py * Y[1] + pz * Y[2], w = px * Z[0] + py * Z[1] + pz * Z[2];
    const k0 = Math.hypot(u / rx, v / ry, w / rz), k1 = Math.hypot(u / (rx * rx), v / (ry * ry), w / (rz * rz));
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

function crearCampo(pose, antebrazo) {
  const S = cinematica(pose), D = ANATOMIA.dedos, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  /* antebrazo y muneca */
  const fd = norm(antebrazo);                       // hacia el codo
  const fx = norm(add(X, fd, -dot(X, fd))), fz = norm(cross(fx, mul(fd, -1)));
  const P = (t, x, z) => add(add(mul(fd, t), fx, x), fz, z);
  const brazo = [
    cono([1.05, 1.0, -0.3], P(3.0, 1.05, -0.1), 1.62, 1.72), cono(P(3, 1.05, -0.1), P(17, 1.5, -0.1), 1.72, 2.6),
    cono([-1.0, 1.0, -0.3], P(3.0, -1.05, -0.1), 1.55, 1.66), cono(P(3, -1.05, -0.1), P(17, -1.5, -0.1), 1.66, 2.5),
  ];
  const cubito = elipsoide(P(1.9, -1.75, 0.95), fx, fd, fz, 0.8, 0.95, 0.75);
  /* palma */
  const palma = [];
  D.forEach((f, i) => {
    palma.push([cono(add(f.base, [0, 0, -0.25]), add(f.mcp, [0, -0.35, -0.22]), 1.18, f.r[0] * 1.0), 0.75]);
    palma.push([cono(add(f.base, [0, 0.8, -1.1]), add(f.mcp, [0, -1.0, -1.0]), 1.0, 0.82), 0.8]);
  });
  palma.push([elipsoide([-2.35, 4.2, -1.05], X, norm([-0.12, 1, 0]), Z, 1.45, 3.1, 1.35), 0.8]);   // hipotenar
  const T = S[4], tn = ANATOMIA.pulgar;
  const tz = cross(T[0].d, T[0].n);
  const tenar = elipsoide(add(mix(T[0].a, T[0].b, 0.42), T[0].n, 0.35), T[0].d, T[0].n, tz, 2.75, 1.45, 1.5);
  const primerInter = cono(add(mix(T[0].a, T[0].b, 0.62), [0, 0, 0]), mix(D[0].base, D[0].mcp, 0.62), 0.85, 0.75); // piel pulgar-indice
  /* tendones extensores: apenas se insinuan bajo la piel */
  const tend = D.map((f, i) => cono(add(mul(f.base, 0.55), [0, 1.1, 0.95]), add(f.mcp, [0, -0.7, f.r[0] * 0.62]), 0.2, 0.3));
  /* un dedo: falanges, articulaciones, yema */
  const dedos = S.map((s, i) => {
    const th = i === 4, r = th ? tn.r : D[i].r, lat = cross(s[2].d, s[2].n);
    const prox = th ? cono(s[0].a, s[0].b, r[0], r[1]) : null;
    const f1 = th ? cono(s[1].a, s[1].b, r[1] * 0.98, r[2] * 0.94) : cono(s[0].a, s[0].b, r[0] * 0.96, r[1] * 0.96);
    const f2 = th ? null : cono(s[1].a, s[1].b, r[1] * 0.95, r[2] * 0.97);
    const L = th ? s[2] : s[2], lar = len(sub(L.b, L.a));
    const f3 = cono(L.a, add(L.b, L.n, 0.02), r[2] * 0.95, r[3] * 0.88);
    const yema = elipsoide(add(mix(L.a, L.b, 0.66), L.n, r[3] * 0.2), L.d, L.n, lat, lar * 0.62, r[3] * 0.98, r[3] * (th ? 1.18 : 1.07));
    // condilos: la articulacion es un poco mas ancha que la falange
    const cond = (p, sg, rr, k) => { const l = cross(sg.d, sg.n); return elipsoide(add(p, sg.n, -rr * 0.08), sg.d, sg.n, l, rr * 1.05, rr * 0.93, rr * k); };
    const c1 = th ? cond(s[1].a, s[1], r[1], 1.02) : cond(s[1].a, s[1], r[1], 1.0);
    const c2 = cond(L.a, L, r[2], 1.0);
    // carne de la primera falange por el lado de la palma
    const gordo = th ? null : elipsoide(add(mix(s[0].a, s[0].b, 0.5), s[0].n, 0.18), s[0].d, s[0].n, cross(s[0].d, s[0].n), s[0] && D[i].L[0] * 0.42, r[1] * 0.9, r[1] * 0.98);
    const arrugas = th ? [[s[2], 0.75]] : [[s[1], 1], [s[2], 0.6]];
    const base = (x, y, z) => {
      let a = f1(x, y, z), b = th ? prox(x, y, z) : f2(x, y, z), c = f3(x, y, z);
      if (gordo) a = smin(a, gordo(x, y, z), 0.3);
      a = smin(a, c1(x, y, z), 0.22);
      let d;
      if (th) d = smin(smin(b, a, 0.35), smin(c, c2(x, y, z), 0.2), 0.22);
      else d = smin(smin(a, smin(b, c2(x, y, z), 0.2), 0.2), c, 0.2);
      d = smin(d, yema(x, y, z), 0.25);
      if (d < 0.35 && d > -0.35) {
        for (const [g, amp] of arrugas) {                      // pliegues de la piel sobre cada articulacion
          const px = x - g.a[0], py = y - g.a[1], pz = z - g.a[2];
          const u = px * g.d[0] + py * g.d[1] + pz * g.d[2], w = px * g.n[0] + py * g.n[1] + pz * g.n[2];
          const uu = u + w * Math.tan(g.flex * RAD * 0.5) * (w < 0 ? 1 : 0);
          if (uu > -0.9 && uu < 0.9) {
            const e = Math.exp(-uu * uu * 5);
            if (w < -0.15) d += amp * 0.024 * (1.15 - g.flex / 110) * e * (0.5 + 0.5 * Math.cos(uu * 21)) * smooth(-0.15, -0.5, w);
            else if (w > 0.1) d += amp * 0.05 * Math.exp(-uu * uu * 90) * smooth(0.1, 0.4, w);
          }
        }
      }
      return d;
    };
    const ce = mul(s.reduce((t, g) => add(t, g.b), s[0].a), 0.25), ra = Math.max(len(sub(s[0].a, ce)), ...s.map(g => len(sub(g.b, ce)))) + r[0] + 0.3;
    const lejos = (x, y, z) => Math.hypot(x - ce[0], y - ce[1], z - ce[2]) - ra;
    return { base, f1, f2, f3, prox, s, r, yema, lejos };
  });
  /* membranas entre dedos */
  const web = [0, 1, 2].map(i => cono(add(mix(S[i][0].a, S[i][0].b, 0.3), S[i][0].n, 0.25), add(mix(S[i + 1][0].a, S[i + 1][0].b, 0.32), S[i + 1][0].n, 0.25), 0.5, 0.48));

  const campoPalma = (x, y, z) => {
    let d = 1e3;
    if (y < 7) for (const b of brazo) d = smin(d, b(x, y, z), 1.1);
    else d = smin(brazo[0](x, y, z), brazo[2](x, y, z), 1.1);
    d = smin(d, cubito(x, y, z), 0.5);
    let p = 1e3; for (const [f, k] of palma) p = smin(p, f(x, y, z), k);
    d = smin(d, p, 1.3);
    d = smin(d, tenar(x, y, z), 0.9);
    d = smin(d, primerInter(x, y, z), 1.1);
    if (z > -0.3 && d < 0.5) {
      for (const t of tend) d = smin(d, t(x, y, z) + 0.1, 0.75);
    }
    return d;
  };
  const partes = (x, y, z) => {
    const p = campoPalma(x, y, z), f = dedos.map(g => { const q = g.lejos(x, y, z); return q > 0.7 ? q : g.base(x, y, z); });
    return { p, f };
  };
  const campo = (x, y, z) => {
    const p = campoPalma(x, y, z);
    let d = p;
    for (let i = 0; i < 3; i++) d = smin(d, web[i](x, y, z), 0.45);
    let m = d;
    for (let i = 0; i < 5; i++) {
      const g = dedos[i], q = g.lejos(x, y, z);
      if (q > 0.7) { m = Math.min(m, q); continue; }
      const b = g.base(x, y, z);
      const raiz = i === 4 ? g.prox(x, y, z) : g.f1(x, y, z);
      m = smin(m, Math.min(smin(p, raiz, i === 4 ? 1.0 : 0.62), b), 0.05);
    }
    return m;
  };
  return { campo, partes, S, dedos, fd, fx, fz, P };
}

/* ---------- malla: surface nets con descarte por bloques ---------- */
function mallar(f, min, max, h) {
  const B = 4, n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / h / B) * B + 1), [nx, ny, nz] = n;
  const g = new Float32Array(nx * ny * nz).fill(9), id = (i, j, k) => i + nx * (j + ny * k);
  const diag = B * h * 0.87 + 0.35;
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const c = f(min[0] + (i + B / 2) * h, min[1] + (j + B / 2) * h, min[2] + (k + B / 2) * h);
    if (Math.abs(c) > diag) { if (c < 0) for (let c2 = k; c2 <= k + B; c2++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) { const q = id(a, b, c2); if (g[q] === 9) g[q] = -9; } continue; }
    for (let c2 = k; c2 <= k + B; c2++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) {
      const q = id(a, b, c2); if (Math.abs(g[q]) === 9) g[q] = f(min[0] + a * h, min[1] + b * h, min[2] + c2 * h);
    }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = id(i, j, k); let m = 0; const v = [];
    for (let c = 0; c < 8; c++) { v[c] = g[q + off[c]]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      x += (a & 1) + t * ((b & 1) - (a & 1)); y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); z += (a >> 2 & 1) + t * ((b >> 2 & 1) - (a >> 2 & 1)); c++;
    }
    vid[q] = pos.length / 3; pos.push(min[0] + (i + x / c) * h, min[1] + (j + y / c) * h, min[2] + (k + z / c) * h);
  }
  const quad = (a, b, c, d, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = id(i, j, k), s = g[q] < 0;
    if (s !== g[q + 1] < 0) quad(vid[q - nx - nx * ny], vid[q - nx * ny], vid[q], vid[q - nx], s);
    if (s !== g[q + nx] < 0) quad(vid[q - 1 - nx * ny], vid[q - 1], vid[q], vid[q - nx * ny], s);
    if (s !== g[q + nx * ny] < 0) quad(vid[q - 1 - nx], vid[q - nx], vid[q], vid[q - 1], s);
  }
  return { pos, idx };
}

/* ---------- materiales ---------- */
const RUIDO = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float poro(vec3 p){vec3 q=p*vec3(11.,7.,11.);float a=abs(vn(q)-.5),b=abs(vn(q*1.9+7.)-.5);return smoothstep(0.,.16,a)*.65+smoothstep(0.,.16,b)*.35;}`;
export function materialPiel(color = 0xffffff) {
  const m = new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.56, specularIntensity: 0.45, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a78) });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRep=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRep;\n' + RUIDO)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float ph=poro(vRep); float fw=clamp(1.-length(fwidth(vRep))*9.,0.,1.);
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1);
          vec3 gr=sign(dt)*(dFdx(ph)*r1+dFdy(ph)*r2)*.006*fw; normal=normalize(abs(dt)*normal-gr); }`)
      .replace('#include <opaque_fragment>', `
        { float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.); outgoingLight+=diffuseColor.rgb*vec3(.10,.022,.012)*pow(1.-nv,2.); } // luz que atraviesa la piel
        #include <opaque_fragment>`);
  };
  return m;
}

/* ---------- mano completa ---------- */
export function crearMano({ lado = 'izquierda', pose, antebrazo = [0, -1, 0], detalle = 0.17, piel, unaMat, manga = 0xb9a596, conManga = true }) {
  const C = crearCampo(pose, antebrazo), { campo, S, dedos, fd, fx, fz, P } = C, sx = lado === 'derecha' ? -1 : 1;
  const M = p => new THREE.Vector3(p[0] * sx, p[1], p[2]);
  /* limites */
  const pts = [[0, 0, 0], P(9.2, 0, 0), ...ANATOMIA.dedos.map(d => d.mcp), ...S.flat().map(s => s.b), [-3.2, 4, 0]];
  const mn = [9e9, 9e9, 9e9], mx = [-9e9, -9e9, -9e9];
  pts.forEach(p => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i] - 3.1); mx[i] = Math.max(mx[i], p[i] + 3.1); } });
  const corte = (x, y, z) => Math.max(campo(x, y, z), x * fd[0] + y * fd[1] + z * fd[2] - 9.5);
  const { pos, idx } = mallar(corte, mn, mx, detalle);
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  const HB = 1, e = 0.045, base = new THREE.Color(0xc98d6e), rojo = new THREE.Color(0xb95c43), claro = new THREE.Color(0xd9a184), osc = new THREE.Color(0x7c3f2c), c = new THREE.Color();
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let g = norm([campo(x + e, y, z) - campo(x - e, y, z), campo(x, y + e, z) - campo(x, y - e, z), campo(x, y, z + e) - campo(x, y, z - e)]);
    nor.set([g[0] * sx, g[1], g[2]], v * 3);
    /* pesos: solo se mezclan huesos vecinos de la misma cadena */
    const pr = C.partes(x, y, z); let bi = -1, bd = pr.p;
    for (let i = 0; i < 5; i++) if (pr.f[i] < bd + (bi < 0 ? 0.02 : 0)) { bd = pr.f[i]; bi = i; }
    const w = [];
    if (bi < 0) {
      const t = x * fd[0] + y * fd[1] + z * fd[2], a = smooth(-1.3, 2.2, t); w.push([0, a], [HB, 1 - a]);
      if (a < 0.01) for (let i = 0; i < 5; i++) { const q = i === 4 ? dedos[4].prox(x, y, z) : dedos[i].f1(x, y, z), k = Math.max(0, 0.5 - Math.max(q - pr.p, 0)) * (i === 4 ? 1 : 0.8); if (k > 0) w.push([2 + i * 3, k]); }
    } else {
      const s = S[bi], jt = j => { // coordenada con signo a traves del plano bisector de la articulacion j
        const d0 = j === 0 ? (bi === 4 ? s[0].d : [0, 1, 0]) : s[j - 1].d, b = norm(add(d0, s[j].d)); return dot(sub([x, y, z], s[j].a), b); };
      const a = [smooth(-0.9, 0.9, jt(0)), smooth(-0.5, 0.5, jt(1)), smooth(-0.42, 0.42, jt(2))];
      const seg = [0, 1, 2].map(j => { const t = clamp(dot(sub([x, y, z], s[j].a), s[j].d), 0, len(sub(s[j].b, s[j].a))); return len(sub([x, y, z], add(s[j].a, s[j].d, t))); });
      const cerca = seg.indexOf(Math.min(...seg));
      if (cerca === 0) { a[2] = 0; } if (cerca === 1) { a[0] = 1; } if (cerca === 2) { a[0] = a[1] = 1; }
      w.push([HB, 1 - a[0]], [2 + bi * 3, a[0] * (1 - a[1])], [3 + bi * 3, a[0] * a[1] * (1 - a[2])], [4 + bi * 3, a[0] * a[1] * a[2]]);
    }
    w.sort((p, q) => q[1] - p[1]); const tot = w.slice(0, 4).reduce((s, q) => s + q[1], 0) || 1;
    for (let i = 0; i < 4; i++) if (w[i]) { si[v * 4 + i] = w[i][0]; sw[v * 4 + i] = w[i][1] / tot; }
    /* color: base, zonas rojizas (nudillos, yemas), palma clara y sombra en los pliegues */
    const ao = clamp(campo(x + g[0] * 0.3, y + g[1] * 0.3, z + g[2] * 0.3) / 0.3, 0, 1) * 0.55 + clamp(campo(x + g[0] * 1.1, y + g[1] * 1.1, z + g[2] * 1.1) / 1.1, 0, 1) * 0.45;
    let rj = 0;
    for (let i = 0; i < 5; i++) { const s = S[i]; for (let j = 0; j < 3; j++) { const q = len(sub([x, y, z], add(s[j].a, s[j].n, -0.75))); rj = Math.max(rj, (j ? 0.42 : i < 4 ? 0.36 : 0.1) * Math.exp(-q * q * 1.3)); }
      const q = len(sub([x, y, z], add(s[2].b, s[2].n, 0.35))); rj = Math.max(rj, 0.6 * Math.exp(-q * q * 0.9)); }
    c.copy(base); if (bi < 0 && g[2] < 0) c.lerp(claro, 0.55 * -g[2]);
    c.lerp(rojo, rj); const mancha = Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 1.7 - z * 2.3) * Math.sin(z * 1.9 + x); c.lerp(rojo, 0.07 + 0.07 * mancha);
    c.lerp(osc, 0.72 * Math.pow(1 - ao, 1.25)); col.set([c.r, c.g, c.b], v * 3);
  }
  if (sx < 0) { for (let v = 0; v < N; v++) pos[v * 3] *= -1; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(idx);

  /* huesos (en reposo no tienen giro: girar un hueso = cambio respecto a la pose de agarre) */
  const huesos = [], hb = new THREE.Bone(), fb = new THREE.Bone(); hb.name = 'mano'; fb.name = 'antebrazo'; hb.add(fb); huesos[0] = fb; huesos[1] = hb;
  const ejes = [];
  S.forEach((s, i) => { let par = hb, pp = new THREE.Vector3(); s.forEach((g, j) => { const b = new THREE.Bone(), w = M(g.a); b.name = ['indice', 'medio', 'anular', 'menique', 'pulgar'][i] + (j + 1); b.position.copy(w).sub(pp); par.add(b); par = b; pp = w; huesos[2 + i * 3 + j] = b; ejes[i * 3 + j] = M(cross(g.d, g.n)).multiplyScalar(sx); }); });
  const mesh = new THREE.SkinnedMesh(geo, piel || materialPiel()); mesh.add(hb); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(huesos)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;

  /* unas: laminas curvas proyectadas sobre la piel real de cada dedo */
  const um = unaMat || new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  S.forEach((s, i) => {
    const g = s[2], r = dedos[i].r[3], Lr = len(sub(g.b, g.a)), lat = cross(g.d, g.n), W = r * (i === 4 ? 0.86 : 0.78), y0 = Lr * 0.5, y1 = Lr + r * 0.74, nu = 18, nv = 22, pp = [], cc = [], ii = [];
    const F = dedos[i].base, tr = (u, y) => { const o = add(add(g.a, g.d, y), lat, u); let t = 1.7; for (let k = 0; k < 40; k++) { const q = add(o, g.n, -t), d = F(q[0], q[1], q[2]); if (d < 0.004) break; t -= d * 0.9; if (t < -0.4) break; } return t; };
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
      const v = b / nv, u = a / nu * 2 - 1, y = y0 + (y1 - y0) * v - (1 - v) * 0.0;
      const an = W * (v < 0.28 ? 0.55 + 0.45 * Math.sqrt(1 - Math.pow(1 - v / 0.28, 2)) : v > 0.85 ? 1 - 0.28 * Math.pow((v - 0.85) / 0.15, 2) : 1);
      const yy = y + (v < 0.5 ? (1 - v * 2) * 0.16 * u * u : -(v - 0.5) * 0.3 * u * u * 0.6);
      const yL = Lr + r * 0.38, t0 = tr(u * an, Math.min(yy, yL)) - Math.max(0, yy - yL) * 0.32;
      const borde = Math.max(Math.pow(Math.abs(u), 6), Math.pow(1 - v, 10)), alt = 0.028 - 0.055 * borde;
      const q = add(add(add(g.a, g.d, yy), lat, u * an), g.n, -(t0 + alt)); pp.push((q[0] - g.a[0]) * sx, q[1] - g.a[1], q[2] - g.a[2]);
      const k = new THREE.Color(0xdf9f8b); k.lerp(new THREE.Color(0xf0cfc0), 0.7 * smooth(0.24, 0.12, v + u * u * 0.1)); k.lerp(new THREE.Color(0xf3e4d6), 0.85 * smooth(0.87, 0.92, v)); k.lerp(osc, 0.35 * borde); cc.push(k.r, k.g, k.b);
      if (a < nu && b < nv) { const p = b * (nu + 1) + a; ii.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1); }
    }
    const ug = new THREE.BufferGeometry(); ug.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); ug.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); ug.setIndex(ii); ug.computeVertexNormals();
    const n0 = new THREE.Vector3().fromBufferAttribute(ug.attributes.normal, Math.floor(nv / 2) * (nu + 1) + nu / 2);
    if (n0.dot(M(g.n)) > 0) { for (let k = 0; k < ii.length; k += 3) { const t = ii[k]; ii[k] = ii[k + 1]; ii[k + 1] = t; } ug.setIndex(ii); ug.computeVertexNormals(); }
    const um2 = new THREE.Mesh(ug, um); um2.castShadow = false; um2.receiveShadow = true; huesos[4 + i * 3].add(um2);
  });

  /* manga con puno acanalado */
  if (conManga) {
    const nt = 70, na = 192, sp = [], sc = [], sidx = [], perfil = t => { // t: cm desde la muneca
      const puno = smooth(7.6, 7.2, t); return { r: 3.15 + 0.05 * (t - 4) + 0.42 * smooth(7.2, 8.6, t) - 0.12 * puno, puno }; };
    for (let b = 0; b <= nt; b++) for (let a = 0; a <= na; a++) {
      const w = a / na * 2 * Math.PI, bb = b < 5 ? -1 : 0, t = b < 5 ? 5.6 - b * 0.34 : 4.1 + Math.pow((b - 5) / (nt - 5), 1.15) * 26, q = perfil(t);
      let r = q.r - (b < 5 ? 0.26 - 0.05 * b * (b > 3 ? 1.4 : 1) : 0);
      r += q.puno * 0.045 * Math.cos(w * 32) * (bb ? 0 : smooth(4.1, 4.7, t));
      const pl = 1 - q.puno; r += pl * ((0.5 + 0.5 * Math.sin(w + t * 0.35)) * 0.17 * Math.sin(t * 1.15 + 2.6 * Math.sin(w + 0.6) + 1.1 * Math.sin(w * 2 + 1)) + 0.07 * Math.sin(t * 0.75 - 3.1 * Math.cos(w + 1) + w * 2) + 0.05 * Math.sin(w * 5 + t * 0.8));
      const p = add(add(mul(fd, t), fx, Math.cos(w) * r * 1.1), fz, Math.sin(w) * r * 0.9 - 0.1); sp.push(p[0] * sx, p[1], p[2]);
      const k = bb ? 0.35 : 0.93 + 0.07 * Math.sin(t * 1.15 + 2.6 * Math.sin(w + 0.6)) - 0.1 * q.puno * (0.5 - 0.5 * Math.cos(w * 32)); sc.push(k, k, k);
      if (a < na && b < nt) { const o = b * (na + 1) + a; sidx.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2); }
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); sg.setIndex(sidx); sg.computeVertexNormals();
    const na1 = sg.attributes.normal; for (let b = 0; b <= nt; b++) { const p = b * (na + 1), q = p + na; const x = na1.getX(p) + na1.getX(q), y = na1.getY(p) + na1.getY(q), z = na1.getZ(p) + na1.getZ(q), l = Math.hypot(x, y, z) || 1; na1.setXYZ(p, x / l, y / l, z / l); na1.setXYZ(q, x / l, y / l, z / l); }
    // la normal debe mirar hacia fuera
    const t = 40 * (na + 1), ref = new THREE.Vector3(sp[t * 3], sp[t * 3 + 1], sp[t * 3 + 2]).sub(M(mul(fd, dot([sp[t * 3] * sx, sp[t * 3 + 1], sp[t * 3 + 2]], fd))));
    if (ref.x * na1.getX(t) + ref.y * na1.getY(t) + ref.z * na1.getZ(t) < 0) { for (let i = 0; i < na1.count; i++) na1.setXYZ(i, -na1.getX(i), -na1.getY(i), -na1.getZ(i)); for (let i = 0; i < sidx.length; i += 3) { const q = sidx[i]; sidx[i] = sidx[i + 1]; sidx[i + 1] = q; } sg.setIndex(sidx); }
    const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: manga, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); sm.castShadow = sm.receiveShadow = true; fb.add(sm);
  }
  const q0 = new THREE.Quaternion(), fd0 = M(fd);
  return {
    mesh, huesos, S, triangulos: idx.length / 3,
    // dedo 0..4 (indice, medio, anular, menique, pulgar), falange 0..2, grados respecto al agarre
    flexionar(dedo, fal, g) { huesos[2 + dedo * 3 + fal].quaternion.setFromAxisAngle(ejes[dedo * 3 + fal].clone().normalize(), g * RAD); },
    // apunta el antebrazo hacia el codo (posicion en el mundo)
    codo(p) { mesh.updateWorldMatrix(true, false); const l = mesh.worldToLocal(p.clone()).normalize(); fb.quaternion.copy(q0.setFromUnitVectors(fd0, l)); },
  };
}

/* ---------- agarres: se RESUELVEN por contacto, no a ojo ---------- */
function distSegRecta(a, b, p, d) { let m = 9; for (let i = 0; i <= 12; i++) { const q = sub(mix(a, b, i / 12), p); m = Math.min(m, len(add(q, d, -dot(q, d)))); } return m; }
function minimizar(f, x, paso, it = 260) { // descenso por coordenadas, determinista
  let fx = f(x); const s = paso.slice();
  for (let k = 0; k < it; k++) { let mej = false; for (let i = 0; i < x.length; i++) for (const g of [1, -1]) { const y = x.slice(); y[i] += g * s[i]; const fy = f(y); if (fy < fx) { x = y; fx = fy; mej = true; s[i] *= 1.25; break; } } if (!mej) { for (let i = 0; i < s.length; i++) s[i] *= 0.6; if (s[0] < 1e-4) break; } }
  return x;
}
const lim = (x, a, b) => x < a ? (a - x) ** 2 : x > b ? (x - b) ** 2 : 0;

export function agarreCana({ radio = 1.25, theta = 34, giro = 48 } = {}) {
  const th = theta * RAD, ph = giro * RAD, eje = [Math.cos(th), Math.sin(th), 0], p0 = [0, 6.55, -1.98 - radio];
  const arriba = add([0, 0, Math.cos(ph)], [Math.sin(th), -Math.cos(th), 0], Math.sin(ph));
  const pose = { dedos: [{ sep: 3, flex: [0, 0, 0] }, { sep: 2, flex: [0, 0, 0] }, { sep: -5, flex: [0, 0, 0] }, { sep: -7, flex: [0, 0, 0] }], pulgar: { az: 40, el: 20, giro: 0, flex: [10, 10] } };
  const maxi = [88, 105, 62];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { // cada falange se cierra hasta tocar el mango
    const r = ANATOMIA.dedos[i].r; let a = 4;
    for (; a < maxi[j]; a += 0.5) { pose.dedos[i].flex[j] = a; const s = cinematica(pose)[i][j]; if (distSegRecta(mix(s.a, s.b, 0.35), s.b, p0, eje) < radio + (r[j] + r[j + 1]) / 2 - 0.02 - (j === 0 ? 0.0 : 0.03)) break; }
    pose.dedos[i].flex[j] = a;
  }
  const rt = ANATOMIA.pulgar.r;
  const x = minimizar(v => {
    pose.pulgar = { az: v[0], el: v[1], giro: v[2], flex: [v[3], v[4]] }; const s = cinematica(pose)[4], g = s[2], pad = add(mix(g.a, g.b, 0.7), g.n, rt[3] * 0.95);
    const q = sub(pad, p0), t = dot(q, eje), rad = add(q, eje, -t), nr = norm(rad);
    let c = 40 * (len(rad) - radio) ** 2 + 6 * (1 + dot(nr, g.n)) + 5 * (1 - dot(g.d, eje)) + 0.5 * (t - 7.0) ** 2 + 3 * (1 - dot(nr, norm(add(arriba, [0, 0, 0.5]))));
    c += 30 * Math.max(0, radio + rt[2] * 0.93 - distSegRecta(s[1].a, s[1].b, p0, eje)) ** 2 + 20 * Math.max(0, radio + 1.0 - distSegRecta(s[0].a, s[0].b, p0, eje)) ** 2;
    const ip = cinematica(pose)[0][0]; const sep = Math.min(...[0, .3, .6, 1].map(k => len(sub(mix(s[1].a, s[1].b, k), ip.a)))); c += 8 * Math.max(0, 2.1 - sep) ** 2;
    return c + 0.05 * (lim(v[0], 15, 58) + lim(v[1], 5, 50) + lim(v[2], -45, 60) + lim(v[3], 0, 45) + lim(v[4], -12, 40));
  }, [38, 25, 10, 12, 8], [5, 5, 5, 5, 5]);
  pose.pulgar = { az: x[0], el: x[1], giro: x[2], flex: [x[3], x[4]] };
  /* hueco para el pie del carrete entre medio y anular */
  const S = cinematica(pose); let mejor = -9, tp = 0; for (let t = -4; t < 4; t += 0.05) { let m = 9; for (const i of [1, 2]) for (const s of S[i]) for (let k = 0; k <= 8; k++) for (let u = 1; u < 4; u += 0.3) m = Math.min(m, len(sub(mix(s.a, s.b, k / 8), add(add(p0, eje, t), arriba, -u))) - 0.8); const c = add(p0, eje, t); if (c[0] > -1.6 && c[0] < 1.2 && m > mejor) { mejor = m; tp = t; } }
  return { pose, punto: p0, eje, arriba, pie: tp, radio, holguraPie: mejor };
}

export function agarrePerilla({ radio = 0.82, largo = 2.5 } = {}) {
  const D = ANATOMIA.dedos, ri = D[0].r, rt = ANATOMIA.pulgar.r;
  const arma = v => ({ dedos: [{ sep: v[0], flex: [v[1], v[2], v[3]] }, { sep: 0, flex: [v[1] + 13, v[2] + 16, 38] }, { sep: -2, flex: [v[1] + 22, v[2] + 23, 44] }, { sep: -5, flex: [v[1] + 28, v[2] + 24, 42] }], pulgar: { az: v[4], el: v[5], giro: v[6], flex: [v[7], v[8]] } });
  const eje = v => { const a = v[12] * RAD, b = v[13] * RAD; return [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)]; };
  const x = minimizar(v => {
    const S = cinematica(arma(v)), k = eje(v), c0 = [v[9], v[10], v[11]]; let c = 0; const nn = [];
    for (const [i, r] of [[0, ri[3]], [4, rt[3]]]) {
      const g = S[i][2], pad = add(mix(g.a, g.b, 0.7), g.n, r * 0.97), q = sub(pad, c0), t = dot(q, k), rad = add(q, k, -t), nr = norm(rad); nn.push(nr);
      c += 40 * (len(rad) - radio) ** 2 + 7 * (1 + dot(nr, g.n)) + 3 * (t - (i ? 0.1 : -0.1)) ** 2;
    }
    c += 6 * (1 + dot(nn[0], nn[1]));
    const seg = (s, r) => { let m = 9; for (let a = 0; a <= 6; a++) { const q = sub(mix(s.a, s.b, a / 6), c0), t = clamp(dot(q, k), -largo / 2, largo / 2 + 1.5); m = Math.min(m, len(add(q, k, -t))); } return Math.max(0, radio + r - m) ** 2; };
    c += 25 * (seg(S[0][1], ri[2]) + seg(S[4][1], rt[2]) + seg(S[1][1], 0.85) + seg(S[1][2], 0.75) + seg(S[1][0], 0.9));
    let m = 9; for (const a of [S[4][1], S[4][2]]) for (const b of [S[0][0], S[0][1], S[0][2], S[1][1], S[1][2]]) for (let u = 0; u <= 5; u++) for (let w = 0; w <= 5; w++) m = Math.min(m, len(sub(mix(a.a, a.b, u / 5), mix(b.a, b.b, w / 5)))); c += 25 * Math.max(0, 1.72 - m) ** 2;
    return c + 0.03 * (lim(v[0], -2, 8) + lim(v[1], 35, 62) + lim(v[2], 40, 78) + lim(v[3], 12, 38) + lim(v[4], 20, 52) + lim(v[5], 15, 50) + lim(v[6], -50, 60) + lim(v[7], 5, 40) + lim(v[8], 0, 38) + lim(v[12], -10, 40) + lim(v[13], -40, 15));
  }, [3, 48, 58, 24, 36, 32, 10, 18, 14, 3.4, 11, -4, 10, -15], [2, 4, 4, 4, 4, 4, 5, 4, 4, .4, .4, .4, 5, 5], 500);
  return { pose: arma(x), centro: [x[9], x[10], x[11]], eje: eje(x), radio, largo };
}

/* ---------- caña y carrete de prueba ---------- */
export function crearEquipo(ag, kn) {
  const g = new THREE.Group(), std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const negro = std(0x15171a, 0.42, 0.25), corcho = std(0xb88a58, 0.92), metal = std(0xc9ced2, 0.22, 0.95), oro = std(0xb98d45, 0.28, 0.9), goma = std(0x1b1c1e, 0.75), hilo = std(0x5d6b43, 0.8);
  const cil = (r0, r1, a, b, m, par = g, seg = 40) => { const A = V(a), B = V(b), d = B.clone().sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), seg), m); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
  const R = ag.radio, z = t => [0, 0, -t]; // la caña apunta a -Z
  cil(R * 0.98, R * 0.98, z(-24), z(-6.5), corcho); cil(R, R, z(-6.5), z(5.2), negro); cil(R * 1.05, R * 1.05, z(5.2), z(6.6), metal); cil(R * 1.0, R * 0.92, z(6.6), z(14), corcho); cil(R * 0.92, 0.6, z(14), z(15.2), negro); cil(0.55, 0.14, z(15.2), z(170), negro, g, 16);
  cil(1.12, 1.12, z(-25), z(-24), negro);
  const pie = ag.pie, y0 = -7.4, car = new THREE.Group(); car.position.set(0, y0, -pie); g.add(car);
  const tallo = new THREE.CatmullRomCurve3([[0, -y0 - R + 0.1, 0], [0, -y0 - R - 1.6, 0], [0, 2.6, 0.2], [0, 0.6, 0.4]].map(V)); const tm = new THREE.Mesh(new THREE.TubeGeometry(tallo, 30, 0.42, 14), negro); tm.scale.x = 0.8; tm.castShadow = true; car.add(tm);
  const cu = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), negro); cu.scale.set(1.35, 1.75, 2.3); cu.position.z = 0.4; cu.castShadow = true; car.add(cu); cil(0.9, 0.9, [0, 0, 2.4], [0, 0, 3.6], goma, car);
  const rotor = new THREE.Group(); rotor.position.z = -1.6; car.add(rotor); cil(1.9, 2.1, [0, 0, 0], [0, 0, -1.2], negro, rotor);
  for (const s of [1, -1]) cil(0.34, 0.26, [s * 2.05, 0, -0.6], [s * 2.35, 0, -4.4], negro, rotor, 14);
  const bail = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.09, 10, 50, Math.PI), metal); bail.position.z = -4.4; bail.rotation.x = -0.5; rotor.add(bail);
  const car2 = new THREE.Group(); car2.position.z = -3.0; car.add(car2); cil(1.75, 1.75, [0, 0, 0], [0, 0, -0.3], oro, car2); cil(1.35, 1.35, [0, 0, -0.3], [0, 0, -2.2], hilo, car2); cil(1.75, 1.65, [0, 0, -2.2], [0, 0, -2.6], oro, car2); cil(1.0, 0.8, [0, 0, -2.6], [0, 0, -3.1], negro, car2);
  /* manivela: eje lateral hacia la izquierda */
  const bra = 4.6, man = new THREE.Group(); man.position.set(-1.2, 0, 0.5); car.add(man); cil(0.42, 0.36, [0, 0, 0], [-2.2, 0, 0], metal, man, 20);
  cil(0.3, 0.26, [-2.1, 0, 0], [-2.7, bra, 0], metal, man, 16); const cb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), metal); cb.position.set(-2.1, 0, 0); man.add(cb);
  const per = new THREE.Group(); per.position.set(-2.7, bra, 0); man.add(per); cil(0.17, 0.17, [0.2, 0, 0], [-2.9, 0, 0], metal, per, 14);
  const perfil = [[0, 0], [0.5, 0], [0.62, .12], [0.66, .5], [kn.radio, 1.15], [kn.radio, 1.7], [0.7, 2.2], [0.45, kn.largo], [0, kn.largo + .06]].map(p => new THREE.Vector2(p[0], p[1]));
  const pk = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(perfil).getPoints(40), 36), goma); pk.rotation.z = Math.PI / 2; pk.position.x = -2.3; pk.castShadow = true; per.add(pk);
  /* anillas e hilo */
  for (const t of [46, 78, 108, 134]) { const an = new THREE.Mesh(new THREE.TorusGeometry(1.3 - t * 0.006, 0.09, 8, 28), metal); an.position.set(0, -1.9 + t * 0.006, -t); g.add(an); }
  const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3)); const linea = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.6 })); linea.frustumCulled = false; g.add(linea);
  return { g, car, man, rotor, car2, per, centroPerilla: -2.3 - 1.4, brazo: bra, linea };
}

/* ---------- escena completa: manos + caña + animacion de recoger ---------- */
export function crearPescador({ detalle = 0.17, manga } = {}) {
  const ag = agarreCana(), kn = agarrePerilla(), eq = crearEquipo(ag, kn), raiz = new THREE.Group(), rig = new THREE.Group(); raiz.add(rig); rig.add(eq.g);
  const base = (o, x, y, z) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
  /* mano derecha: su eje de agarre coincide con la caña */
  const mx = p => new THREE.Vector3(-p[0], p[1], p[2]), zd = mx(ag.eje).negate(), yd = mx(ag.arriba), xd = yd.clone().cross(zd);
  const mD = base(mx(ag.punto), xd, yd, zd).invert();
  /* mano izquierda: la perilla apunta a +X (hacia el carrete) */
  const xi = V(kn.eje).normalize(), atras = new THREE.Vector3(0, -1, 0); atras.addScaledVector(xi, -atras.dot(xi)).normalize();
  // la mano gira alrededor de la perilla hasta que la muneca queda casi recta con el antebrazo
  const mI = new THREE.Matrix4().makeRotationX(-0.2).multiply(base(V(kn.centro), xi, atras.clone().cross(xi), atras).invert());
  const codoD = new THREE.Vector3(9, 4, 30), codoI = new THREE.Vector3(-31, -3, 17);
  const dirLocal = (m, w, q) => { const e = new THREE.Matrix4().makeRotationFromQuaternion(q); const M4 = e.multiply(m), inv = M4.clone().invert(); return w.clone().applyMatrix4(inv).normalize(); };
  const inclin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 24 * RAD);
  const kc = new THREE.Vector3(-1.2 - 2.7 + eq.centroPerilla, -7.4, -ag.pie + 0.5);
  const fD = dirLocal(mD, codoD, inclin), fI = dirLocal(new THREE.Matrix4().makeTranslation(kc.x, kc.y, kc.z).multiply(mI), codoI, inclin);
  const piel = materialPiel();
  const der = crearMano({ lado: 'derecha', pose: ag.pose, antebrazo: [-fD.x, fD.y, fD.z], detalle, piel, manga }), izq = crearMano({ lado: 'izquierda', pose: kn.pose, antebrazo: [fI.x, fI.y, fI.z], detalle, piel, manga });
  for (const h of [der, izq]) h.mesh.matrixAutoUpdate = false; der.mesh.matrix.copy(mD); rig.add(der.mesh, izq.mesh);
  let ang = 0.6, vel = 0, t = 0; const tmp = new THREE.Matrix4(), rot = new THREE.Matrix4(), eu = new THREE.Euler(), cI = new THREE.Vector3(), cD = new THREE.Vector3();
  const est = { objetivo: 1, get vueltas() { return ang / 2 / Math.PI; }, get velocidad() { return vel; } };
  function actualizar(dt) {
    dt = Math.min(dt, 0.05); t += dt; vel += (est.objetivo - vel) * (1 - Math.exp(-dt * 3.2)); // arranca y frena suave
    const f = vel * 2 * Math.PI * (1 + 0.07 * Math.sin(ang + 0.6)); ang += f * dt;           // empuja un poco mas al bajar
    const s = Math.sin(ang), c = Math.cos(ang), act = Math.min(1, vel * 1.4);
    eq.man.rotation.x = -ang; eq.rotor.rotation.z = ang * 5; eq.car2.position.z = -3.0 - 0.35 * Math.sin(ang * 0.9);
    rig.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (24 + 0.55 * act * Math.sin(ang - 0.7) + 0.4 * Math.sin(t * 1.1)) * RAD);
    rig.position.set(0.10 * act * c, 0.16 * act * Math.sin(ang - 0.4) + 0.1 * Math.sin(t * 1.3), 0.12 * act * s);
    const px = kc.x, py = kc.y + Math.cos(ang) * eq.brazo, pz = kc.z - Math.sin(ang) * eq.brazo;
    rot.makeRotationFromEuler(eu.set(0.13 * c - 0.03, 0.10 * s, 0.09 * c)); // la muneca acompana el circulo, con la perilla como pivote
    izq.mesh.matrix.copy(tmp.makeTranslation(px, py, pz)).multiply(rot).multiply(mI); izq.mesh.matrixWorldNeedsUpdate = true;
    raiz.updateMatrixWorld(true);
    cI.set(codoI.x + 0.9 * s, codoI.y + 1.5 * c, codoI.z - 1.6 * s); cD.set(codoD.x, codoD.y + 0.15 * Math.sin(t * 1.3), codoD.z); raiz.localToWorld(cI); raiz.localToWorld(cD); izq.codo(cI); der.codo(cD);
    for (let i = 1; i < 4; i++) { const k = Math.sin(ang - 0.35 * i); izq.flexionar(i, 0, 2.2 * k * act); izq.flexionar(i, 1, 2.6 * k * act); der.flexionar(i, 1, 0.5 * act * Math.sin(ang - 0.5)); }
    izq.flexionar(0, 1, 0.8 * s * act); izq.flexionar(4, 2, 1.0 * c * act); der.flexionar(4, 2, 0.8 * act * Math.sin(ang - 0.9));
    const lp = eq.linea.geometry.attributes.position; const rx = Math.cos(ang * 5) * 2.3, ry = Math.sin(ang * 5) * 2.3; [[rx, -7.4 + ry, -ag.pie - 6.0], [0, -1.62, -46], [0, -1.43, -78], [0, -1.25, -108], [0, -1.1, -134], [0, -0.2, -170]].forEach((p, i) => lp.setXYZ(i, ...p)); lp.needsUpdate = true;
  }
  actualizar(0);
  return { grupo: raiz, rig, der, izq, equipo: eq, agarres: { ag, kn }, estado: est, actualizar };
}

