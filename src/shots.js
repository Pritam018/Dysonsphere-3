import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FPS = 30, SHOT_SECONDS = 3, SHOTS = 10, TOTAL_FRAMES = FPS * SHOT_SECONDS * SHOTS;

/** Camera for shot i at progress u (0..1). Returns position, target and vertical fov. */
export function shot(i, u, w) {
  const s = u * 0.75 + u * u * (3 - 2 * u) * 0.25; // slow, with a soft ease
  const L = (a, b) => V(0, 0, 0).lerpVectors(a, b, s);
  const mix = (a, b) => a + (b - a) * s;
  const at = (obj, x, y, z) => obj.localToWorld(V(x, y, z));
  const orbit = (obj, r, a, y) => at(obj, r * Math.cos(a), y, r * Math.sin(a));
  const [n0, n1, n2] = w.nodes;
  switch (i) {
    case 0: // Establishing: the whole megastructure, slow push in
      return { pos: L(V(84, 46, 94), V(66, 34, 76)), tar: V(0, -2, 0), fov: 36 };
    case 1: // Gear hub with the star behind it
      return { pos: at(n0, mix(8.5, 5.5), mix(6, 4), mix(14, 11.5)), tar: at(n0, -0.6, 0, 0), fov: 42 };
    case 2: // Solar surface and prominences through the inner rings
      return { pos: L(V(-8, 12, 31), V(1, 13, 29)), tar: L(V(3, 2, 0), V(7, 3, 0)), fov: 33 };
    case 3: { // Gliding along the great ring: hull plating, windows, trams, dishes
      const a = mix(0.28, 0.5), sp = w.rings[0].spin;
      return { pos: orbit(sp, 29.8, a, 3.1), tar: orbit(sp, 26.6, a + 0.27, 0.1), fov: 46 };
    }
    case 4: { // Low flight over the photovoltaic array
      const a = mix(0.55, 0.68), sp = w.outer.spin;
      return { pos: orbit(sp, 56, a, 6.5), tar: orbit(sp, 41, a + 0.5, -1), fov: 46 };
    }
    case 5: // Macro on meshing teeth, second hub
      return { pos: at(n2, mix(-8, -4.5), mix(4, 5.5), mix(8.5, 7.5)), tar: at(n2, mix(0, 0.4), mix(-0.4, 0.8), 0), fov: 38 };
    case 6: // Fleet passing through
      return { pos: L(V(-48, 12, 34), V(-45, 11, 39)), tar: L(V(-10, 2, -2), V(-5, 1, -4)), fov: 40 };
    case 7: // Polar view: concentric mechanisms
      return { pos: L(V(8, 112, 40), V(-16, 100, 34)), tar: V(0, 0, 0), fov: 40 };
    case 8: // From below, looking up through the armillary cage
      return { pos: L(V(36, -34, 46), V(46, -25, 35)), tar: L(V(0, 0, 0), V(0, 4, 0)), fov: 46 };
    default: // Final pull-back
      return { pos: L(V(-30, 14, 48), V(-76, 40, 112)), tar: V(0, -1, 0), fov: 38 };
  }
}

/** Fade from black, short dips between shots, long fade out. */
export function fadeAt(frame) {
  const t = frame / FPS, i = Math.floor(frame / (FPS * SHOT_SECONDS)), local = t - i * SHOT_SECONDS;
  const c = x => Math.min(1, Math.max(0, x));
  let f = c(t / 1.2) * c((SHOTS * SHOT_SECONDS - t) / 1.4);
  if (i > 0) f *= 0.15 + 0.85 * c(local / 0.2);
  if (i < SHOTS - 1) f *= 0.15 + 0.85 * c((SHOT_SECONDS - local) / 0.2);
  return f;
}
