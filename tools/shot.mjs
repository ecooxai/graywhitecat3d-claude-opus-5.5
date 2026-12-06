// node tools/shot.mjs <tag> [views=front,left,back,right] [mode=sit] [time=0] [w=900] [h=1000] [extra query]
// views may be name or "cam:x,y,z,tx,ty,tz"
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const [tag = 'test', views = 'front,left,back,right', mode = 'sit', time = '0', W = '900', H = '1000', extra = ''] = process.argv.slice(2);
const out = path.resolve(new URL('../shots', import.meta.url).pathname); fs.mkdirSync(out, { recursive: true });
const t0 = Date.now();
const browser = await puppeteer.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: 'new',
  args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan', `--window-size=${W},${H}`] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1 });
await page.goto(`http://localhost:8971/index.html?capture&clean&dpr=1${extra}`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 60000 });
const files = [];
for (const v of views.split(',')) {
  await page.evaluate((m, t) => window.__pose(m, +t), mode, time);
  if (v.startsWith('cam:')) await page.evaluate((a) => window.__cam(...a), v.slice(4).split('/').map(Number));
  else await page.evaluate((v) => window.__setView(isNaN(+v) ? v : +v), v);
  await page.evaluate(() => { window.__render(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
  const f = path.join(out, `${tag}_${v.replace(/[^a-z0-9]+/gi, '_').slice(0, 30)}.png`);
  await page.screenshot({ path: f }); files.push(f);
}
await browser.close();
if (files.length > 1) { execSync(`ffmpeg -y -loglevel error ${files.map((f) => `-i ${f}`).join(' ')} -filter_complex "hstack=inputs=${files.length},scale=-1:600" ${path.join(out, tag + '_sheet.png')}`); console.log(path.join(out, tag + '_sheet.png')); }
console.log(files.join('\n'), `\n${((Date.now() - t0) / 1000).toFixed(1)}s`);
