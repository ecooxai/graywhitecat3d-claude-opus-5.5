import * as THREE from 'three';
import { OrbitControls } from '../vendor/addons/OrbitControls.js';
import { loadCat } from './cat.js';
import { CatRig, GAIT } from './anim.js';
import { BUILD } from './build.js';

const Q = new URLSearchParams(location.search);
if (Q.has('clean')) document.body.classList.add('clean');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: Q.has('capture'), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, +(Q.get('dpr') || 2)));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const BG = new THREE.Color('#bfe1f7');
const scene = new THREE.Scene();
scene.background = BG; scene.fog = new THREE.Fog(BG, 3.5, 10);
const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 50);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.24, 0); controls.enableDamping = true; controls.minDistance = 0.4; controls.maxDistance = 5; controls.maxPolarAngle = Math.PI * 0.49;
camera.position.set(0.9, 0.75, 2.1);

// environment (procedural softbox room, for eye/whisker reflections)
{
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ float y = normalize(p).y; vec3 c = mix(vec3(0.55,0.62,0.68), vec3(0.75,0.88,1.0), smoothstep(-0.2,0.6,y)); gl_FragColor = vec4(c,1.); }' }));
  env.add(room);
  const box = (w, h, pos, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.copy(pos); m.lookAt(0, 0, 0); env.add(m); };
  box(2.4, 1.6, new THREE.Vector3(-1.8, 2.6, 2.6), 6);
  box(1.4, 3, new THREE.Vector3(3.2, 1.2, 0.5), 2.2);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.8;
}

// lights (camera-relative key so all views are lit as in the studio photo)
const lights = { keyDir: new THREE.Vector3(-0.45, 0.85, 0.6).normalize(), keyCol: new THREE.Color(1.0, 0.96, 0.9).multiplyScalar(1.55), fillDir: new THREE.Vector3(0.7, 0.3, 0.4).normalize(), fillCol: new THREE.Color(0.9, 0.95, 1.0), sky: new THREE.Color(0.5, 0.56, 0.64), ground: new THREE.Color(0.3, 0.27, 0.24) };
const key = new THREE.DirectionalLight(0xfff4e6, 2.2);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 6 });
key.shadow.radius = 6; key.shadow.blurSamples = 16; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01;
scene.add(key, key.target);
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x8a7a68, 0.9));

// ground
const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 96), new THREE.MeshStandardMaterial({ color: '#d4eaf8', roughness: 1, metalness: 0 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const contact = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ float d = length(u*vec2(1.0,0.8))/0.4; gl_FragColor = vec4(0.12,0.16,0.2, 0.28*pow(1.0-smoothstep(0.0,1.0,d),2.0)); }' }));
contact.rotation.x = -Math.PI / 2; contact.position.y = 0.0015; scene.add(contact);

// name label above the model
function makeLabel(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d');
  x.font = '600 96px system-ui, -apple-system, Segoe UI, sans-serif';
  const w = Math.min(1000, x.measureText(text).width + 120);
  x.fillStyle = 'rgba(15,28,40,0.86)'; const r = 80, X = (1024 - w) / 2, Y = 16, H = 160;
  x.beginPath(); x.roundRect(X, Y, w, H, r); x.fill();
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(0.42, 0.42 * 192 / 1024, 1); s.renderOrder = 10;
  return s;
}
const label = makeLabel('Claude Opus 5.5'); scene.add(label);
document.getElementById('badge').textContent = `Claude Opus 5.5 · Claude Code · iteration ${BUILD.iteration}${BUILD.score ? ' · ' + BUILD.score + '/100' : ''}`;

const cat = await loadCat(lights, renderer);
scene.add(cat.group);
const rig = new CatRig(cat);
rig.lookTarget = camera.position;
document.getElementById('loading').remove();
if (Q.get('sitp')) rig.sitP = JSON.parse(Q.get('sitp'));
const shellsQ = +(Q.get('shells') || 32); cat.setShells(shellsQ);

let mode = Q.get('mode') || 'walk';
let spin = false;
function setMode(m, immediate) {
  mode = m; rig.setMode(m === 'stand' ? 'stand' : m, immediate);
  document.querySelectorAll('.btns button[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
}
document.querySelectorAll('.btns button[data-mode]').forEach((b) => b.onclick = () => setMode(b.dataset.mode));
document.getElementById('spin').onclick = (e) => { spin = !spin; e.target.classList.toggle('on', spin); };
setMode(mode, true);

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const camRel = new THREE.Vector3();
function updateLights() {
  // key light keeps its direction relative to the camera azimuth
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  const d = lights.keyDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), az);
  cat.mats.shared.uKeyDir.value.copy(d);
  cat.mats.shared.uFillDir.value.copy(new THREE.Vector3(0.7, 0.3, 0.4).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), az));
  const c = cat.bones.root.position;
  key.target.position.set(c.x, 0.2, c.z); key.position.copy(key.target.position).addScaledVector(d, 3);
  contact.position.x = c.x; contact.position.z = c.z;
}
function updateLabel() {
  const r = cat.bones.root; const hp = new THREE.Vector3(); cat.bones.head.getWorldPosition(hp);
  label.position.set(hp.x, hp.y + 0.15, hp.z);
}

let follow = !Q.has('nofollow');
const clock = new THREE.Clock(); let t = 0; let frozen = Q.has('capture');
const CAPTURE = Q.has('capture');
function frame() {
  if (CAPTURE) { requestAnimationFrame(frame); return; }
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!frozen) { t += dt; rig.update(dt, t); }
  if (spin) { const a = 0.25 * dt; camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(controls.target); }
  if (follow && !frozen && (mode === 'walk' || rig.wasCircle)) {
    const c = cat.bones.root.position; const tgt = new THREE.Vector3(c.x, 0.22, c.z);
    const delta = tgt.clone().sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 2.5));
    controls.target.add(delta); camera.position.add(delta);
  }
  controls.update();
  updateLights(); updateLabel();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- test / capture hooks ----
const VIEWS = { front: 0, front3q: 35, left: 90, back: 180, right: 270, back3q: 145, right3q: 320 };
window.__setView = (name, dist = 1.3, h = 0.36, ty = 0.22) => {
  const a = (typeof name === 'number' ? name : VIEWS[name] ?? 0) * Math.PI / 180;
  const c = cat.bones.root.position;
  controls.target.set(c.x, ty, c.z);
  camera.position.set(c.x + Math.sin(a) * dist, h, c.z + Math.cos(a) * dist);
  camera.lookAt(controls.target); controls.update();
};
window.__cam = (x, y, z, tx, ty, tz) => { controls.target.set(tx, ty, tz); camera.position.set(x, y, z); controls.update(); };
window.__pose = (m, time = 0) => {
  frozen = true; setMode(m, true);
  rig.setPathState(m === 'walk' ? (GAIT.stride / GAIT.period) * time / rig.pathR : 0, (time / GAIT.period) % 1);
  rig.update(0, time);
};
window.__render = () => { updateLights(); updateLabel(); renderer.render(scene, camera); };
window.__unfreeze = () => { frozen = false; };
let vt = 0;
window.__mode = (m) => setMode(m, false);
window.__step = (dt) => { vt += dt; rig.update(dt, vt); };
window.__orbit = (azDeg, dist, h, ty) => { const c = cat.bones.root.position; const a = azDeg * Math.PI / 180; controls.target.set(c.x, ty, c.z); camera.position.set(c.x + Math.sin(a) * dist, h, c.z + Math.cos(a) * dist); camera.lookAt(controls.target); };
window.__heading = () => { const q = cat.bones.root.getWorldQuaternion(new THREE.Quaternion()); const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z) * 180 / Math.PI; };
window.__label = (v) => { label.visible = v; };
window.__renderer = renderer; window.__camera = camera; window.__scene = scene; window.__cat = cat; window.__rig = rig; window.__THREE = THREE;
window.__ready = true;
