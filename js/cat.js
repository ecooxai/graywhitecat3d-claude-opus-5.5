// Loads the baked procedural cat, builds skinned base + instanced fur shells, eyes and whiskers.
import * as THREE from 'three';
import { makeFurMaterials, bakeCoat } from './fur.js';

const TYPES = { Float32Array, Uint16Array, Uint32Array };

export async function loadCat(lights, renderer) {
  const [meta, bin] = await Promise.all([
    fetch('assets/cat.json').then((r) => r.json()),
    fetch('assets/cat.bin').then((r) => r.arrayBuffer()),
  ]);
  const A = {};
  for (const [k, a] of Object.entries(meta.attrs)) A[k] = new TYPES[a.type](bin, a.offset, a.length);
  const attrs = {
    position: new THREE.BufferAttribute(A.position, 3), normal: new THREE.BufferAttribute(A.normal, 3),
    skinIndex: new THREE.Uint16BufferAttribute(A.skinIndex, 4), skinWeight: new THREE.BufferAttribute(A.skinWeight, 4),
    aComb: new THREE.BufferAttribute(A.aComb, 3), aLen: new THREE.BufferAttribute(A.aLen, 1), aAO: new THREE.BufferAttribute(A.aAO, 1), aReg: new THREE.BufferAttribute(A.aReg, 4),
  };
  const index = new THREE.BufferAttribute(A.index, 1);
  const mats = makeFurMaterials(meta, lights);
  { const tmp = new THREE.BufferGeometry(); tmp.setAttribute('position', attrs.position); tmp.setAttribute('aReg', attrs.aReg); Object.assign(attrs, bakeCoat(renderer, tmp, mats.shared)); }
  const g0 = new THREE.BufferGeometry();
  const g1 = new THREE.InstancedBufferGeometry();
  for (const g of [g0, g1]) { for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, v); g.setIndex(index); }

  // skeleton
  const bones = {}; const list = [];
  for (const b of meta.bones) {
    const bone = new THREE.Bone(); bone.name = b.name;
    const pp = b.parent >= 0 ? meta.bones[b.parent].pos : [0, 0, 0];
    bone.position.set(b.pos[0] - pp[0], b.pos[1] - pp[1], b.pos[2] - pp[2]);
    if (b.parent >= 0) list[b.parent].add(bone);
    bones[b.name] = bone; list.push(bone);
  }
  const skeleton = new THREE.Skeleton(list);
  const base = new THREE.SkinnedMesh(g0, mats.base);
  base.add(list[0]);
  base.bind(skeleton);
  base.castShadow = true; base.frustumCulled = false;
  const shells = new THREE.SkinnedMesh(g1, mats.shells);
  shells.bind(skeleton, base.bindMatrix);
  shells.frustumCulled = false;
  const setShells = (n) => { g1.instanceCount = n; mats.shared.uShells.value = n; };
  setShells(40);

  const group = new THREE.Group();
  group.add(base, shells);

  // ---------- eyes ----------
  const head = bones.head; const headPos = new THREE.Vector3(...meta.bones.find((b) => b.name === 'head').pos);
  const irisTex = makeIrisTexture();
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: irisTex, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25, specularIntensity: 0.6 });
  const eyeGeo = new THREE.SphereGeometry(meta.eyeR, 64, 48); eyeGeo.rotateX(Math.PI / 2);
  const eyes = [];
  meta.eyes.forEach((e) => {
    const pivot = new THREE.Object3D();
    pivot.position.set(e[0] - headPos.x, e[1] - headPos.y, e[2] - headPos.z);
    const m = new THREE.Mesh(eyeGeo, eyeMat);
    pivot.add(m); head.add(pivot); eyes.push(pivot);
    pivot.userData.side = Math.sign(e[0]);
  });

  // ---------- whiskers ----------
  const wMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.92 });
  const wg = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const s of [1, -1]) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const start = new THREE.Vector3(s * (0.011 + c * 0.0045), 0.338 - r * 0.0042 + c * 0.0006, 0.383 - c * 0.004 - Math.abs(r - 1.5) * 0.001);
      const L = 0.065 + rnd() * 0.035 - r * 0.004;
      const dir = new THREE.Vector3(s * 1, 0.25 - r * 0.17 + (rnd() - 0.5) * 0.08, 0.22 - c * 0.12).normalize();
      wg.push(whisker(start, dir, L, 0.00042, new THREE.Vector3(0, -0.35 - r * 0.1, 0)));
    }
    for (let i = 0; i < 3; i++) { // brow whiskers
      const start = new THREE.Vector3(s * (0.03 + i * 0.006), 0.393 + i * 0.002, 0.364 - i * 0.004);
      const dir = new THREE.Vector3(s * 0.55, 0.8, 0.25).normalize();
      wg.push(whisker(start, dir, 0.035 + i * 0.006, 0.00032, new THREE.Vector3(s * 0.4, -0.25, 0)));
    }
  }
  const whiskers = new THREE.Mesh(mergeGeos(wg), wMat);
  whiskers.position.copy(headPos).negate();
  head.add(whiskers);

  return { meta, group, base, shells, bones, skeleton, eyes, mats, setShells, headPos };
}

function whisker(start, dir, L, r0, bend) {
  const pts = []; const N = 14;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(start.clone().addScaledVector(dir, L * t).addScaledVector(bend, L * t * t * 0.5)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 20, r0, 5, false);
  // taper
  const pos = g.attributes.position; const seg = 21; const rad = 6;
  for (let i = 0; i < seg; i++) {
    const t = i / (seg - 1); const c = curve.getPointAt(t); const k = Math.max(0.12, 1 - t * 0.92);
    for (let j = 0; j < rad; j++) { const vi = i * rad + j; const v = new THREE.Vector3().fromBufferAttribute(pos, vi).sub(c).multiplyScalar(k).add(c); pos.setXYZ(vi, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
function mergeGeos(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) { P.set(g.attributes.position.array, ov * 3); Nn.set(g.attributes.normal.array, ov * 3); for (let i = 0; i < g.index.count; i++) I[oi + i] = g.index.array[i] + ov; ov += g.attributes.position.count; oi += g.index.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); m.setIndex(new THREE.BufferAttribute(I, 1));
  return m;
}

function makeIrisTexture() {
  // equirect around the eye's forward pole: canvas row 0 = pupil centre, angle from pole = row/H * 180deg
  const W = 1024, H = 1024; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const deg = (d) => (d / 180) * H;
  const img = x.createImageData(W, H); const D = img.data;
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const fib = new Float32Array(W); for (let i = 0; i < W; i++) fib[i] = r();
  // smooth fibres
  const fs = new Float32Array(W); for (let i = 0; i < W; i++) { let a = 0; for (let k = -3; k <= 3; k++) a += fib[(i + k + W) % W]; fs[i] = a / 7; }
  const pupil = 29, irisOut = 72;
  for (let y = 0; y < H; y++) {
    const a = (y / H) * 180;
    for (let i = 0; i < W; i++) {
      let col;
      const f = fib[i] * 0.6 + fs[i] * 0.4;
      if (a < pupil - 0.8) col = [6, 6, 8];
      else if (a < pupil + 0.8) { const t = (a - pupil + 0.8) / 1.6; col = mix3([6, 6, 8], [70, 58, 20], t); }
      else if (a < irisOut) {
        const t = (a - pupil) / (irisOut - pupil);
        let base = t < 0.2 ? mix3([110, 92, 30], [205, 150, 42], t / 0.2) : t < 0.82 ? mix3([205, 150, 42], [228, 168, 56], (t - 0.2) / 0.62) : mix3([228, 168, 56], [150, 92, 26], (t - 0.82) / 0.18);
        const k = 0.78 + 0.44 * f + 0.12 * Math.sin(i * 0.31 + t * 9);
        base = base.map((v) => v * k);
        const ring = Math.exp(-(((t - 0.12) / 0.06) ** 2)) * 0.25; base = base.map((v) => v * (1 - ring));
        col = base;
      } else if (a < irisOut + 4) { const t = (a - irisOut) / 4; col = mix3([60, 36, 14], [30, 22, 14], t); }
      else col = [206, 196, 170];
      const o = (y * W + i) * 4; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
