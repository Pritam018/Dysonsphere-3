// Deterministic offline renderer.
//   node render.mjs --stills stills                    one PNG from the middle of each shot
//   node render.mjs --job 3 --jobs 20 --out seg.mp4    one video segment
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const width = +arg('width', 2560), height = +arg('height', 1440);

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const file = path.join(root, url);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.setHeader('content-type', file.endsWith('.html') ? 'text/html' : 'text/javascript');
  fs.createReadStream(file).pipe(res);
}).listen(0, '127.0.0.1');
await once(server, 'listening');

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--disable-gpu-watchdog'],
});
const page = await browser.newPage({ viewport: { width, height } });

// Any page, shader or load error must fail the job instead of producing black frames.
const failure = new Promise((_, reject) => {
  page.on('pageerror', reject);
  page.on('crash', () => reject(new Error('page crashed')));
  page.on('response', r => r.status() >= 400 && reject(new Error(`HTTP ${r.status()} ${r.url()}`)));
  page.on('console', m => {
    console.log('[page]', m.text());
    if (m.type() === 'error') reject(new Error(m.text()));
  });
});
failure.catch(() => {});
const guard = promise => Promise.race([promise, failure]);

await guard(page.goto(`http://127.0.0.1:${server.address().port}/index.html?w=${width}&h=${height}`, { timeout: 0 }));
await guard(page.waitForFunction(() => window.ready === true, null, { timeout: 20 * 60_000 }));

async function grab(frame) {
  const started = Date.now();
  const data = await guard(page.evaluate(f => {
    window.renderFrame(f);
    if (window.contextLost()) throw new Error('WebGL context lost');
    return document.querySelector('canvas').toDataURL('image/png');
  }, frame));
  console.log(`frame ${frame} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
}

const stills = arg('stills');
if (stills) {
  fs.mkdirSync(stills, { recursive: true });
  for (let i = 0; i < 10; i++) {
    fs.writeFileSync(path.join(stills, `shot-${String(i + 1).padStart(2, '0')}.png`), await grab(i * 90 + 45));
  }
} else {
  const job = +arg('job', 0), jobs = +arg('jobs', 1), out = arg('out', 'segment.mp4'), total = 900;
  const start = Math.floor(job * total / jobs), end = Math.floor((job + 1) * total / jobs);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'warning',
    '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-g', '45',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = once(ffmpeg, 'close');
  for (let f = start; f < end; f++) {
    if (!ffmpeg.stdin.write(await grab(f))) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await closed;
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
}
await browser.close();
server.close();
