// Shell-fur shader with procedural tabby coat. Pattern is defined in rest-pose space so it sticks to the body.
import * as THREE from 'three';

const vert = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec3 aComb; attribute float aLen; attribute float aAO; attribute vec4 aReg; attribute vec3 aCoat; attribute vec2 aCoatW;
uniform float uShells; uniform float uBase; uniform float uFurMul; uniform vec3 uEyeL; uniform vec3 uEyeR; uniform float uEyeR0; uniform vec3 uNose;
varying vec3 vRest; varying vec3 vN; varying vec3 vT; varying vec3 vW; varying float vH; varying float vLen; varying float vAO; varying vec4 vReg; varying vec3 vCoat; varying vec2 vCoatW;
void main(){
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec3 comb = aComb;
  #ifdef USE_SKINNING
    comb = (skinMatrix * vec4(aComb, 0.0)).xyz;
  #endif
  float h = uBase > 0.5 ? 0.0 : (float(gl_InstanceID) + 1.0) / uShells;
  float L = aLen * uFurMul;
  float de = min(distance(position, uEyeL), distance(position, uEyeR)) - uEyeR0;
  L *= smoothstep(0.001, 0.011, de);
  L *= smoothstep(0.002, 0.008, length((position - uNose) * vec3(1.0, 1.0, 0.7)));
  vec3 n = normalize(objectNormal);
  transformed += n * (h * L) + normalize(comb) * (h * h * L * 0.6);
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  wp.y -= h * h * L * 0.3;
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  vRest = position; vN = normalize((modelMatrix * vec4(n, 0.0)).xyz); vT = normalize((modelMatrix * vec4(comb, 0.0)).xyz);
  vH = h; vLen = L; vAO = aAO; vReg = aReg; vCoat = aCoat; vCoatW = aCoatW;
}`;

const LIB = /* glsl */`
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
float eMask(vec3 p, vec3 c, vec3 r, float soft){ return 1.0 - smoothstep(1.0 - soft, 1.0 + soft, length((p - c) / r)); }
float stripes(float u, float w){ float s = 0.5 + 0.5 * cos(6.28318 * u); return smoothstep(1.0 - w - 0.13, 1.0 - w + 0.13, s); }
vec3 srgb(vec3 c){ return pow(c, vec3(2.2)); }

// returns albedo (sRGB-ish), white mask in .w via out
vec3 coat(vec3 p, vec4 vReg, out float white, out float tabbyDark){
  vec3 q = p + (vec3(fbm(p * 26.0), fbm(p * 26.0 + 5.2), fbm(p * 26.0 + 9.7)) - 0.5) * 0.018;
  float tailT = vReg.x, legM = vReg.y, earO = vReg.z, earI = vReg.w;
  float tailM = smoothstep(0.0, 0.06, tailT);
  float hm = 1.0 - smoothstep(0.07, 0.1, length((p - uHeadC) * vec3(1.0, 1.0, 1.05)));
  hm = max(hm, earO + earI);
  // ---- white areas ----
  float W = eMask(q, vec3(0.0, 0.205, 0.252), vec3(0.094, 0.135, 0.09), 0.12) * (1.0 - legM);
  W = max(W, eMask(q, vec3(0.0, 0.292, 0.318), vec3(0.046, 0.046, 0.058), 0.15));
  W = max(W, eMask(q, vec3(0.002, 0.326, 0.374), vec3(0.027, 0.019, 0.03), 0.14));
  W = max(W, eMask(q, vec3(0.0, 0.07, 0.06), vec3(0.07, 0.06, 0.19), 0.15) * (1.0 - legM * 0.6));
  { float vy = q.y - 0.085; float vw = clamp(vy, 0.0, 0.1) * 0.55 * (1.0 - smoothstep(0.08, 0.11, vy));
    float vM = (1.0 - smoothstep(vw - 0.008, vw + 0.004, abs(q.x) + (fbm(q * 60.0) - 0.5) * 0.012)) * smoothstep(0.004, 0.012, vy) * (1.0 - smoothstep(0.095, 0.105, vy)) * smoothstep(0.18, 0.24, q.z);
    W *= 1.0 - vM * smoothstep(0.25, 0.45, fbm(q * 38.0) + 0.15); }
  float fpaw = legM * step(0.0, p.z) * (1.0 - smoothstep(0.056, 0.07, q.y + (fbm(q * 50.0) - 0.5) * 0.012));
  float hpaw = legM * step(p.z, 0.0) * (1.0 - smoothstep(0.034, 0.048, q.y + (fbm(q * 50.0) - 0.5) * 0.01));
  W = max(W, max(fpaw, hpaw));
  W *= 1.0 - tailM;
  W *= 1.0 - (earO + earI);
  // ---- tabby ----
  float ub = (q.z + 0.35 * (0.32 - q.y)) / 0.038 + fbm(q * 11.0) * 0.9;
  float sb = stripes(ub, 0.24 + 0.1 * fbm(q * 17.0)) * smoothstep(0.18, 0.42, fbm(q * 22.0 + 3.0)) * smoothstep(0.08, 0.16, q.y);
  float dors = smoothstep(0.24, 0.33, q.y) * (1.0 - smoothstep(0.015, 0.08, abs(q.x))) * 0.8 * smoothstep(0.3, 0.6, fbm(q * 35.0) + 0.25);
  float bodyS = max(sb, dors);
  float ul = q.y / 0.026 + fbm(q * 24.0) * 0.8;
  float sl = stripes(ul, 0.34) * smoothstep(0.04, 0.08, q.y);
  float ut = tailT * 8.0 + fbm(q * 20.0) * 0.45;
  float st = stripes(ut, 0.45);
  float fore = (1.0 - smoothstep(0.012, 0.05, abs(q.x))) * smoothstep(0.372, 0.4, q.y) * smoothstep(0.2, 0.33, q.z);
  float uf = q.x / 0.0118 + fbm(q * 40.0) * 0.35 + 0.5;
  float sf = stripes(uf, 0.36) * fore;
  float crown = smoothstep(0.39, 0.43, q.y) * smoothstep(0.33, 0.24, q.z);
  float cheekZone = smoothstep(0.035, 0.06, abs(q.x)) * smoothstep(0.305, 0.34, q.y) * smoothstep(0.39, 0.33, q.y);
  float uc = (q.y - 0.352 + 0.45 * (q.z - 0.33)) / 0.015 + fbm(q * 40.0) * 0.4;
  float sc = stripes(uc, 0.22) * cheekZone * 0.5;
  float headS = max(max(sf, sc), crown * 0.5);
  float S = mix(bodyS, sl, legM);
  S = mix(S, st, tailM);
  S = mix(S, headS, hm);
  S = max(S, earO * 0.35);
  // ---- base hues ----
  vec3 cBase = vec3(0.52, 0.445, 0.35);
  vec3 cWarm = vec3(0.7, 0.53, 0.34);
  vec3 cGray = vec3(0.44, 0.42, 0.4);
  vec3 cDark = vec3(0.1, 0.085, 0.07);
  float warm = smoothstep(0.16, 0.08, q.y) * smoothstep(0.05, 0.12, abs(q.x)) * (1.0 - legM);
  warm = max(warm, cheekZone * 1.15 * hm);
  warm = max(warm, hm * (1.0 - smoothstep(0.36, 0.40, q.y)) * smoothstep(0.02, 0.045, abs(q.x)) * 0.75);
  warm = max(warm, legM * 0.55);
  warm = max(warm, smoothstep(0.55, 0.75, fbm(q * 9.0)) * 0.45);
  warm *= 0.8;
  float gray = smoothstep(0.26, 0.34, q.y) * (1.0 - hm);
  vec3 tab = mix(cBase, cWarm, warm);
  tab = mix(tab, cGray, gray * 0.35);
  // eye surround: light ring + dark eyeliner
  float de = min(length(p - uEyeL), length(p - uEyeR)) - uEyeR0;
  tab = mix(tab, vec3(0.8, 0.68, 0.5), smoothstep(0.009, 0.004, de) * 0.7);
  tab = mix(tab, vec3(0.62, 0.46, 0.3), cheekZone * hm * 0.55);
  vec3 tailBase = vec3(0.36, 0.31, 0.27);
  tab = mix(tab, tailBase, tailM * 0.8);
  tab = mix(tab, cDark, S * (0.8 - 0.1 * warm));
  tab = mix(tab, cDark * 0.8, smoothstep(0.85, 1.0, tailT));
  vec3 cWhite = vec3(0.93, 0.91, 0.875);
  vec3 col = mix(tab, cWhite, W);
  tabbyDark = S * (1.0 - W);
  white = W;
  return col;
}
vec3 detail(vec3 p, vec3 col, vec4 vReg, out float skin){
  float earI = vReg.w;
  skin = 0.0;
  float de = min(length(p - uEyeL), length(p - uEyeR)) - uEyeR0;
  // eyeliner (skin)
  float liner = smoothstep(0.0032, 0.0012, de);
  col = mix(col, vec3(0.06, 0.05, 0.045), liner);
  skin = max(skin, liner);
  // nose leather + nostrils
  vec3 nq = (p - uNose) / vec3(0.0084, 0.0070, 0.011);
  float tri = max(abs(nq.x) * 0.95 + nq.y * 0.6, -nq.y * 1.25 + 0.05);
  tri = max(tri, abs(nq.x) * 0.75);
  float nose = (1.0 - smoothstep(0.8, 1.0, tri)) * step(0.371, p.z);
  vec3 nc = vec3(0.88, 0.62, 0.62);
  nc = mix(nc, vec3(0.78, 0.52, 0.52), smoothstep(0.5, 1.0, tri));
  float nostril = max(1.0 - smoothstep(0.0012, 0.0024, length((p - (uNose + vec3(0.0045, -0.003, 0.004))) * vec3(1.0, 1.6, 1.0))),
                      1.0 - smoothstep(0.0012, 0.0024, length((p - (uNose + vec3(-0.0045, -0.003, 0.004))) * vec3(1.0, 1.6, 1.0))));
  nc = mix(nc, vec3(0.2, 0.1, 0.1), nostril);
  col = mix(col, nc, nose);
  skin = max(skin, nose);
  // philtrum + mouth line
  float phil = (1.0 - smoothstep(0.0006, 0.0016, abs(p.x))) * step(0.3265, p.y) * step(p.y, 0.3425) * step(0.37, p.z);
  float mx = abs(p.x);
  float mouthY = 0.3268 + 0.0035 * smoothstep(0.0, 0.012, mx) - 0.004 * smoothstep(0.012, 0.024, mx);
  float mouth = (1.0 - smoothstep(0.0005, 0.0013, abs(p.y - mouthY))) * (1.0 - smoothstep(0.012, 0.018, mx)) * step(0.365, p.z);
  col = mix(col, vec3(0.42, 0.32, 0.3), max(phil * 0.7, mouth * 0.45));
  // inner ear skin
  col = mix(col, vec3(0.83, 0.6, 0.57), earI * 0.85);
  skin = max(skin, earI * 0.6);
  return col;
}

`;
const frag = /* glsl */`
uniform float uBase; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform vec3 uFillDir; uniform vec3 uFillCol; uniform vec3 uSky; uniform vec3 uGround;
uniform vec3 uEyeL; uniform vec3 uEyeR; uniform float uEyeR0; uniform vec3 uNose; uniform vec3 uHeadC;
varying vec3 vRest; varying vec3 vN; varying vec3 vT; varying vec3 vW; varying float vH; varying float vLen; varying float vAO; varying vec4 vReg; varying vec3 vCoat; varying vec2 vCoatW;
${LIB}
void main(){
  float skin; float white = vCoatW.x, tdark = vCoatW.y;
  vec3 alb = detail(vRest, vCoat, vReg, skin);
  float h = vH;
  float alpha = 1.0;
  float rnd = 0.5;
  if (uBase < 0.5) {
    if (vLen < 0.0007) discard;
    // strands: two scales of hashed cells around the rest position (constant along the strand)
    float cov = 0.0;
    vec3 p = vRest;
    for (int s = 0; s < 3; s++){
      float cell = s == 0 ? 0.00105 : (s == 1 ? 0.00165 : 0.0007);
      vec3 q = p / cell + float(s) * 17.3;
      vec3 c = floor(q); vec3 f = fract(q);
      vec3 o = hash33(c) * 0.5 + 0.25;
      float r = hash13(c + 11.7);
      float sl = s == 2 ? mix(0.25, 0.5, r) : mix(0.55, 1.0, r);   // strand length fraction
      if (h > sl) continue;
      float d = length(f - o);
      float R = (s == 2 ? 0.55 : 0.5) * pow(1.0 - h / sl, 0.55);
      float aa = fwidth(d) * 0.8 + 1e-4;
      float a = clamp((R - d) / aa + 0.5, 0.0, 1.0);
      if (a > cov) { cov = a; rnd = r; }
    }
    alpha = cov;
    if (alpha < 0.03) discard;
    // per-strand variation + agouti ticking on tabby hair
    float tick = (1.0 - white) * (1.0 - tdark * 0.7);
    alb *= mix(0.82, 1.14, rnd);
    alb = mix(alb, alb * vec3(1.18, 1.1, 0.95), tick * smoothstep(0.35, 0.55, h) * (1.0 - smoothstep(0.65, 0.8, h)));
    alb = mix(alb, alb * 0.55, tick * smoothstep(0.78, 0.98, h) * step(0.4, rnd));
  } else {
    alb *= mix(0.6, 0.95, max(skin, 1.0 - smoothstep(0.0008, 0.004, vLen)));
  }
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uKeyDir);
  float ndl = dot(N, L);
  float wrap = mix(0.45, 0.15, skin);
  float diff = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
  diff = diff * diff * (3.0 - 2.0 * diff);
  float fdl = clamp((dot(N, normalize(uFillDir)) + 0.5) / 1.5, 0.0, 1.0);
  vec3 T = vT - N * dot(vT, N); T = length(T) > 1e-4 ? normalize(T) : vec3(0.0, 1.0, 0.0);
  vec3 Hh = normalize(L + V);
  float th = dot(T, Hh);
  float kk = sqrt(max(0.0, 1.0 - th * th));
  float spec = (pow(kk, 90.0) * 0.06 + pow(kk, 14.0) * 0.025) * smoothstep(-0.2, 0.4, ndl) * (uBase > 0.5 ? 0.0 : h);
  float occ = (uBase > 0.5 ? mix(0.35, 1.0, max(skin, 0.8 * (1.0 - smoothstep(0.0008, 0.004, vLen)))) : mix(mix(0.36, 1.0, pow(h, 0.75)), 1.0, 1.0 - smoothstep(0.001, 0.005, vLen))) * mix(0.42, 1.0, max(vAO, 1.0 - smoothstep(0.009, 0.018, length(vRest - uNose))));
  occ *= mix(0.45, 1.0, smoothstep(0.0, 0.07, vW.y));
  vec3 amb = mix(uGround, uSky, N.y * 0.5 + 0.5);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.45 * smoothstep(-0.3, 0.4, dot(N, L) + 0.3);
  vec3 a = srgb(alb);
  vec3 col = a * (uKeyCol * diff + uFillCol * fdl * 0.35 + amb) * occ + spec * uKeyCol * mix(vec3(1.0), a * 2.0, 0.5) + a * rim * uKeyCol * occ;
  // wet nose gloss
  if (skin > 0.5 && uBase > 0.5) { float sp = pow(max(dot(N, Hh), 0.0), 60.0) * 0.5; col += sp * uKeyCol * skin * step(0.36, vRest.z) * step(vRest.y, 0.362) * step(0.335, vRest.y); }
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const bakeVert = /* glsl */`
attribute vec4 aReg; uniform float uW; uniform float uHt; varying vec3 vRest; varying vec4 vReg;
void main(){ float i = float(gl_VertexID); float x = mod(i, uW), y = floor(i / uW);
  vRest = position; vReg = aReg; gl_PointSize = 1.0; gl_Position = vec4((x + 0.5) / uW * 2.0 - 1.0, (y + 0.5) / uHt * 2.0 - 1.0, 0.0, 1.0); }`;
const bakeFrag = /* glsl */`
uniform vec3 uEyeL; uniform vec3 uEyeR; uniform float uEyeR0; uniform vec3 uNose; uniform vec3 uHeadC; uniform float uPass;
varying vec3 vRest; varying vec4 vReg;
${LIB}
void main(){ float w, td; vec3 c = coat(vRest, vReg, w, td); gl_FragColor = uPass < 0.5 ? vec4(c, 1.0) : vec4(w, td, 0.0, 1.0); }`;

// Evaluate the (expensive, fbm-heavy) coat pattern once per vertex on the GPU and store it as attributes.
export function bakeCoat(renderer, geo, shared) {
  const n = geo.attributes.position.count, W = 1024, H = Math.ceil(n / W);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setAttribute('aReg', geo.attributes.aReg);
  const mat = new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader: bakeFrag, uniforms: { ...shared, uW: { value: W }, uHt: { value: H }, uPass: { value: 0 } } });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(pts); const cam = new THREE.Camera();
  const out = [];
  const prevTM = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (let pass = 0; pass < 2; pass++) {
    mat.uniforms.uPass.value = pass; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(sc, cam);
    const buf = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); out.push(buf);
  }
  renderer.setRenderTarget(null); renderer.toneMapping = prevTM; rt.dispose(); mat.dispose();
  const C = new Float32Array(n * 3), WT = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { C[i * 3] = out[0][i * 4]; C[i * 3 + 1] = out[0][i * 4 + 1]; C[i * 3 + 2] = out[0][i * 4 + 2]; WT[i * 2] = out[1][i * 4]; WT[i * 2 + 1] = out[1][i * 4 + 1]; }
  return { aCoat: new THREE.BufferAttribute(C, 3), aCoatW: new THREE.BufferAttribute(WT, 2) };
}

export function makeFurMaterials(meta, lights) {
  const shared = {
    uShells: { value: 40 }, uFurMul: { value: 1.0 },
    uKeyDir: { value: lights.keyDir }, uKeyCol: { value: lights.keyCol }, uFillDir: { value: lights.fillDir }, uFillCol: { value: lights.fillCol },
    uSky: { value: lights.sky }, uGround: { value: lights.ground },
    uEyeL: { value: new THREE.Vector3(...meta.eyes[0]) }, uEyeR: { value: new THREE.Vector3(...meta.eyes[1]) }, uEyeR0: { value: meta.eyeR },
    uNose: { value: new THREE.Vector3(0, 0.351, 0.383) }, uHeadC: { value: new THREE.Vector3(...meta.headC) },
  };
  const base = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...shared, uBase: { value: 1 } } });
  const shells = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...shared, uBase: { value: 0 } }, alphaToCoverage: true, side: THREE.FrontSide });
  return { base, shells, shared };
}
