// Procedural rig: walk cycle (lateral-sequence gait, 2-bone IK, foot roll), sit pose and idle, all blended.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (x) => x - Math.floor(x);
const lerp = (a, b, t) => a + (b - a) * t;

const TOE = { fL: [0.068, 0.016, 0.192], fR: [-0.068, 0.016, 0.192], hL: [0.082, 0.016, -0.145], hR: [-0.082, 0.016, -0.145] };

export const GAIT = { period: 1.08, stride: 0.15, duty: 0.64 };

export class CatRig {
  constructor(cat) {
    this.cat = cat; this.b = cat.bones;
    this.P = {}; for (const b of cat.meta.bones) this.P[b.name] = new THREE.Vector3(...b.pos);
    const P = this.P;
    const ang = (a, b) => Math.atan2(b.y - a.y, b.z - a.z);
    const len2 = (a, b) => Math.hypot(b.y - a.y, b.z - a.z);
    this.legs = [];
    for (const s of ['L', 'R']) {
      for (const front of [true, false]) {
        const u = front ? 'fUpper' + s : 'hThigh' + s, l = front ? 'fLower' + s : 'hShin' + s, e = front ? 'fPaw' + s : 'hFoot' + s;
        const toe = new THREE.Vector3(...TOE[(front ? 'f' : 'h') + s]);
        this.legs.push({
          key: (front ? 'f' : 'h') + s, front, side: s === 'L' ? 1 : -1, u, l, e, parent: front ? 'chest' : 'pelvis', toe,
          a: len2(P[u], P[l]), bl: len2(P[l], P[e]), lp: len2(P[e], toe),
          restU: ang(P[u], P[l]), restL: ang(P[l], P[e]), restP: ang(P[e], toe), bend: front ? -1 : 1,
          off: { hL: 0, fL: 0.25, hR: 0.5, fR: 0.75 }[(front ? 'f' : 'h') + s],
        });
      }
    }
    this.nTail = cat.meta.tail.length - 1;
    this.w = { walk: 1, sit: 0 }; this.target = { walk: 1, sit: 0 };
    this.mode = 'walk'; this.path = 'circle'; this.theta = 0; this.phase = 0; this.time = 0;
    this.pathR = 0.62; this.lookTarget = null;
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3();
  }
  setMode(m, immediate = false) {
    this.mode = m;
    this.target = { walk: m === 'walk' || m === 'treadmill' ? 1 : 0, sit: m === 'sit' ? 1 : 0 };
    this.path = m === 'walk' ? 'circle' : 'none';
    if (immediate) this.w = { ...this.target };
  }
  // ---- pose generators (all angles rad, positions root-local) ----
  walkPose(ph) {
    const { stride: S, duty: D } = GAIT; const p = this.basePose();
    p.rootY = -0.004 * Math.cos(TAU * 2 * (ph - 0.08)) + 0.016;
    p.pelvisRz = 0.045 * Math.sin(TAU * ph); p.pelvisRy = 0.05 * Math.sin(TAU * (ph + 0.25));
    p.chestRz = -0.04 * Math.sin(TAU * (ph - 0.25)); p.chestRy = -0.06 * Math.sin(TAU * ph);
    p.spine1Ry = -0.02 * Math.sin(TAU * (ph + 0.25)); p.spine2Ry = 0.02 * Math.sin(TAU * ph);
    p.pelvisRx = -0.015 * Math.sin(TAU * 2 * ph);
    p.neckRx = 0.02 + 0.03 * Math.sin(TAU * 2 * (ph - 0.15)); p.headRx = -0.02 - 0.02 * Math.sin(TAU * 2 * (ph - 0.15));
    p.headRz = -(p.chestRz) * 0.7; p.headRy = -(p.chestRy + p.spine2Ry) * 0.8;
    p.bellyY = 0.0035 * Math.cos(TAU * 2 * ph - 1.6); p.bellyX = 0.0025 * Math.sin(TAU * ph - 1.2);
    for (let i = 0; i < this.nTail; i++) {
      p.tail[i].rx = i === 0 ? 0.55 : -0.06 - i * 0.025;
      p.tail[i].ry = 0.1 * Math.sin(TAU * ph - i * 0.55) * (0.5 + i * 0.15);
    }
    for (const L of this.legs) {
      const f = frac(ph + L.off); const toe = L.toe.clone(); let paw = L.restP;
      if (f < D) {
        const s = f / D; toe.z += S * D * (0.5 - s);
        if (!L.front) paw -= 0.55 * sstep(0.6, 1.0, s); else paw -= 0.35 * sstep(0.7, 1.0, s);
      } else {
        const s = (f - D) / (1 - D);
        const e = s - Math.sin(TAU * s) / TAU;
        toe.z += S * D * (-0.5 + e);
        const lift = L.front ? 0.036 : 0.03;
        toe.y += lift * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), 1.2);
        paw -= (L.front ? 1.25 : 0.7) * Math.sin(Math.PI * Math.pow(s, 0.85)) + (L.front ? 0.35 : 0.55) * (1 - sstep(0.0, 0.35, s));
      }
      p.feet[L.key] = { toe, paw };
    }
    return p;
  }
  basePose() {
    const p = { rootY: 0, rootZ: 0, pelvisRx: 0, pelvisRy: 0, pelvisRz: 0, spine1Rx: 0, spine1Ry: 0, spine2Rx: 0, spine2Ry: 0, chestRx: 0, chestRy: 0, chestRz: 0, neckRx: 0, neckRy: 0, headRx: 0, headRy: 0, headRz: 0, bellyY: 0, bellyX: 0, squash: 0, shDrop: 0, tail: [], feet: {} };
    for (let i = 0; i < this.nTail; i++) p.tail.push({ rx: 0, ry: 0 });
    return p;
  }
  standPose(t) {
    const p = this.basePose();
    const br = Math.sin(TAU * t / 3.2);
    p.bellyY = 0.002 * br; p.chestRx = -0.004 * br; p.rootY = 0.018;
    for (let i = 0; i < this.nTail; i++) { p.tail[i].rx = i === 0 ? -0.15 : 0.12; p.tail[i].ry = 0.06 * Math.sin(TAU * t / 4 - i * 0.5); }
    for (const L of this.legs) p.feet[L.key] = { toe: L.toe.clone(), paw: L.restP };
    return p;
  }
  sitPose(t) {
    const p = this.basePose();
    const br = Math.sin(TAU * t / 3.4);
    const S = this.sitP || {};
    p.rootY = S.rootY ?? -0.1; p.rootZ = S.rootZ ?? 0.0; p.squash = S.squash ?? 0.25; p.shDrop = S.shDrop ?? 0.03;
    p.pelvisRx = S.pelvis ?? -0.5; p.spine1Rx = S.spine1 ?? -0.05; p.spine2Rx = S.spine2 ?? -0.05; p.chestRx = (S.chest ?? 0.0) - 0.004 * br;
    p.neckRx = S.neck ?? 0.3; p.headRx = S.head ?? 0.28; p.headRy = 0.12 + 0.03 * Math.sin(TAU * t / 7); p.headRz = -0.08;
    p.bellyY = 0.0022 * br;
    const tr = S.tr || [-0.5, -0.05, 0.0, 0.0, 0.0, 0.0, 0.0], ty = S.ty || [1.4, 0.35, 0.4, 0.5, 0.55, 0.55, 0.5];
    for (let i = 0; i < this.nTail; i++) { p.tail[i].rx = tr[i] ?? 0; p.tail[i].ry = (ty[i] ?? 0.5) + (i > 4 ? 0.05 * Math.sin(TAU * t / 3 - i) : 0); }
    for (const L of this.legs) {
      if (L.front) p.feet[L.key] = { toe: new THREE.Vector3(L.side * (S.fx ?? 0.08), 0.016, S.fz ?? 0.2), paw: L.restP };
      else p.feet[L.key] = { toe: new THREE.Vector3(L.side * (S.hx ?? 0.11), 0.016, S.hz ?? -0.05), paw: S.hp ?? 0.0 };
    }
    return p;
  }
  blend(a, b, t) {
    if (t <= 0) return a; if (t >= 1) return b;
    const o = this.basePose();
    for (const k in o) if (typeof o[k] === 'number') o[k] = lerp(a[k], b[k], t);
    for (let i = 0; i < this.nTail; i++) { o.tail[i].rx = lerp(a.tail[i].rx, b.tail[i].rx, t); o.tail[i].ry = lerp(a.tail[i].ry, b.tail[i].ry, t); }
    for (const k in a.feet) o.feet[k] = { toe: a.feet[k].toe.clone().lerp(b.feet[k].toe, t), paw: lerp(a.feet[k].paw, b.feet[k].paw, t) };
    // lift feet a bit mid-transition so they don't scrape
    const lift = Math.sin(Math.PI * t) * 0.02; for (const k in o.feet) o.feet[k].toe.y += lift;
    return o;
  }
  update(dt, t) {
    this.time = t;
    const k = 1 - Math.exp(-dt * 3.0);
    for (const m of ['walk', 'sit']) this.w[m] = lerp(this.w[m], this.target[m], k);
    if (Math.abs(this.w.walk - this.target.walk) < 1e-3) this.w.walk = this.target.walk;
    if (Math.abs(this.w.sit - this.target.sit) < 1e-3) this.w.sit = this.target.sit;
    this.phase = frac(this.phase + (dt / GAIT.period) * Math.max(this.w.walk, 0.0001));
    if (this.w.walk < 0.002) this.phase = 0;
    const speed = GAIT.stride / GAIT.period;
    if (this.path === 'circle' || (this.mode !== 'walk' && this.w.walk > 0.01 && this.wasCircle)) this.theta += (speed * this.w.walk * dt) / this.pathR;
    this.wasCircle = this.path === 'circle' ? true : this.wasCircle && this.w.walk > 0.01;
    let pose = this.blend(this.standPose(t), this.walkPose(this.phase), this.w.walk);
    pose = this.blend(pose, this.sitPose(t), this.w.sit);
    this.apply(pose);
  }
  setPathState(theta, phase) { this.theta = theta; this.phase = phase; }
  apply(p) {
    const b = this.b;
    const root = b.root;
    const onCircle = this.mode === 'walk' || this.wasCircle;
    if (onCircle) {
      const R = this.pathR, th = this.theta;
      root.position.set(R * Math.sin(th), p.rootY, R * Math.cos(th));
      root.rotation.set(0, th + Math.PI / 2, 0);
    } else {
      root.position.set(0, p.rootY, p.rootZ);
      root.rotation.set(0, 0, 0);
    }
    const turn = onCircle ? this.w.walk * 0.06 : 0;
    b.pelvis.rotation.set(p.pelvisRx, p.pelvisRy - turn, p.pelvisRz);
    b.spine1.rotation.set(p.spine1Rx, p.spine1Ry + turn * 0.6, 0);
    b.spine2.rotation.set(p.spine2Rx, p.spine2Ry + turn * 0.6, 0);
    b.chest.rotation.set(p.chestRx, p.chestRy + turn * 0.4, p.chestRz);
    b.neck.rotation.set(p.neckRx, p.neckRy + turn * 0.5, 0);
    b.head.rotation.set(p.headRx, p.headRy + turn * 0.4, p.headRz);
    for (const [n, par] of [['spine1', 'pelvis'], ['spine2', 'spine1'], ['chest', 'spine2']]) { const r = this.P[n].clone().sub(this.P[par]); b[n].position.set(r.x, r.y, r.z * (1 - p.squash)); }
    for (const s of ['L', 'R']) { const r = this.P['fUpper' + s].clone().sub(this.P.chest); b['fUpper' + s].position.set(r.x, r.y - p.shDrop, r.z - p.shDrop * 0.3); }
    b.belly.position.set(this.P.belly.x - this.P.spine1.x + p.bellyX, this.P.belly.y - this.P.spine1.y + p.bellyY, this.P.belly.z - this.P.spine1.z);
    for (let i = 0; i < this.nTail; i++) b['tail' + i].rotation.set(p.tail[i].rx, p.tail[i].ry, 0, 'YXZ');
    root.updateMatrixWorld(true);
    for (const L of this.legs) {
      const f = p.feet[L.key];
      const tw = f.toe.clone().applyMatrix4(root.matrixWorld);
      this.solveLeg(L, tw, f.paw);
    }
    root.updateMatrixWorld(true);
    this.aimEyes();
  }
  pitchTo(name) {
    let s = 0; let o = this.b[name];
    while (o && o.isBone) { if (o.name !== 'root') s += o.rotation.x; o = o.parent; }
    return s;
  }
  solveLeg(L, toeW, pawAng) {
    const par = this.b[L.parent], U = this.b[L.u], Lo = this.b[L.l], E = this.b[L.e];
    par.updateWorldMatrix(true, false);
    const inv = this._m.copy(par.matrixWorld).invert();
    const t = this._v.copy(toeW).applyMatrix4(inv);
    const aP = pawAng + this.pitchTo(L.parent);
    const wz = t.z - L.lp * Math.cos(aP), wy = t.y - L.lp * Math.sin(aP);
    const Sz = U.position.z, Sy = U.position.y;
    let dz = wz - Sz, dy = wy - Sy; let D = Math.hypot(dz, dy);
    D = clamp(D, Math.abs(L.a - L.bl) + 1e-4, L.a + L.bl - 1e-4);
    const phi = Math.atan2(dy, dz);
    const A = Math.acos(clamp((L.a * L.a + D * D - L.bl * L.bl) / (2 * L.a * D), -1, 1));
    const aU = phi + L.bend * A;
    const Ez = Sz + L.a * Math.cos(aU), Ey = Sy + L.a * Math.sin(aU);
    const aL = Math.atan2(wy - Ey, wz - Ez);
    const RU = -(aU - L.restU), RL = -(aL - L.restL), RP = -(aP - L.restP);
    U.rotation.set(RU, 0, 0); Lo.rotation.set(RL - RU, 0, 0); E.rotation.set(RP - RL, 0, 0);
  }
  aimEyes() {
    const cam = this.lookTarget; if (!cam) return;
    for (const e of this.cat.eyes) {
      e.rotation.set(0, 0, 0); e.updateWorldMatrix(true, false);
      const local = e.worldToLocal(cam.clone());
      let yaw = Math.atan2(local.x, local.z), pitch = Math.atan2(-local.y, Math.hypot(local.x, local.z));
      yaw = clamp(yaw, -0.3, 0.3) * 0.6; pitch = clamp(pitch, -0.25, 0.25) * 0.6;
      e.rotation.set(pitch, yaw, 0, 'YXZ');
    }
  }
}
