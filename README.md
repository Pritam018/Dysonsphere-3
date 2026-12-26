# Dyson Forge: a 30-second Three.js short

2560×1440, 30 fps, 900 frames, 10 shots of 3 s. Six armillary rings, a service ring and solar array,
14 gear hubs (8 moving parts each), trams, dishes, tracking panels, 90+ ships and an animated star.

## Render on GitHub
1. Create a repository and push **the contents of this folder** to its default branch, including `.github/`.
2. Open **Actions → Render Dyson film → Run workflow**. Tick **preview_only** the first time.
3. Download `preview-stills` and check the look.
4. Run again with the box unticked. Download `dyson-forge-1440p30` when `Assemble final film` finishes.

Jobs: 1 preview → 20 render jobs (45 frames each) → 1 assemble. If one render job fails,
use **Re-run failed jobs**; the others are kept.

Rendering is CPU-only (SwiftShader), so frames are slow. Each frame's time is printed in the job log.
Public repositories use standard runners for free; private ones spend your Actions minutes.

## Shots
| # | Time | Shot |
|---|------|------|
| 1 | 0–3 s | Wide establishing push-in |
| 2 | 3–6 s | Gear hub against the star |
| 3 | 6–9 s | Solar surface and prominences |
| 4 | 9–12 s | Glide along the great ring |
| 5 | 12–15 s | Low flight over the solar array |
| 6 | 15–18 s | Macro on meshing gear teeth |
| 7 | 18–21 s | Fleet passing through |
| 8 | 21–24 s | Polar view of the concentric mechanism |
| 9 | 24–27 s | Low angle through the ring cage |
| 10 | 27–30 s | Final pull-back and fade |

## Tweaking
`src/shots.js` cameras · `src/world.js` structure · `src/shaders.js` star, sky and colour grade ·
`src/film.js` lights and bloom. Live preview (needs a GPU): `npm install && npm run preview`.
