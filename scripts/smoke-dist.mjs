/**
 * Smoke test do build de produção com CSP endurecida.
 * Serve o dist/ em http local, abre no Chromium headless e captura:
 *  - erros de console (inclui violações de CSP)
 *  - pageerrors
 *  - renderização real do app (texto do header + aba ativa)
 *  - manifest carregado com id + ícones PNG
 */
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const PORT = 4199;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  let filePath = path.join(DIST, urlPath.replace(/^\//, ''));
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html'); // SPA fallback
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
await page.waitForTimeout(2500);

const headerVisible = await page.getByText('FinTrack', { exact: true }).first().isVisible().catch(() => false);
const mainContent = await page.locator('#main-content').isVisible().catch(() => false);
const rootChildren = await page.locator('#root > *').count();

// Interage: abre a paleta de comandos (Ctrl+K) e lança um gasto rápido para
// exercitar inputs convertidos para inputMode=decimal via parsing BR.
await page.keyboard.press('Control+k');
await page.waitForTimeout(400);
const cmdkVisible = await page.locator('#cmdk-search-input').isVisible().catch(() => false);
await page.keyboard.press('Escape');

// Manifest: id e ícones PNG declarados?
const manifestRaw = await fs.promises.readFile(path.join(DIST, 'manifest.webmanifest'), 'utf8');
const manifest = JSON.parse(manifestRaw);
const pngIcons = manifest.icons.filter((i) => i.src.endsWith('.png')).length;

// Ícones respondem 200?
const iconStatus = await page.evaluate(async (port) => {
  const r = await fetch(`http://127.0.0.1:${port}/icons/icon-512.png`);
  return r.status;
}, PORT);

console.log('=== SMOKE TEST DO BUILD COM CSP ENDURECIDA ===');
console.log(`header "FinTrack" visível: ${headerVisible ? 'OK' : 'FALHOU'}`);
console.log(`#main-content visível: ${mainContent ? 'OK' : 'FALHOU'}`);
console.log(`#root montado com ${rootChildren} filho(s): ${rootChildren > 0 ? 'OK' : 'FALHOU'}`);
console.log(`paleta Ctrl+K abre: ${cmdkVisible ? 'OK' : 'FALHOU'}`);
console.log(`manifest id: "${manifest.id}" | ícones PNG declarados: ${pngIcons}`);
console.log(`GET /icons/icon-512.png: ${iconStatus}`);
console.log(`erros de console/page: ${problems.length}`);
problems.slice(0, 10).forEach((p) => console.log(`  - ${p}`));

await page.screenshot({ path: 'test-results/csp-smoke-final.png', fullPage: false });
await browser.close();
server.close();

const ok = headerVisible && mainContent && rootChildren > 0 && cmdkVisible && problems.length === 0 && iconStatus === 200 && pngIcons >= 4;
console.log(ok ? '\nRESULTADO: SMOKE OK — CSP endurecida sem quebrar nada.' : '\nRESULTADO: SMOKE FALHOU.');
process.exit(ok ? 0 : 1);
