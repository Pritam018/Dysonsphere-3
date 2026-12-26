import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './rng.js';
import { hullCanvases, solarCanvases } from './textures.js';
import { sunVert, sunFrag, uvVert, coronaFrag, promFrag } from './shaders.js';

const TAU = Math.PI * 2;
export const SUN_RADIUS = 10;

function tex(canvas, repeat, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function materials() {
  const c = hullCanvases();
  const map = tex(c.albedo, 0.22, true), bump = tex(c.height, 0.22), rough = tex(c.rough, 0.22);
  const std = (color, metalness, extra = {}) => new THREE.MeshStandardMaterial({
    color, metalness, roughness: 1, map, bumpMap: bump, bumpScale: 2.2, roughnessMap: rough, ...extra });
  const glow = (r, g, b) => { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(r, g, b); return m; };
  const panel = gold => {
    const s = solarCanvases(gold);
    return new THREE.MeshStandardMaterial({
      map: tex(s.albedo, 1, true), metalness: 0.65, roughness: 0.28,
      emissive: gold ? 0xffffff : 0x000000, emissiveMap: tex(s.emissive, 1, true), emissiveIntensity: 1.4 });
  };
  return {
    hull: std(0xe2dcd2, 0.6), dark: std(0x85838a, 0.55), brass: std(0xffd7a0, 0.75),
    steel: std(0xd0d8e4, 0.7), warm: glow(3.2, 1.7, 0.55), cyan: glow(0.5, 1.9, 3.2),
    white: glow(1.6, 1.5, 1.4), red: glow(3, 0.15, 0.08), green: glow(0.15, 2.6, 0.7),
    panel: panel(false), gold: panel(true),
  };
}

function shadowed(mesh, cast = true) { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; }
const add = (parent, geo, mat, x = 0, y = 0, z = 0, cast = true) => {
  const m = shadowed(new THREE.Mesh(geo, mat), cast); m.position.set(x, y, z); parent.add(m); return m;
};

/** InstancedMesh filled by fn(dummy, i). */
function instances(parent, geo, mat, n, fn, cast = true) {
  const mesh = shadowed(new THREE.InstancedMesh(geo, mat, n), cast);
  const d = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    d.position.set(0, 0, 0); d.rotation.set(0, 0, 0, 'XYZ'); d.scale.set(1, 1, 1);
    fn(d, i); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
  }
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
/** Place an instance on a ring: local X = radial, Z = tangent. */
const onRing = (d, r, a, y) => { d.position.set(r * Math.cos(a), y, r * Math.sin(a)); d.rotation.set(0, -a, 0, 'YXZ'); };

/** Flat bevelled annulus lying in the XZ plane. */
function annulus(rIn, rOut, h, y = 0) {
  const s = new THREE.Shape(); s.absarc(0, 0, rOut, 0, TAU, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, rIn, 0, TAU, true); s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, curveSegments: 96, bevelEnabled: true,
    bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y - h / 2, 0);
  return g;
}

/** Truss ring with modules, braces, pipes, windows, greebles and antennas. */
function ringBody(parent, R, w, M, seed, mast = 1.8) {
  const r = rng(seed), box = new THREE.BoxGeometry(1, 1, 1);
  for (const y of [-0.5, 0.5]) add(parent, annulus(R - w / 2, R + w / 2, 0.14, y), M.hull);
  add(parent, annulus(R - w * 0.27, R + w * 0.27, 0.56), M.dark);
  const n = Math.floor(TAU * R / 2.3);
  instances(parent, box, M.hull, n, (d, i) => { onRing(d, R, i / n * TAU, 0); d.scale.set(w * 1.12, 1.24, i % 4 ? 0.34 : 0.9); });
  instances(parent, box, M.dark, n * 2, (d, i) => { // recessed hatches on the big modules
    onRing(d, R + (i % 2 ? 1 : -1) * w * 0.565, Math.floor(i / 2) / n * TAU, 0);
    d.scale.set(0.07, 0.7, Math.floor(i / 2) % 4 ? 0.18 : 0.6);
  }, false);
  instances(parent, box, M.steel, n * 2, (d, i) => { // diagonal braces
    onRing(d, R + (i % 2 ? 1 : -1) * w * 0.45, (Math.floor(i / 2) + 0.5) / n * TAU, 0);
    d.rotation.x = (Math.floor(i / 2) % 2 ? 1 : -1) * 1.05; d.scale.set(0.07, 1.75, 0.09);
  });
  for (const [dr, y, t, m] of [[w * 0.53, 0.2, 0.06, M.steel], [w * 0.55, -0.24, 0.035, M.brass], [-w * 0.53, 0.05, 0.07, M.dark]]) {
    const g = new THREE.TorusGeometry(R + dr, t, 6, 220); g.rotateX(Math.PI / 2);
    add(parent, g, m, 0, y, 0, false);
  }
  const wins = Math.floor(TAU * R * 7);
  for (const [mat, share, s0] of [[M.warm, 0.8, 1], [M.cyan, 0.2, 2]]) {
    const q = rng(seed + s0 * 101);
    instances(parent, box, mat, Math.floor(wins * share * 0.55), d => {
      const side = q() < 0.6 ? 1 : -1;
      onRing(d, R + side * (w * 0.27 + 0.045), q() * TAU, [-0.18, 0, 0.18][Math.floor(q() * 3)]);
      d.scale.set(0.025, 0.055, 0.06 + q() * 0.13);
    }, false);
  }
  instances(parent, box, M.hull, Math.floor(TAU * R * 5), (d, i) => {
    const top = i % 2 ? 1 : -1, h = 0.05 + r() * r() * 0.3;
    onRing(d, R + (r() - 0.5) * w * 0.85, r() * TAU, top * (0.59 + h / 2));
    d.scale.set(0.08 + r() * 0.4, h, 0.08 + r() * 0.55);
  });
  const rod = new THREE.CylinderGeometry(0.012, 0.035, 1, 5);
  instances(parent, rod, M.steel, Math.floor(R), d => {
    const a = r() * TAU, len = 0.3 + r() * r() * mast;
    d.position.set((R + w / 2 + len / 2) * Math.cos(a), (r() - 0.5), (R + w / 2 + len / 2) * Math.sin(a));
    d.rotation.set(0, -a, -Math.PI / 2, 'XYZ'); d.scale.set(1, len, 1);
  });
}

function gearGeometry(N, m, depth, spokes) {
  const r = N * m / 2, ro = r + m, ri = r - 1.15 * m, p = TAU / N;
  const s = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    [[ri, -0.34], [ro, -0.17], [ro, 0.17], [ri, 0.34]].forEach(([rad, k], j) => {
      const a = (i + k) * p, x = rad * Math.cos(a), y = rad * Math.sin(a);
      if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
  }
  for (let k = 0; k < spokes; k++) {
    const a0 = k / spokes * TAU + 0.14, a1 = (k + 1) / spokes * TAU - 0.14, h = new THREE.Path();
    h.absarc(0, 0, ri * 0.8, a0, a1, false); h.absarc(0, 0, ri * 0.36, a1, a0, true); h.closePath();
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, curveSegments: 10, bevelEnabled: true,
    bevelThickness: 0.045, bevelSize: 0.03, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

let gearCache;
function gearSet() {
  return gearCache ||= {
    main: gearGeometry(36, 0.17, 0.42, 6), planet: gearGeometry(12, 0.17, 0.46, 0),
    cyl: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 48); g.rotateX(Math.PI / 2); return g; })(),
    box: new THREE.BoxGeometry(1, 1, 1), torus: new THREE.TorusGeometry(1, 0.075, 10, 64),
    bolt: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 6); g.rotateX(Math.PI / 2); return g; })(),
  };
}

/** Gear hub: 1 drive gear, 3 meshed planets, 1 counter-rotor, 3 pistons = 8 moving parts. */
function gearNode(parent, M, speed) {
  const G = gearSet(), node = new THREE.Group(); parent.add(node);
  const part = (p, geo, mat, x, y, z, sx, sy, sz) => { const m = add(p, geo, mat, x, y, z); m.scale.set(sx, sy, sz); return m; };
  part(node, G.cyl, M.dark, 0, 0, -0.65, 2.5, 2.5, 0.7);
  part(node, G.torus, M.hull, 0, 0, -0.35, 2.5, 2.5, 3);
  part(node, G.box, M.hull, 0, 0, -0.9, 1.5, 3.6, 0.7);

  const main = new THREE.Group(); main.position.z = 0.15; node.add(main);
  add(main, G.main, M.brass);
  part(main, G.torus, M.steel, 0, 0, 0.24, 2.55, 2.55, 1.6);
  instances(main, G.bolt, M.steel, 36, (d, i) => { const a = i / 36 * TAU; d.position.set(2.72 * Math.cos(a), 2.72 * Math.sin(a), 0.27); d.scale.set(0.055, 0.055, 0.12); });

  const rotor = new THREE.Group(); rotor.position.z = 0.55; node.add(rotor);
  part(rotor, G.torus, M.steel, 0, 0, 0, 1.45, 1.45, 2);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU, spoke = part(rotor, G.box, M.hull, 0.95 * Math.cos(a), 0.95 * Math.sin(a), 0, 1.05, 0.17, 0.16);
    spoke.rotation.z = a;
    part(rotor, G.cyl, M.cyan, 1.45 * Math.cos(a), 1.45 * Math.sin(a), 0.14, 0.07, 0.07, 0.04);
  }
  part(node, G.cyl, M.hull, 0, 0, 0.5, 0.62, 0.62, 1.1);
  part(node, G.cyl, M.cyan, 0, 0, 1.08, 0.23, 0.23, 0.06);
  part(node, G.torus, M.brass, 0, 0, 1.06, 0.42, 0.42, 1.5);
  instances(node, G.bolt, M.steel, 12, (d, i) => { const a = i / 12 * TAU; d.position.set(0.53 * Math.cos(a), 0.53 * Math.sin(a), 1.07); d.scale.set(0.045, 0.045, 0.1); });

  const planets = [];
  for (let k = 0; k < 3; k++) {
    const th = Math.PI / 2 + k * TAU / 3, x = 4.08 * Math.cos(th), y = 4.08 * Math.sin(th);
    const arm = part(node, G.box, M.dark, x / 2, y / 2, -0.45, 4.3, 0.42, 0.3); arm.rotation.z = th;
    const p = new THREE.Group(); p.position.set(x, y, 0.15); node.add(p);
    add(p, G.planet, M.steel);
    part(p, G.cyl, M.dark, 0, 0, 0.3, 0.48, 0.48, 0.14);
    part(p, G.box, M.brass, 0, 0, 0.4, 0.66, 0.11, 0.07);
    part(p, G.cyl, M.warm, 0, 0, 0.44, 0.09, 0.09, 0.05);
    // Phase so teeth sit in the drive gear's gaps.
    const u = ((th * 36 / TAU) % 1 + 1) % 1;
    planets.push({ p, phase: th + Math.PI - (TAU / 12) * (0.5 - u) });
  }
  const pistons = [];
  for (let k = 0; k < 3; k++) {
    const th = -Math.PI / 2 + k * TAU / 3, c = Math.cos(th), s = Math.sin(th);
    const sleeve = part(node, G.box, M.hull, 3.55 * c, 3.55 * s, -0.25, 0.8, 0.46, 0.46); sleeve.rotation.z = th;
    const rod = new THREE.Group(); rod.rotation.z = th; node.add(rod);
    part(rod, G.box, M.steel, 4.1, 0, -0.25, 1.1, 0.18, 0.18);
    part(rod, G.box, M.brass, 4.75, 0, -0.25, 0.3, 0.55, 0.4);
    pistons.push({ rod, c, s, k });
  }
  [main, rotor, ...planets.map(o => o.p), ...pistons.map(o => o.rod)].forEach(o => { o.userData.moving = true; });
  node.userData.update = t => {
    const a = speed * t;
    main.rotation.z = a;
    rotor.rotation.z = -a * 1.8;
    for (const { p, phase } of planets) p.rotation.z = phase - a * 3;
    for (const { rod, c, s, k } of pistons) {
      const e = 0.28 * Math.sin(t * 1.3 + k * 2.1);
      rod.position.set(e * c, e * s, 0);
    }
  };
  return node;
}

// radius, azimuth, tiltX, tiltZ, spin rad/s, precession rad/s, gear hubs
const RINGS = [
  [27.0, 0.0, 0.22, -0.10, 0.040, 0.000, 4],
  [24.2, 2.0, 1.75, 0.00, -0.050, 0.012, 2],
  [21.5, -0.5, 1.55, 0.00, 0.062, -0.014, 2],
  [18.9, 0.9, 0.65, 0.20, -0.074, 0.018, 2],
  [16.4, 2.6, 1.20, -0.15, 0.090, -0.022, 2],
  [14.0, 0.3, 1.35, -0.30, 0.110, -0.028, 2],
];

export function buildWorld(scene) {
  const M = materials(), updaters = [], nodes = [], rings = [], box = new THREE.BoxGeometry(1, 1, 1);

  const tilted = (az, tx, tz) => {
    const a = new THREE.Group(), b = new THREE.Group(), spin = new THREE.Group();
    a.rotation.y = az; b.rotation.set(tx, 0, tz); scene.add(a); a.add(b); b.add(spin);
    spin.userData.moving = true;
    return { a, b, spin };
  };

  RINGS.forEach(([R, az, tx, tz, spinRate, prec, hubs], i) => {
    const w = i === 0 ? 1.7 : 0.8 + R * 0.022;
    const g = tilted(az, tx, tz);
    ringBody(g.spin, R, w, M, 1000 + i, i === 0 ? 1.8 : 0.7);
    rings.push({ R, w, spin: g.spin });
    updaters.push(t => { g.a.rotation.y = az + prec * t; g.spin.rotation.y = spinRate * t; });

    for (let k = 0; k < hubs; k++) {
      const ang = k / hubs * TAU + i * 0.7, pivot = new THREE.Group(), s = i === 0 ? 0.82 : 0.34 + R * 0.01;
      pivot.rotation.y = -ang; g.spin.add(pivot);
      const n = gearNode(pivot, M, (k % 2 ? -1 : 1) * 0.24);
      const depth = i === 0 ? s : s * 0.55;
      n.position.set(R + w / 2 + 1.0 * depth, 0, 0); n.rotation.y = Math.PI / 2; n.scale.set(s, s, depth);
      nodes.push(n); updaters.push(n.userData.update);
    }

    // Rotating sensor dishes and maintenance trams: small life on every ring.
    const dishGeo = new THREE.LatheGeometry([0, 0.15, 0.3, 0.45, 0.58].map(x => new THREE.Vector2(x, x * x * 0.7)), 28);
    const dishMat = M.hull.clone(); dishMat.side = THREE.DoubleSide;
    for (let k = 0; k < 4; k++) {
      const ang = k / 4 * TAU + 0.62 + i, pivot = new THREE.Group(); pivot.rotation.y = -ang; g.spin.add(pivot);
      const dish = new THREE.Group(); dish.position.set(R, 0.62, 0); dish.userData.moving = true; pivot.add(dish);
      add(dish, box, M.dark, 0, 0.25, 0).scale.set(0.12, 0.5, 0.12);
      const bowl = add(dish, dishGeo, dishMat, 0, 0.55, 0); bowl.rotation.z = -0.8;
      add(dish, box, M.red, 0.33, 0.9, 0).scale.set(0.06, 0.06, 0.06);
      updaters.push(t => { dish.rotation.y = t * (0.5 + 0.1 * k) + k * 2; });
    }
    for (let k = 0; k < 4; k++) {
      const pivot = new THREE.Group(), car = new THREE.Group(); pivot.userData.moving = true;
      g.spin.add(pivot); pivot.add(car); car.position.set(R + w * 0.28, 0.79, 0);
      add(car, box, M.steel).scale.set(0.38, 0.3, 1.3);
      add(car, box, M.warm, 0.2, 0.02, 0, false).scale.set(0.02, 0.08, 1.0);
      add(car, box, M.white, 0, 0.02, 0.67, false).scale.set(0.2, 0.08, 0.03);
      add(car, box, M.dark, 0, -0.17, 0).scale.set(0.46, 0.08, 1.0);
      updaters.push(t => { pivot.rotation.y = -(k * 1.62 + i + (k % 2 ? -1 : 1) * 0.07 * t); });
    }
    const lampMat = M.green.clone();
    const lamps = instances(g.spin, box, lampMat, 24, (d, k) => { onRing(d, R + w / 2 + 0.1, k / 24 * TAU, 0.5); d.scale.set(0.09, 0.09, 0.09); }, false);
    updaters.push(t => { lamps.material.color.setRGB(0.15, 2.6, 0.7).multiplyScalar(0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 3 + i)), 4)); });
  });

  // ---- Outer structure: service ring, spokes and tracking photovoltaic array ----
  const outer = tilted(0, 0.22, -0.10);
  ringBody(outer.spin, 37.2, 2.0, M, 77);
  for (const r of [44.2, 49.2, 54.2]) add(outer.spin, annulus(r - 0.28, r + 0.28, 0.36), M.hull);
  const SEG = 64;
  instances(outer.spin, box, M.hull, SEG, (d, i) => { onRing(d, 49.2, i / SEG * TAU, -0.2); d.scale.set(10.2, 0.2, 0.24); });
  instances(outer.spin, box, M.white, SEG, (d, i) => { onRing(d, i % 2 ? 54.6 : 43.8, i / SEG * TAU, 0.1); d.scale.set(0.14, 0.14, 0.14); }, false);
  instances(outer.spin, box, M.hull, 16, (d, i) => { onRing(d, 41.2, i / 16 * TAU, 0); d.scale.set(6.4, 0.45, 0.5); });
  instances(outer.spin, box, M.dark, 16 * 9, (d, i) => { onRing(d, 38.9 + (i % 9) * 0.6, Math.floor(i / 9) / 16 * TAU, 0); d.scale.set(0.22, 0.75, 0.8); });
  const panelSets = [[], []];
  for (let i = 0; i < SEG; i++) for (let row = 0; row < 2; row++) {
    const gold = (i * 7 + row * 3) % 11 < 3 ? 1 : 0;
    panelSets[gold].push({ r: 46.7 + row * 5, a: (i + 0.5) / SEG * TAU, phase: i * 0.4 + row });
  }
  const dummy = new THREE.Object3D();
  panelSets.forEach((set, gold) => {
    const mesh = instances(outer.spin, box, gold ? M.gold : M.panel, set.length, () => {});
    updaters.push(t => {
      set.forEach((p, i) => {
        onRing(dummy, p.r, p.a, 0);
        dummy.rotation.x = 0.07 * Math.sin(t * 0.5 + p.phase);
        dummy.scale.set(4.3, 0.09, TAU * p.r / SEG - 0.3);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
  updaters.push(t => { outer.spin.rotation.y = 0.022 * t; });

  const sun = buildSun(scene, updaters);
  const ships = buildShips(scene, M, updaters);
  return { nodes, rings, outer, ships, sun, M, update: t => updaters.forEach(f => f(t)) };
}

function buildSun(scene, updaters) {
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const time = { value: 0 };
  const surface = new THREE.Mesh(new THREE.SphereGeometry(SUN_RADIUS, 192, 128),
    new THREE.ShaderMaterial({ uniforms: { time }, vertexShader: sunVert, fragmentShader: sunFrag }));
  scene.add(surface);
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(52, 52),
    new THREE.ShaderMaterial({ uniforms: { time, size: { value: 52 } }, vertexShader: uvVert, fragmentShader: coronaFrag, ...additive }));
  scene.add(corona);
  const proms = new THREE.Group(); proms.userData.moving = true; scene.add(proms);
  const r = rng(99);
  const onSphere = () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
  for (let i = 0; i < 16; i++) {
    const a = onSphere(), b = a.clone().addScaledVector(onSphere(), 0.45).normalize();
    const lift = SUN_RADIUS * (1.2 + r() * 0.45);
    const mid = a.clone().add(b).normalize().multiplyScalar(lift);
    for (let k = 0; k < 3; k++) {
      const curve = new THREE.QuadraticBezierCurve3(a.clone().multiplyScalar(9.9),
        mid.clone().addScaledVector(onSphere(), 0.7), b.clone().multiplyScalar(9.9));
      const mat = new THREE.ShaderMaterial({ uniforms: { time, phase: { value: i * 3.7 + k } }, vertexShader: uvVert, fragmentShader: promFrag, ...additive });
      proms.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05 + r() * 0.13, 8), mat));
    }
  }
  updaters.push(t => { time.value = t; surface.rotation.y = t * 0.012; proms.rotation.y = t * 0.012; });
  return { surface, corona, proms };
}

function shipGeometry() {
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  const cone = new THREE.ConeGeometry(0.2, 0.7, 8); cone.rotateX(Math.PI / 2);
  const engine = x => { const g = new THREE.CylinderGeometry(0.11, 0.14, 0.55, 10); g.rotateX(Math.PI / 2); return at(g, x, -0.02, -0.65); };
  return mergeGeometries([
    new THREE.BoxGeometry(0.4, 0.24, 1.3), at(cone, 0, 0, 1.0),
    at(new THREE.BoxGeometry(1.7, 0.05, 0.45), 0, -0.03, -0.3), at(new THREE.BoxGeometry(0.04, 0.45, 0.35), 0, 0.3, -0.5),
    at(new THREE.BoxGeometry(0.22, 0.14, 0.4), 0, 0.17, 0.25), at(new THREE.BoxGeometry(0.1, 0.1, 0.6), 0.85, -0.03, -0.2),
    at(new THREE.BoxGeometry(0.1, 0.1, 0.6), -0.85, -0.03, -0.2), engine(0.3), engine(-0.3),
  ]);
}

export function makeShip(M) {
  const ship = new THREE.Group();
  ship.userData.moving = true;
  makeShip.geo ||= shipGeometry();
  makeShip.trail ||= (() => { const g = new THREE.ConeGeometry(0.085, 2.6, 8, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -2.2); return g; })();
  makeShip.glow ||= new THREE.SphereGeometry(0.095, 8, 6);
  makeShip.trailMat ||= new THREE.MeshBasicMaterial({ color: 0x3d8dff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  add(ship, makeShip.geo, M.hull, 0, 0, 0, false);
  for (const x of [-0.3, 0.3]) {
    add(ship, makeShip.glow, M.cyan, x, -0.02, -0.93, false);
    ship.add(new THREE.Mesh(makeShip.trail, makeShip.trailMat)).children.at(-1).position.x = x;
  }
  add(ship, makeShip.glow, M.warm, 0, 0.19, 0.46, false).scale.setScalar(0.45);
  return ship;
}

function buildShips(scene, M, updaters) {
  const r = rng(2024), ships = [];
  for (let i = 0; i < 90; i++) {
    const ship = makeShip(M); scene.add(ship); ships.push(ship);
    // Two traffic lanes that never cross ring metal: just outside the hero ring, and beyond the array.
    const radius = i % 3 === 0 ? 30.5 + r() * 3.5 : 58 + r() * 24;
    const u = new THREE.Vector3(1, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7).normalize();
    const v = new THREE.Vector3((r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 1);
    v.addScaledVector(u, -v.dot(u)).normalize();
    const speed = (r() < 0.5 ? -1 : 1) * (1.0 + r() * 1.6) / radius, phase = r() * TAU;
    const next = new THREE.Vector3();
    ship.scale.setScalar(0.4 + r() * 0.55);
    updaters.push(t => {
      const a = phase + speed * t, b = a + Math.sign(speed) * 0.02;
      ship.position.set(0, 0, 0).addScaledVector(u, radius * Math.cos(a)).addScaledVector(v, radius * Math.sin(a));
      next.set(0, 0, 0).addScaledVector(u, radius * Math.cos(b)).addScaledVector(v, radius * Math.sin(b));
      ship.lookAt(next);
    });
  }
  return ships;
}
