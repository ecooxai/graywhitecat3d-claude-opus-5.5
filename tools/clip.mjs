// node tools/clip.mjs <outDir> <W> <H> [seconds=30] [fps=30] [shells=16]
// Renders the "final work" choreography frame by frame (deterministic time stepping) as JPEGs.
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path';
const [outDir, W, H, SEC = '30', FPS = '30', SHELLS = '16'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: 'new',
  args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan', `--window-size=${W},${H}`] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1 });
await page.goto(`http://localhost:8971/index.html?capture&clean&dpr=1&shells=${SHELLS}`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 90000 });
const N = Math.round(+SEC * +FPS), dt = 1 / +FPS;
const portrait = +H > +W;
const t0 = Date.now();
await page.evaluate(() => { window.__pose('sit', 0); });
for (let i = 0; i < N; i++) {
  const f = path.join(outDir, `f${String(i).padStart(5, '0')}.jpg`);
  if (fs.existsSync(f)) { await page.evaluate((dt) => window.__step(dt), dt); continue; }
  const t = i * dt;
  await page.evaluate((t, dt, portrait) => {
    // choreography (30 s loop): sit -> walk loop -> sit with slow 360 orbit
    const ph = t % 30;
    const mode = ph < 3 ? 'sit' : ph < 16 ? 'walk' : 'sit';
    if (window.__lastMode !== mode) { window.__mode(mode); window.__lastMode = mode; }
    window.__step(dt);
    const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const head = window.__heading();
    let az, dist, h, ty;
    if (ph < 16) { // follow, sweeping from front3q around the walking cat
      az = head + 30 + 150 * sm(2, 15, ph); dist = (portrait ? 1.95 : 1.6) + 0.45 * sm(2, 5, ph) - 0.45 * sm(13, 16, ph); h = 0.42 + 0.12 * sm(3, 6, ph) - 0.12 * sm(13, 16, ph); ty = 0.22;
      window.__azLast = az;
    } else { // sit: from wherever we are, glide to front then slow full orbit
      const k = sm(16, 19, ph); const a0 = window.__azLast ?? head;
      let front = head; while (front < a0) front += 360;
      az = a0 * (1 - k) + front * k + 360 * sm(19.5, 30, ph);
      dist = (portrait ? 1.95 : 1.6) - 0.25 * k; h = 0.42; ty = 0.22;
    }
    window.__orbit(az, dist, h, ty);
    window.__render();
  }, t, dt, portrait);
  await page.screenshot({ path: f, type: 'jpeg', quality: 92 });
  if (i % 60 === 0) console.log(`${i}/${N} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close();
console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's');
