// Procedural cat mesh builder: SDF -> surface nets -> skin weights / fur attributes.
// Everything here is authored by hand; no external assets.
// Output: src/assets/cat.bin + src/assets/cat.json
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src/assets');
fs.mkdirSync(OUT, { recursive: true });

// ---------- math ----------
const V = (x, y, z) => [x, y, z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function smax(a, b, k) { return -smin(-a, -b, k); }

function sdEllipsoid(p, c, r) {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  const k1 = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k1 === 0 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
}
function sdRoundCone(p, a, b, r1, r2) {
  const ba = sub(b, a), l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pa = sub(p, a), y = dot(pa, ba), z = y - l2;
  const xv = sub(mul(pa, l2), mul(ba, y)), x2 = dot(xv, xv);
  const y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
function segT(p, a, b) { const ba = sub(b, a); return clamp(dot(sub(p, a), ba) / dot(ba, ba), 0, 1); }

// ---------- skeleton (rest = standing, cat faces +z, y up, metres) ----------
const bones = [];
const B = {};
function bone(name, parent, pos) { B[name] = bones.length; bones.push({ name, parent: parent == null ? -1 : B[parent], pos }); }
const SP = [V(0, 0.255, -0.17), V(0, 0.27, -0.06), V(0, 0.275, 0.05), V(0, 0.27, 0.15), V(0, 0.295, 0.225), V(0, 0.34, 0.275), V(0, 0.36, 0.40)];
bone('root', null, V(0, 0, 0));
bone('pelvis', 'root', SP[0]);
bone('spine1', 'pelvis', SP[1]);
bone('spine2', 'spine1', SP[2]);
bone('chest', 'spine2', SP[3]);
bone('neck', 'chest', SP[4]);
bone('head', 'neck', SP[5]);
bone('belly', 'spine1', V(0, 0.15, 0.0));
const FL = (s) => [V(s * 0.08, 0.215, 0.15), V(s * 0.08, 0.115, 0.128), V(s * 0.078, 0.042, 0.15), V(s * 0.078, 0.016, 0.194)];
const HL = (s) => [V(s * 0.09, 0.205, -0.15), V(s * 0.095, 0.125, -0.095), V(s * 0.092, 0.062, -0.198), V(s * 0.092, 0.016, -0.145)];
for (const [side, s] of [['L', 1], ['R', -1]]) {
  const f = FL(s), h = HL(s);
  bone('fUpper' + side, 'chest', f[0]); bone('fLower' + side, 'fUpper' + side, f[1]); bone('fPaw' + side, 'fLower' + side, f[2]);
  bone('hThigh' + side, 'pelvis', h[0]); bone('hShin' + side, 'hThigh' + side, h[1]); bone('hFoot' + side, 'hShin' + side, h[2]);
}
const TL = [V(0, 0.27, -0.29), V(0, 0.262, -0.355), V(0, 0.248, -0.425), V(0, 0.23, -0.495), V(0, 0.208, -0.565), V(0, 0.185, -0.635), V(0, 0.165, -0.70), V(0, 0.152, -0.755)];
const TR = [0.042, 0.042, 0.041, 0.04, 0.039, 0.037, 0.034, 0.025];
for (let i = 0; i < TL.length - 1; i++) bone('tail' + i, i === 0 ? 'pelvis' : 'tail' + (i - 1), TL[i]);

// ---------- weight helpers ----------
const spineBones = ['pelvis', 'spine1', 'spine2', 'chest', 'neck'].map((n) => B[n]);
function spineW(p) {
  const z = p[2], h = 0.07, out = {};
  for (let k = 0; k < spineBones.length; k++) {
    const lo = k === 0 ? 1 : sstep(0, 1, (z - SP[k][2]) / h + 0.5);
    const hi = k === spineBones.length - 1 ? 1 : 1 - sstep(0, 1, (z - SP[k + 1][2]) / h + 0.5);
    const w = lo * hi; if (w > 1e-4) out[spineBones[k]] = w;
  }
  return out;
}
const fixedW = (o) => () => o;

// ---------- primitives ----------
// each: { d(p) -> dist, k: blend radius, w(p) -> {bone: weight}, g: group }
const prims = [];
function ell(c, r, k, w, g = 'body') { prims.push({ d: (p) => sdEllipsoid(p, c, r), k, w, g }); }
function cone(a, b, r1, r2, k, w, g) { prims.push({ d: (p) => sdRoundCone(p, a, b, r1, r2), k, w, g, a, b }); }
function segW(child, parent, blend = 0.3) {
  return function (p) { const t = segT(p, this.a, this.b); const wp = parent == null ? 0 : 0.5 * (1 - sstep(0, blend, t)); const o = { [child]: 1 - wp }; if (wp > 0) o[parent] = wp; return o; };
}

// torso (fat, round)
ell(V(0, 0.202, -0.02), V(0.188, 0.13, 0.232), 0, spineW);
ell(V(0, 0.212, 0.135), V(0.155, 0.122, 0.118), 0.05, spineW);           // chest
ell(V(0, 0.148, -0.01), V(0.168, 0.076, 0.18), 0.05, (p) => { const s = spineW(p); for (const k in s) s[k] *= 0.6; s[B.belly] = 0.4; return s; }); // belly sag
for (const s of [1, -1]) {
  ell(V(s * 0.098, 0.172, -0.15), V(0.1, 0.11, 0.122), 0.045, fixedW({ [B.pelvis]: 0.5, [B['hThigh' + (s > 0 ? 'L' : 'R')]]: 0.5 }), 'haunch');
}
ell(V(0, 0.285, 0.222), V(0.102, 0.088, 0.08), 0.05, spineW, 'neck');      // thick neck
// head
const HW = fixedW({ [B.head]: 1 });
const HEADC = V(0, 0.358, 0.305);
ell(HEADC, V(0.094, 0.079, 0.077), 0.04, HW, 'head');
ell(V(0, 0.384, 0.312), V(0.068, 0.05, 0.064), 0.03, HW, 'head');           // forehead dome
for (const s of [1, -1]) {
  ell(V(s * 0.053, 0.333, 0.325), V(0.054, 0.043, 0.045), 0.03, HW, 'head');   // jowls
  ell(V(s * 0.0155, 0.333, 0.371), V(0.019, 0.017, 0.016), 0.016, HW, 'head'); // whisker pads
}
ell(V(0, 0.316, 0.364), V(0.016, 0.012, 0.014), 0.014, HW, 'head');          // chin
cone(V(0, 0.381, 0.372), V(0, 0.356, 0.379), 0.0115, 0.0095, 0.014, HW, 'head'); // nose bridge
ell(V(0, 0.351, 0.381), V(0.0092, 0.0062, 0.0055), 0.007, HW, 'head');       // nose leather
const EYES = [V(0.037, 0.376, 0.355), V(-0.037, 0.376, 0.355)];
const EYE_R = 0.0196;
// legs
for (const [side, s] of [['L', 1], ['R', -1]]) {
  const f = FL(s), h = HL(s);
  const sh = 'fUpper' + side, el = 'fLower' + side, pw = 'fPaw' + side;
  cone(f[0], f[1], 0.05, 0.036, 0.035, segW(B[sh], B.chest, 0.5), 'leg');
  cone(f[1], f[2], 0.036, 0.028, 0.02, segW(B[el], B[sh]), 'leg');
  prims.push({ d: (p) => sdEllipsoid(p, add(f[2], V(0, -0.02, 0.022)), V(0.033, 0.022, 0.037)), k: 0.018, w: fixedW({ [B[pw]]: 1 }), g: 'paw' });
  const th = 'hThigh' + side, shn = 'hShin' + side, ft = 'hFoot' + side;
  cone(h[0], h[1], 0.06, 0.04, 0.04, segW(B[th], B.pelvis, 0.5), 'leg');
  cone(h[1], h[2], 0.036, 0.022, 0.025, segW(B[shn], B[th]), 'leg');
  prims.push({ d: (p) => sdRoundCone(p, h[2], add(h[3], V(0, 0.004, -0.006)), 0.022, 0.021), k: 0.016, w: fixedW({ [B[ft]]: 1 }), g: 'paw' });
}
// tail
for (let i = 0; i < TL.length - 1; i++) cone(TL[i], TL[i + 1], TR[i], TR[i + 1], i === 0 ? 0.05 : 0.012, segW(B['tail' + i], i === 0 ? B.pelvis : B['tail' + (i - 1)], 0.4), 'tail');

const NP = prims.length;
function sdf(p) {
  let d = 1e9;
  for (let i = 0; i < NP; i++) { const q = prims[i]; d = smin(d, q.d(p), q.k); }
  for (const e of EYES) d = smax(d, -(len(sub(p, e)) - (EYE_R + 0.0012)), 0.006); // eye sockets
  // flatten underside of paws so they stand on the ground
  d = smax(d, -(p[1] - 0.001), 0.004);
  return d;
}

// ---------- ears (separate fine mesh) ----------
const EAR_W = 0.036, EAR_H = 0.056;
function sdTri2(px, py) { // rounded isoceles triangle base on y=0, width 2*EAR_W, height EAR_H (iq style approx)
  const r = 0.0105;
  const ax = -EAR_W + r, bx = EAR_W - r, cy = EAR_H - r * 1.6;
  // edges: base y=0 ; sides lines
  const nL = norm([-(cy), 0, -(0 - ax) ]); // placeholder not used
  const e1 = -py + r * 0.3; // base
  const lx = Math.abs(px);
  // line from (bx,0) to (0,cy)
  const dx = -bx, dy = cy, L = Math.hypot(dx, dy);
  const nx = dy / L, ny = -dx / L; // outward normal for right side
  const e2 = (lx - bx) * nx + py * ny;
  return Math.max(e1, e2) - r;
}
function earSdf(p) {
  const [x, y, z] = p;
  const u = clamp(y / EAR_H, 0, 1);
  const w = EAR_W * (1 - u) + 0.004;
  const cup = -0.009 * (1 - Math.min(1, (x / w) ** 2)) * (1 - 0.7 * u); // inner hollow pushes back
  const thick = mix(0.0032, 0.0016, u);
  const shellD = Math.abs(z - cup - 0.0) - thick;
  const plate = Math.max(shellD, sdTri2(x, y));
  const base = sdEllipsoid(p, V(0, -0.004, -0.007), V(EAR_W * 1.05, 0.016, 0.015));
  let d = smin(plate, base, 0.01);
  // back surface fullness (outer ear is convex)
  const back = sdEllipsoid(p, V(0, 0.008, -0.009), V(EAR_W * 0.8, 0.03, 0.009));
  d = smin(d, back, 0.006);
  return d;
}
function earXform(s) { // returns matrix fn local->rest for side s (+1 = left = +x)
  const pos = V(s * 0.063, 0.4, 0.286);
  const rz = -s * 0.62, ry = s * 0.3, rx = -0.1;
  const cz = Math.cos(rz), sz = Math.sin(rz), cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
  const rot = (v) => { // R = Ry * Rx * Rz
    let [x, y, z] = v;
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return [x, y, z];
  };
  return { pos, rot, apply: (v) => add(rot(v), pos) };
}

// ---------- surface nets ----------
function surfaceNets(f, bmin, bmax, h) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / h) + 1, ny = Math.ceil((bmax[1] - bmin[1]) / h) + 1, nz = Math.ceil((bmax[2] - bmin[2]) / h) + 1;
  const N = nx * ny * nz, F = new Float32Array(N);
  // coarse pass for skipping
  const C = 4, cnx = Math.ceil(nx / C) + 1, cny = Math.ceil(ny / C) + 1, cnz = Math.ceil(nz / C) + 1;
  const CF = new Float32Array(cnx * cny * cnz);
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++)
    CF[i + cnx * (j + cny * k)] = f([bmin[0] + i * C * h, bmin[1] + j * C * h, bmin[2] + k * C * h]);
  const skip = C * h * 1.8;
  let evals = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const ci = Math.round(i / C), cj = Math.round(j / C), ck = Math.round(k / C);
    const cv = CF[ci + cnx * (cj + cny * ck)];
    if (Math.abs(cv) > skip) { F[i + nx * (j + ny * k)] = cv; continue; }
    F[i + nx * (j + ny * k)] = f([bmin[0] + i * h, bmin[1] + j * h, bmin[2] + k * h]); evals++;
  }
  const idx = new Int32Array(N).fill(-1);
  const verts = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = (i, j, k) => F[i + nx * (j + ny * k)];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; const v = new Array(8);
    for (let c = 0; c < 8; c++) { v[c] = g(i + corner[c][0], j + corner[c][1], k + corner[c][2]); if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += corner[a][0] + t * (corner[b][0] - corner[a][0]);
      sy += corner[a][1] + t * (corner[b][1] - corner[a][1]);
      sz += corner[a][2] + t * (corner[b][2] - corner[a][2]); n++;
    }
    idx[i + nx * (j + ny * k)] = verts.length;
    verts.push([bmin[0] + (i + sx / n) * h, bmin[1] + (j + sy / n) * h, bmin[2] + (k + sz / n) * h]);
  }
  const tris = [];
  const ci = (i, j, k) => idx[i + nx * (j + ny * k)];
  function quad(a, b, c, d, flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) [b, d] = [d, b];
    // choose shorter diagonal
    if (len(sub(verts[a], verts[c])) < len(sub(verts[b], verts[d]))) tris.push(a, b, c, a, c, d); else tris.push(a, b, d, b, c, d);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = g(i, j, k) < 0, b = g(i + 1, j, k) < 0; if (a === b) continue;
    quad(ci(i, j - 1, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i, j - 1, k), !a);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g(i, j, k) < 0, b = g(i, j + 1, k) < 0; if (a === b) continue;
    quad(ci(i - 1, j, k - 1), ci(i - 1, j, k), ci(i, j, k), ci(i, j, k - 1), !a);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g(i, j, k) < 0, b = g(i, j, k + 1) < 0; if (a === b) continue;
    quad(ci(i - 1, j - 1, k), ci(i, j - 1, k), ci(i, j, k), ci(i - 1, j, k), !a);
  }
  return { verts, tris, evals, dims: [nx, ny, nz] };
}
function grad(f, p, e = 0.0004) {
  return norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
}
function finish(f, mesh, iters = 3) {
  // project to surface + laplacian relax tangentially
  const { verts, tris } = mesh;
  for (let it = 0; it < 2; it++) for (let i = 0; i < verts.length; i++) { const p = verts[i]; const d = f(p); const n = grad(f, p); verts[i] = sub(p, mul(n, d)); }
  const nb = verts.map(() => new Set());
  for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  for (let it = 0; it < iters; it++) {
    const nv = verts.map((p, i) => { let s = [0, 0, 0]; for (const j of nb[i]) s = add(s, verts[j]); return nb[i].size ? mul(s, 1 / nb[i].size) : p; });
    for (let i = 0; i < verts.length; i++) { const p = mix3(verts[i], nv[i], 0.5); const d = f(p); const n = grad(f, p); verts[i] = sub(p, mul(n, d)); }
  }
  const normals = verts.map((p) => grad(f, p));
  // fix winding
  for (let t = 0; t < tris.length; t += 3) {
    const a = verts[tris[t]], b = verts[tris[t + 1]], c = verts[tris[t + 2]];
    const fn = cross(sub(b, a), sub(c, a));
    const nn = add(add(normals[tris[t]], normals[tris[t + 1]]), normals[tris[t + 2]]);
    if (dot(fn, nn) < 0) { const tmp = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = tmp; }
  }
  return normals;
}
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- build body ----------
let t0 = Date.now();
const H = +(process.env.CELL || 0.0026);
const body = surfaceNets(sdf, V(-0.2, -0.004, -0.83), V(0.2, 0.47, 0.46), H);
const bodyN = finish(sdf, body, 2);
console.log('body verts', body.verts.length, 'tris', body.tris.length / 3, 'evals', body.evals, 'grid', body.dims.join('x'), (Date.now() - t0) + 'ms');

// ---------- ears ----------
const ears = [];
for (const s of [1, -1]) {
  const m = surfaceNets(earSdf, V(-0.036, -0.022, -0.026), V(0.036, 0.056, 0.012), 0.0015);
  const n = finish(earSdf, m, 1);
  const X = earXform(s);
  // inner side: local normal z > 0 and in front of cup
  const inner = m.verts.map((p, i) => sstep(0.1, 0.6, n[i][2]) * sstep(0.004, 0.012, p[1]) * (1 - sstep(0.7, 1.0, Math.abs(p[0]) / (EAR_W * (1 - p[1] / EAR_H) + 0.002))));
  const up = m.verts.map(() => [0, 1, 0]);
  ears.push({ verts: m.verts.map(X.apply), normals: n.map(X.rot), tris: m.tris, inner, up: up.map(X.rot), local: m.verts });
  console.log('ear verts', m.verts.length);
}

// ---------- attributes ----------
const NOSE = V(0, 0.352, 0.395);
function bodyAttrs(p, n) {
  const ds = prims.map((q) => q.d(p));
  const dmin = Math.min(...ds);
  const W = {}; const G = {}; let tailT = 0, tailW = 0;
  let asum = 0;
  ds.forEach((d, i) => {
    const a = Math.exp(-(d - dmin) / 0.009); asum += a;
    const bw = prims[i].w.call(prims[i], p);
    for (const k in bw) W[k] = (W[k] || 0) + a * bw[k];
    G[prims[i].g] = (G[prims[i].g] || 0) + a;
    if (prims[i].g === 'tail') { const ti = prims.filter((q) => q.g === 'tail').indexOf(prims[i]); tailT += a * (ti + segT(p, prims[i].a, prims[i].b)) / (TL.length - 1); tailW += a; }
  });
  for (const k in G) G[k] /= asum;
  tailT = tailW > 0 ? tailT / tailW : 0;
  // weights top4
  const arr = Object.entries(W).map(([k, w]) => [+k, w]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const ws = arr.reduce((s, x) => s + x[1], 0);
  const si = [0, 0, 0, 0], sw = [0, 0, 0, 0];
  arr.forEach(([k, w], i) => { si[i] = k; sw[i] = w / ws; });
  const legM = (G.leg || 0) + (G.paw || 0);
  const tailM = G.tail || 0, headM = G.head || 0;
  // comb (fur flow) direction
  const gBody = norm(V(0, -0.45, -1));
  const gBelly = norm(V(0, -1, -0.25));
  const gLeg = norm(V(0, -1, 0.12));
  let gTail = [0, 0, -1];
  if (tailM > 0.01) { const ti = Math.min(TL.length - 2, Math.floor(tailT * (TL.length - 1))); gTail = norm(sub(TL[ti + 1], TL[ti])); }
  const fromNose = norm(add(sub(p, NOSE), V(0, -0.012, -0.01)));
  const bellyM = sstep(0.17, 0.11, p[1]) * (1 - legM) * (1 - tailM);
  let comb = add(add(add(mul(gBody, Math.max(0, 1 - legM - tailM - headM - bellyM)), mul(gBelly, bellyM)), mul(gLeg, legM)), add(mul(gTail, tailM), mul(fromNose, headM)));
  comb = sub(comb, mul(n, dot(comb, n)));
  comb = len(comb) < 1e-4 ? norm(cross(n, [1, 0, 0])) : norm(comb);
  // fur length (m)
  let L = 0.0155;
  const front = sstep(0.12, 0.26, p[2]) * sstep(0.27, 0.12, p[1]); // chest bib fluff
  L = mix(L, 0.021, front * (1 - legM));
  L = mix(L, 0.019, bellyM);
  const dn = len(sub(p, NOSE));
  const headL = mix(0.0035, 0.0125, sstep(0.025, 0.1, dn)) * mix(1, 1.15, sstep(0.03, 0.06, Math.abs(p[0])));
  L = mix(L, headL, headM);
  const legL = mix(0.0055, 0.011, sstep(0.03, 0.15, p[1]));
  L = mix(L, legL, legM);
  L = mix(L, mix(0.017, 0.022, tailT), tailM);
  for (const e of EYES) L *= sstep(EYE_R + 0.0005, EYE_R + 0.009, len(sub(p, e)));
  L *= sstep(0.0085, 0.017, len(sub(p, V(0, 0.351, 0.388))));
  // mouth line
  L *= mix(1, 0.45, sstep(0.006, 0.0, Math.abs(p[1] - 0.327)) * sstep(0.025, 0.0, Math.abs(p[0])) * sstep(0.36, 0.38, p[2]));
  if (p[1] < 0.004) L *= 0.3;
  return { si, sw, comb, L, reg: [tailT * sstep(0.2, 0.6, tailM), legM, 0, 0] };
}
function ao(p, n) {
  let occ = 0, w = 1;
  for (const d of [0.006, 0.014, 0.028, 0.05, 0.08]) { occ += w * Math.max(0, d - sdf(add(p, mul(n, d)))) / d; w *= 0.62; }
  return clamp(1 - 0.55 * occ, 0.15, 1);
}

const P = [], Nn = [], SI = [], SW = [], CB = [], LEN = [], AO = [], REG = [], IDX = [];
body.verts.forEach((p, i) => {
  const n = bodyN[i]; const a = bodyAttrs(p, n);
  P.push(...p); Nn.push(...n); SI.push(...a.si); SW.push(...a.sw); CB.push(...a.comb); LEN.push(a.L); AO.push(ao(p, n)); REG.push(...a.reg);
});
for (const t of body.tris) IDX.push(t);
for (const e of ears) {
  const off = P.length / 3;
  e.verts.forEach((p, i) => {
    const n = e.normals[i];
    P.push(...p); Nn.push(...n); SI.push(B.head, 0, 0, 0); SW.push(1, 0, 0, 0);
    let c = e.up[i]; c = norm(sub(c, mul(n, dot(c, n)))); CB.push(...c);
    const inner = e.inner[i];
    const tip = sstep(0.0, EAR_H, e.local[i][1]);
    LEN.push(mix(mix(0.0055, 0.0025, tip), mix(0.007, 0.003, tip), inner) * sstep(-0.012, 0.0, e.local[i][1]) + 0.004 * (1 - sstep(-0.012, 0.0, e.local[i][1])));
    AO.push(mix(1, 0.6, inner)); REG.push(0, 0, 1 - inner, inner);
  });
  for (const t of e.tris) IDX.push(t + off);
}

const nv = P.length / 3;
const buffers = {
  position: new Float32Array(P), normal: new Float32Array(Nn), skinIndex: new Uint16Array(SI), skinWeight: new Float32Array(SW),
  aComb: new Float32Array(CB), aLen: new Float32Array(LEN), aAO: new Float32Array(AO), aReg: new Float32Array(REG), index: new Uint32Array(IDX),
};
const meta = { vertices: nv, triangles: IDX.length / 3, attrs: {}, bones, eyes: EYES, eyeR: EYE_R, headC: HEADC, nose: NOSE, tail: TL, built: new Date().toISOString() };
let offset = 0; const chunks = [];
for (const [k, arr] of Object.entries(buffers)) {
  const pad = (4 - (offset % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
  meta.attrs[k] = { type: arr.constructor.name, offset, length: arr.length };
  chunks.push(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength)); offset += arr.byteLength;
}
fs.writeFileSync(path.join(OUT, 'cat.bin'), Buffer.concat(chunks));
fs.writeFileSync(path.join(OUT, 'cat.json'), JSON.stringify(meta));
console.log('wrote', nv, 'verts', IDX.length / 3, 'tris', (offset / 1e6).toFixed(1) + 'MB', (Date.now() - t0) + 'ms');
