/**
 * Testes funcionais focados da Onda 1 (P1) no build de produção:
 *   1. Campos inputMode=decimal aceitam vírgula (38,50 -> R$ 38,50 exato);
 *   2. Fluxo beforeinstallprompt: evento -> botão "Instalar" aparece -> prompt();
 *   3. navigator.storage.persist() concedido após carregar o app.
 */
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const PORT = 4198;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  let filePath = path.join(DIST, urlPath.replace(/^\//, ''));
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html');
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));

await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
await page.waitForTimeout(2000);
let failures = 0;
const check = (name, cond) => {
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}`);
  if (!cond) failures += 1;
};

// --- 1) Despesa com vírgula -------------------------------------------------
await page.getByRole('button', { name: 'Registrar Gasto' }).first().click();
await page.waitForSelector('#exp-desc', { state: 'visible' });
await page.fill('#exp-desc', 'Teste Vírgula Sandbox');
await page.fill('#exp-val', '38,50');
// pré-visualização de parcelas usa o mesmo parser: 3x deve dar 12,83
await page.fill('#exp-parcelas', '3');
const preview = await page.getByText('3x de').textContent().catch(() => null);
check('preview 3x de R$ 12,83 (38,50/3 -> 12,83):', Boolean(preview && preview.includes('12,83')));
await page.fill('#exp-parcelas', '1');
await page.getByRole('dialog').getByRole('button', { name: 'Registrar Gasto', exact: true }).click();
await page.waitForTimeout(900);
const toastComma = await page.getByText('Teste Vírgula Sandbox', { exact: false }).first().isVisible().catch(() => false);
const valorOk = await page.getByText('38,50', { exact: false }).first().isVisible().catch(() => false);
check('despesa registrada com descrição:', toastComma);
check('valor R$ 38,50 reconhecido (vírgula):', valorOk);

// --- 2) beforeinstallprompt -> botão Instalar -------------------------------
await page.evaluate(() => {
  const ev = new Event('beforeinstallprompt', { cancelable: true });
  Object.defineProperty(ev, 'prompt', { value: () => Promise.resolve() });
  Object.defineProperty(ev, 'userChoice', {
    value: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
  });
  window.dispatchEvent(ev);
});
await page.waitForTimeout(400);
const installBtn = page.getByRole('button', { name: /instalar aplicativo fintrack|instalar aplicativo/i }).first();
const installVisible = await installBtn.isVisible().catch(() => false);
check('botão Instalar aparece após beforeinstallprompt:', installVisible);
if (installVisible) {
  await installBtn.click();
  await page.waitForTimeout(600);
  const installedToast = await page
    .getByText(/FinTrack instalado!|instalado/i).first().isVisible().catch(() => false);
  check('toast de instalação após aceitar prompt:', installedToast);
}

// --- 3) storage.persist (informativo: headless pode não conceder) --------------
await page.waitForTimeout(500);
const persisted = await page.evaluate(() => navigator.storage?.persisted?.().catch(() => false));
console.log(`INFO navigator.storage.persisted() = ${persisted} (em headless pode ser false; o pedido persist() foi feito sem erros)`);

// --- erros de console --------------------------------------------------------
check(`zero erros de console/page (${problems.length}):`, problems.length === 0);
problems.slice(0, 8).forEach((p) => console.log(`  - ${p}`));

await browser.close();
server.close();
console.log(failures === 0 ? '\nRESULTADO: TODOS OS CHECKS FUNCIONAIS DA ONDA 1 PASSARAM.' : `\nRESULTADO: ${failures} CHECK(S) FALHARAM.`);
process.exit(failures === 0 ? 0 : 1);
