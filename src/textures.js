import { rng } from './rng.js';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

/** Weathered hull plating: albedo, height (bump) and roughness canvases. */
export function hullCanvases(seed = 7, size = 1024) {
  const r = rng(seed);
  const [a, A] = canvas(size), [h, H] = canvas(size), [q, Q] = canvas(size);
  A.fillStyle = '#8a857c'; A.fillRect(0, 0, size, size);
  H.fillStyle = '#808080'; H.fillRect(0, 0, size, size);
  Q.fillStyle = '#707070'; Q.fillRect(0, 0, size, size);
  const grey = v => `rgb(${v | 0},${v | 0},${v | 0})`;

  function panel(x, y, w, hh, depth) {
    if (depth < 5 && (w > 190 || hh > 190 || (depth < 4 && r() < 0.6))) {
      const k = 0.3 + r() * 0.4;
      if (w > hh) { panel(x, y, w * k, hh, depth + 1); panel(x + w * k, y, w * (1 - k), hh, depth + 1); }
      else { panel(x, y, w, hh * k, depth + 1); panel(x, y + hh * k, w, hh * (1 - k), depth + 1); }
      return;
    }
    const v = 105 + r() * 70;
    A.fillStyle = `rgb(${v + 6 | 0},${v | 0},${v - 8 | 0})`; A.fillRect(x, y, w, hh);
    Q.fillStyle = grey(70 + r() * 90); Q.fillRect(x, y, w, hh);
    H.fillStyle = grey(115 + r() * 40); H.fillRect(x + 2, y + 2, w - 4, hh - 4);
    for (const [ctx, col] of [[A, '#24211e'], [H, '#202020'], [Q, '#d0d0d0']]) {
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, hh);
    }
    A.fillStyle = 'rgba(255,235,200,0.22)'; A.fillRect(x + 2, y + 2, w - 4, 1.5);
    if (r() < 0.55) for (let i = x + 8; i < x + w - 6; i += 16) for (const j of [y + 7, y + hh - 7]) {
      A.fillStyle = '#3a3632'; A.beginPath(); A.arc(i, j, 2.4, 0, 7); A.fill();
      H.fillStyle = '#d8d8d8'; H.beginPath(); H.arc(i, j, 2.4, 0, 7); H.fill();
    }
    if (r() < 0.14 && w > 40 && hh > 40) for (let j = y + 12; j < y + hh - 12; j += 7) {
      A.fillStyle = '#151412'; A.fillRect(x + 10, j, w - 20, 3);
      H.fillStyle = '#303030'; H.fillRect(x + 10, j, w - 20, 3);
    }
    if (r() < 0.05) for (let i = 0; i < Math.min(w, 90) - 14; i += 14) {
      A.fillStyle = '#b07a22'; A.fillRect(x + 6 + i, y + 6, 7, 6);
    }
  }
  panel(0, 0, size, size, 0);
  for (let i = 0; i < 700; i++) { // grime streaks
    const x = r() * size, y = r() * size, len = 15 + r() * 110;
    const g = A.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(25,18,12,${0.1 + r() * 0.3})`); g.addColorStop(1, 'rgba(25,18,12,0)');
    A.fillStyle = g; A.fillRect(x, y, 1 + r() * 5, len);
  }
  for (let i = 0; i < 5000; i++) { // scratches and pitting
    A.fillStyle = r() < 0.5 ? 'rgba(255,240,215,0.25)' : 'rgba(0,0,0,0.3)';
    A.fillRect(r() * size, r() * size, 1 + r() * (r() < 0.05 ? 24 : 2), 1);
  }
  return { albedo: a, height: h, rough: q };
}

/** Photovoltaic panel; `gold` panels also carry a warm emissive circuit grid. */
export function solarCanvases(gold, size = 512) {
  const r = rng(gold ? 31 : 17);
  const [a, A] = canvas(size), [e, E] = canvas(size);
  A.fillStyle = gold ? '#3a2a16' : '#0a1224'; A.fillRect(0, 0, size, size);
  E.fillStyle = '#000'; E.fillRect(0, 0, size, size);
  const n = 8, s = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = r() * 22;
    A.fillStyle = gold ? `rgb(${60 + v * 2},${42 + v},18)` : `rgb(${10 + v / 3},${20 + v / 2},${44 + v})`;
    A.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    A.strokeStyle = 'rgba(160,180,215,0.35)'; A.lineWidth = 1;
    for (let k = 1; k < 4; k++) { A.beginPath(); A.moveTo(i * s + 3, j * s + k * s / 4); A.lineTo(i * s + s - 3, j * s + k * s / 4); A.stroke(); }
    if (gold) {
      E.strokeStyle = `rgba(255,170,60,${0.25 + r() * 0.7})`; E.lineWidth = 3;
      E.strokeRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
  }
  A.strokeStyle = '#9a9388'; A.lineWidth = 12; A.strokeRect(0, 0, size, size);
  A.lineWidth = 5; A.beginPath(); A.moveTo(size / 2, 0); A.lineTo(size / 2, size); A.stroke();
  return { albedo: a, emissive: e };
}
