import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildWorld, makeShip } from './world.js';
import { skyVert, skyFrag, gradeShader } from './shaders.js';
import { shot, fadeAt, FPS, SHOT_SECONDS, SHOTS, TOTAL_FRAMES } from './shots.js';
import { rng } from './rng.js';

const q = new URLSearchParams(location.search);
const W = +q.get('w') || 2560, H = +q.get('h') || 1440;

const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.5, 3000);

// Bake the nebula once into a cube map (much cheaper than shading it every frame).
const skyRT = new THREE.WebGLCubeRenderTarget(2048, { type: THREE.HalfFloatType });
const skyScene = new THREE.Scene();
skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 48),
  new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide })));
new THREE.CubeCamera(1, 100, skyRT).update(renderer, skyScene);
scene.background = skyRT.texture;

// Image-based light for metal reflections: warm star glow plus cool nebula panels.
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0x141a2a);
const card = (color, k, size, x, y, z) => {
  const m = new THREE.MeshBasicMaterial(); m.color.set(color).multiplyScalar(k);
  const s = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), m); s.position.set(x, y, z); envScene.add(s);
};
card(0xffa040, 5, 3, 0, -6, -10); card(0x7fa8ff, 1.6, 5, -14, 10, 6); card(0xffe0c0, 3, 1.5, 9, 7, 8); card(0x46365e, 1, 8, 16, -4, -12);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.03).texture;
scene.environmentIntensity = 0.9;

// Crisp point stars in two size classes.
const sr = rng(5);
for (const [count, size, gain] of [[7000, 1.6, 0.55], [350, 3.2, 1.8]]) {
  const pos = [], col = [];
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3().setFromSphericalCoords(900, Math.acos(2 * sr() - 1), sr() * Math.PI * 2);
    const k = gain * (0.25 + sr() * sr()), warm = sr();
    pos.push(v.x, v.y, v.z);
    col.push(k * (0.8 + warm * 0.3), k * 0.88, k * (1.15 - warm * 0.35));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: size * H / 1440, sizeAttenuation: false, vertexColors: true })));
}

const world = buildWorld(scene);

// The star is the key light and casts the ring shadows.
const sunLight = new THREE.PointLight(0xffb463, 6.0, 0, 0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 10.5;
sunLight.shadow.camera.far = 90;
sunLight.shadow.bias = -0.0015;
sunLight.shadow.normalBias = 0.06;
scene.add(sunLight);
const fill = new THREE.DirectionalLight(0xc3d4ff, 1.8), rim = new THREE.DirectionalLight(0x5f86ff, 1.5);
scene.add(fill, rim, new THREE.HemisphereLight(0x3a4a70, 0x2a1608, 0.6));

// Five larger escorts that sweep past the camera in the fleet shot.
const convoy = [0, 1, 2, 3, 4].map(() => { const s = makeShip(world.M); s.scale.setScalar(1.0); scene.add(s); return s; });

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.55, 0.95));
composer.addPass(new OutputPass());
const grade = new ShaderPass(gradeShader);
composer.addPass(grade);

const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();

window.renderFrame = frame => {
  const t = frame / FPS;
  const i = Math.min(SHOTS - 1, Math.floor(frame / (FPS * SHOT_SECONDS)));
  const u = (frame - i * FPS * SHOT_SECONDS) / (FPS * SHOT_SECONDS - 1);
  world.update(t);
  scene.updateMatrixWorld(true);

  const c = shot(i, u, world);
  camera.position.copy(c.pos);
  camera.fov = c.fov;
  camera.up.set(0, 1, 0);
  camera.lookAt(c.tar);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  camera.matrixWorld.extractBasis(right, up, fwd);
  fwd.negate();

  world.sun.corona.quaternion.copy(camera.quaternion);
  // Soft fill travels with the camera (above and to the left) so detail never goes black.
  fill.position.copy(camera.position).addScaledVector(right, -40).addScaledVector(up, 35);
  rim.position.copy(camera.position).multiplyScalar(-1).addScaledVector(right, 45).addScaledVector(up, 20);

  convoy.forEach((ship, k) => {
    ship.visible = i === 6;
    if (!ship.visible) return;
    const travel = (u - 0.5) * 9;
    ship.position.copy(camera.position)
      .addScaledVector(fwd, 13 + k * 3.5)
      .addScaledVector(right, -9 + k * 3.6 + travel)
      .addScaledVector(up, -3.5 + ((k * 2) % 5) * 1.25);
    ship.lookAt(ship.position.clone().add(right).addScaledVector(fwd, 0.35));
  });

  grade.uniforms.fade.value = fadeAt(frame);
  grade.uniforms.frame.value = frame;
  composer.render();
};
window.TOTAL_FRAMES = TOTAL_FRAMES;
window.contextLost = () => renderer.getContext().isContextLost();
window.ready = true;

// Opening index.html?play in a desktop browser gives a live preview.
if (q.has('play')) {
  renderer.domElement.style.cssText = 'width:100%;height:auto';
  const t0 = performance.now();
  renderer.setAnimationLoop(now => window.renderFrame(Math.max(0, Math.floor((now - t0) * FPS / 1000)) % TOTAL_FRAMES));
} else if (q.has('frame')) window.renderFrame(+q.get('frame'));
