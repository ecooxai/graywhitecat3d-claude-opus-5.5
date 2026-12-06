// node tools/probe.mjs "<js expr>" [extra query]
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/home/a/.local/archpkg/pacman/usr/bin/chromium', headless: 'new', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] });
const p = await b.newPage(); await p.setViewport({ width: 900, height: 1000 });
p.on('console', (m) => console.log('[page]', m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('[err]', e.message));
p.on('requestfailed', (r) => console.log('[fail]', r.url())); p.on('response', (r) => { if (r.status() >= 400) console.log('[404]', r.url()); });
await p.goto(`http://localhost:8971/index.html?capture&clean&dpr=1${process.argv[3] || ''}`);
await p.waitForFunction('window.__ready === true', { timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(process.argv[2] || '1'), null, 1));
await b.close();
